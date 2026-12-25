const TOO_LONG = "This tokenizer took too long, so it was stopped.";
const FAILED = "This tokenizer couldn’t be loaded.";

/**
 * Owns the worker: replaces it when it hangs or crashes, and drops results that
 * belong to an earlier request.
 *
 * onUpdate(key, state) gets one of:
 *   { status: "loading", bytes, interrupted? }  (interrupted: it is trying again)
 *   { status: "ask", mb }  (not downloaded: the tokenizer had `ask` set. mb can be null)
 *   { status: "ready", pieces, ids, prompt }
 *   { status: "error", message, promptError? }  (promptError: another prompt may work)
 */
export function createClient({
	createWorker,
	onUpdate,
	timeoutMs = 10_000,
	loadTimeoutMs = 60_000, // large files take a while on a slow phone
}) {
	let worker = null;
	let requestId = 0;
	let prompt = "";
	let pending = new Map(); // key -> tokenizer, for the current request
	// What the worker is busy with. This can belong to an earlier request, so it
	// outlives them: otherwise typing would keep a stuck worker alive.
	let workingKey = null;
	let timer;

	function setWorking(key, limit = timeoutMs) {
		clearTimeout(timer);
		workingKey = key;
		if (key !== null) timer = setTimeout(() => replaceWorker(TOO_LONG), limit);
	}

	function stopWorker() {
		setWorking(null);
		if (!worker) return;
		worker.onmessage = null;
		worker.onerror = null;
		worker.terminate();
		worker = null;
	}

	function fail(key, message, promptError) {
		if (pending.delete(key))
			onUpdate(key, { status: "error", message, promptError });
	}

	function replaceWorker(message) {
		const culprit = workingKey;
		stopWorker();
		if (culprit !== null) fail(culprit, message);
		// It failed before starting on anything, so sending the same again won't help.
		else for (const key of [...pending.keys()]) fail(key, message);
		send();
	}

	function send() {
		if (pending.size === 0) return;
		if (!worker) {
			worker = createWorker();
			worker.onmessage = receive;
			worker.onerror = (event) => {
				event.preventDefault();
				replaceWorker(FAILED);
			};
		}
		for (const tokenizer of pending.values())
			worker.postMessage({ requestId, tokenizer, prompt });
	}

	function receive({ data }) {
		if (data.type === "working")
			setWorking(data.key, data.loading ? loadTimeoutMs : timeoutMs);
		else if (data.type !== "progress") setWorking(null);

		if (data.requestId !== requestId || !pending.has(data.key)) return;
		if (data.type === "progress")
			onUpdate(data.key, {
				status: "loading",
				bytes: data.bytes,
				interrupted: data.interrupted,
			});
		else if (data.type === "ask") {
			pending.delete(data.key);
			onUpdate(data.key, { status: "ask", mb: data.mb });
		} else if (data.type === "error")
			fail(data.key, data.message, data.promptError);
		else if (data.type === "result") {
			pending.delete(data.key);
			onUpdate(data.key, {
				status: "ready",
				pieces: data.pieces,
				ids: data.ids,
				prompt,
			});
		}
	}

	return {
		/** Replaces the previous request. */
		request(tokenizers, text) {
			requestId++;
			prompt = text;
			pending = new Map(tokenizers.map((t) => [t.key, t]));
			send();
		},
		dispose() {
			pending.clear();
			stopWorker();
		},
	};
}
