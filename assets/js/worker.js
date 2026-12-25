import init, { SDTokenizer } from "../../pkg/sd_tokenizer.js";
import { alignTokens } from "./align";
import { TokenizerCache } from "./cache";
import { downloadTokenizer, fetchSize, Partials } from "./download";
import { Loaded } from "./loaded";
import { tokenizerUrl } from "./repo";

// Added repos don't say how large they are before they load.
const UNKNOWN_MB = 20;

const cache = new TokenizerCache();
// Entries are { waiting: Set<post>, promise }. Requests for a tokenizer that is already
// on its way join the same download.
const loaded = new Loaded();
const partials = new Partials();
let wasm;

/** The visitor is saving data, so they decide whether to download this. */
class NeedsYes extends Error {
	constructor(mb) {
		super("Not downloaded yet");
		this.mb = mb;
	}
}

function startWasm() {
	wasm ??= init().catch((error) => {
		wasm = undefined;
		throw error;
	});
	return wasm;
}

async function load({ repo, revision, path, added, mb, ask }, tell) {
	const url = tokenizerUrl({ repo, revision, path });
	const cached = await cache.get(url);
	if (!cached && ask) {
		const size = mb ? null : await fetchSize(url);
		throw new NeedsYes(mb ?? (size && size / 1e6));
	}
	const bytes =
		cached ??
		(await downloadTokenizer(url, repo, {
			partial: partials.for(url),
			onProgress: (bytes) => tell({ type: "progress", bytes }),
			onInterrupted: (bytes) =>
				tell({ type: "progress", bytes, interrupted: true }),
		}));
	partials.remove(url);
	try {
		await startWasm();
	} catch (cause) {
		throw new Error("This tokenizer couldn’t be loaded.", { cause });
	}

	// Built-in files are known to work, so keep them even if this device is slow to load them.
	if (!cached && !added) await cache.put(url, bytes, { added: false });
	tell({ type: "working", loading: true });
	let tokenizer;
	try {
		tokenizer = new SDTokenizer(bytes);
	} catch (cause) {
		if (cause instanceof WebAssembly.RuntimeError) throw cause;
		throw new Error("This tokenizer couldn’t be loaded.", { cause });
	}
	// Added files are only kept once they work.
	if (!cached && added) cache.put(url, bytes, { added: true });
	return {
		tokenizer,
		byteLevel: tokenizer.byte_level,
		continuing: tokenizer.continuing_prefix,
	};
}

function getTokenizer(spec, post) {
	let entry = loaded.use(spec.key);
	if (!entry) {
		const waiting = new Set();
		const tell = (body) => {
			for (const send of waiting) send(body);
		};
		entry = { waiting, promise: load(spec, tell) };
		entry.promise.catch(() => loaded.remove(spec.key, entry));
		loaded.add(spec.key, spec.mb ?? UNKNOWN_MB, entry);
	}
	entry.waiting.add(post);
	return entry.promise.finally(() => entry.waiting.delete(post));
}

function tokenize({ tokenizer, byteLevel, continuing }, prompt) {
	let encoding;
	try {
		encoding = tokenizer.encode(prompt, false);
	} catch (cause) {
		if (cause instanceof WebAssembly.RuntimeError) throw cause;
		throw Object.assign(
			new Error("This tokenizer couldn’t read this prompt.", { cause }),
			{
				promptError: true,
			},
		);
	}
	try {
		const ids = [...encoding.input_ids];
		return {
			pieces: alignTokens(prompt, encoding.tokens, ids, byteLevel, continuing),
			ids,
		};
	} finally {
		encoding.free();
	}
}

self.onmessage = async ({ data: { requestId, tokenizer: spec, prompt } }) => {
	const post = (body) =>
		self.postMessage({ requestId, key: spec.key, ...body });
	try {
		const ready = await getTokenizer(spec, post);
		post({ type: "working" });
		post({ type: "result", ...tokenize(ready, prompt) });
	} catch (error) {
		// WASM can't be used after a crash, so let the page replace this worker.
		if (error instanceof WebAssembly.RuntimeError)
			setTimeout(() => {
				throw error;
			});
		else if (error instanceof NeedsYes) post({ type: "ask", mb: error.mb });
		else
			post({
				type: "error",
				promptError: error?.promptError,
				message:
					error instanceof Error
						? error.message
						: "This tokenizer couldn’t be loaded.",
			});
	}
};
