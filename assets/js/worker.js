import init, { SDTokenizer } from "../../pkg/sd_tokenizer.js";
import { alignTokens } from "./align";
import { TokenizerCache } from "./cache";
import { downloadTokenizer } from "./download";
import { tokenizerUrl } from "./repo";

const KEEP_ADDED = 3;

const cache = new TokenizerCache();
// key -> { added, waiting: Set<post>, promise }. Requests for a tokenizer that is
// already on its way join the same download.
const loading = new Map();
let wasm;

function startWasm() {
	wasm ??= init().catch((error) => {
		wasm = undefined;
		throw error;
	});
	return wasm;
}

async function load({ key, repo, revision, path, added }, tell) {
	const url = tokenizerUrl({ repo, revision, path });
	const cached = await cache.get(url);
	const bytes =
		cached ??
		(await downloadTokenizer(url, repo, {
			onProgress: (received) => tell({ type: "progress", bytes: received }),
		}));
	try {
		await startWasm();
	} catch (cause) {
		throw new Error("This tokenizer couldn’t be loaded.", { cause });
	}

	tell({ type: "working" });
	let tokenizer;
	try {
		tokenizer = new SDTokenizer(bytes);
	} catch (cause) {
		if (cause instanceof WebAssembly.RuntimeError) throw cause;
		throw new Error("This tokenizer couldn’t be loaded.", { cause });
	}
	const json = new TextDecoder().decode(bytes);
	const byteLevel = /"type":\s*"ByteLevel"/.test(json);
	const continuing = /"continuing_subword_prefix":\s*"([^"\\]+)"/.exec(
		json,
	)?.[1];
	// Only files that work are kept.
	if (!cached) cache.put(url, bytes, { added: Boolean(added) });
	if (added) forgetOldAdded(key);
	return { tokenizer, byteLevel, continuing };
}

/** Added repos can be large, so only the latest few stay in memory. */
function forgetOldAdded(current) {
	const added = [...loading].filter(
		([key, entry]) => entry.added && key !== current,
	);
	for (const [key, entry] of added.slice(
		0,
		Math.max(0, added.length - KEEP_ADDED + 1),
	)) {
		loading.delete(key);
		entry.promise.then(({ tokenizer }) => tokenizer.free()).catch(() => {});
	}
}

function getTokenizer(spec, post) {
	let entry = loading.get(spec.key);
	if (!entry) {
		const waiting = new Set();
		const tell = (body) => {
			for (const send of waiting) send(body);
		};
		entry = { added: spec.added, waiting, promise: load(spec, tell) };
		entry.promise.catch(() => {
			if (loading.get(spec.key) === entry) loading.delete(spec.key);
		});
		loading.set(spec.key, entry);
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
		const loaded = await getTokenizer(spec, post);
		post({ type: "working" });
		post({ type: "result", ...tokenize(loaded, prompt) });
	} catch (error) {
		// WASM can't be used after a crash, so let the page replace this worker.
		if (error instanceof WebAssembly.RuntimeError)
			setTimeout(() => {
				throw error;
			});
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
