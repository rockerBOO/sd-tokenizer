const UNREACHABLE = "Couldn’t reach Hugging Face.";
const STOPPED =
	"The download stopped partway. Trying again will continue from there.";
const ATTEMPTS = 3;
const KEEP_PARTIALS = 3; // a model has at most three tokenizers

/** Lost connections and stalls. These are worth trying again. */
class Interrupted extends Error {}

/** What has arrived of a file so far. */
class Partial {
	parts = [];
	received = 0;
	etag = null;

	reset() {
		this.parts = [];
		this.received = 0;
		this.etag = null;
	}

	bytes() {
		const bytes = new Uint8Array(this.received);
		let offset = 0;
		for (const part of this.parts) {
			bytes.set(part, offset);
			offset += part.length;
		}
		return bytes;
	}
}

/** Unfinished downloads, so that trying again can continue them. */
export class Partials {
	#byUrl = new Map(); // the one used last at the end

	for(url) {
		const partial = this.#byUrl.get(url) ?? new Partial();
		this.#byUrl.delete(url);
		this.#byUrl.set(url, partial);
		if (this.#byUrl.size > KEEP_PARTIALS)
			this.#byUrl.delete(this.#byUrl.keys().next().value);
		return partial;
	}

	remove(url) {
		this.#byUrl.delete(url);
	}
}

function statusMessage(status, repo) {
	if (status === 401 || status === 403)
		return `${repo} requires a Hugging Face login, or doesn’t exist.`;
	if (status === 404) return `${repo} has no tokenizer.json.`;
	return `Hugging Face returned ${status} for ${repo}.`;
}

/** The whole file's size when `response` continues `partial`, or null when it doesn't. */
function continuedSize(response, partial) {
	const range = /^bytes (\d+)-\d+\/(\d+)$/.exec(
		response.headers.get("content-range"),
	);
	// The first response is usually compressed, which marks the same version as weak (W/).
	const etag = response.headers.get("etag")?.replace(/^W\//, "");
	const continues =
		etag && etag === partial.etag && Number(range?.[1]) === partial.received;
	return continues ? Number(range[2]) : null;
}

/** Makes one request, adding to `partial`. Returns whether the file is complete. */
async function attempt(
	url,
	repo,
	partial,
	{ maxBytes, stallMs, onProgress, fetch },
) {
	const controller = new AbortController();
	const arrives = async (promise) => {
		let timer;
		const stalled = new Promise((_, reject) => {
			timer = setTimeout(() => reject(new Error("No data arrived")), stallMs);
		});
		try {
			return await Promise.race([promise, stalled]);
		} catch (cause) {
			controller.abort();
			throw new Interrupted(UNREACHABLE, { cause });
		} finally {
			clearTimeout(timer);
		}
	};
	const startOver = () => {
		controller.abort();
		partial.reset();
		return false;
	};

	const { signal } = controller;
	const resuming = partial.received > 0;
	const response = await arrives(
		fetch(
			url,
			resuming
				? {
						signal,
						headers: { Range: `bytes=${partial.received}-` },
						cache: "no-store",
					}
				: { signal },
		),
	);
	if (resuming && response.status === 416) return startOver();
	if (!response.ok) throw new Error(statusMessage(response.status, repo));

	let size = null;
	if (resuming && response.status === 206) {
		size = continuedSize(response, partial);
		if (size === null) return startOver();
	} else {
		partial.reset();
		partial.etag = response.headers.get("etag")?.replace(/^W\//, "") ?? null;
	}

	const reader = response.body.getReader();
	for (;;) {
		const { done, value } = await arrives(reader.read());
		if (done) break;
		// Count what arrives: the size a server declares can be missing or wrong.
		if (partial.received + value.length > maxBytes) {
			await reader.cancel();
			partial.reset();
			throw new Error(`The tokenizer for ${repo} is over 50 MB.`);
		}
		partial.parts.push(value);
		partial.received += value.length;
		onProgress?.(partial.received);
	}
	return size === null || size === partial.received || startOver();
}

/**
 * Downloads a tokenizer file, continuing `partial` if some of it arrived before. There is
 * no limit on the total time, only on how long nothing arrives. Rejects with a message that
 * can be shown as is.
 */
export async function downloadTokenizer(
	url,
	repo,
	{
		maxBytes = 50_000_000,
		stallMs = 30_000,
		retryMs = 1_000,
		partial = new Partial(),
		onProgress,
		onInterrupted,
		fetch = globalThis.fetch,
	} = {},
) {
	let furthest = partial.received;
	let failures = 0; // in a row, without getting any further
	for (;;) {
		try {
			const options = { maxBytes, stallMs, onProgress, fetch };
			if (await attempt(url, repo, partial, options)) return partial.bytes();
		} catch (error) {
			if (!(error instanceof Interrupted)) throw error;
			failures = partial.received > furthest ? 0 : failures + 1;
			furthest = Math.max(furthest, partial.received);
			if (failures === ATTEMPTS)
				throw partial.received > 0
					? new Error(STOPPED, { cause: error.cause })
					: error;
			onInterrupted?.(partial.received);
			await new Promise((resolve) => setTimeout(resolve, retryMs));
		}
	}
}

/** A file's size in bytes, or null when it can't be found out. Asks for a single byte. */
export async function fetchSize(url, { fetch = globalThis.fetch } = {}) {
	try {
		const response = await fetch(url, {
			headers: { Range: "bytes=0-0" },
			cache: "no-store",
			signal: AbortSignal.timeout(10_000),
		});
		await response.body?.cancel();
		const size = /\/(\d+)$/.exec(response.headers.get("content-range"));
		return size && Number(size[1]);
	} catch {
		return null;
	}
}
