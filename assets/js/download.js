const UNREACHABLE = "Couldn’t reach Hugging Face.";

function statusMessage(status, repo) {
	if (status === 401 || status === 403)
		return `${repo} requires a Hugging Face login, or doesn’t exist.`;
	if (status === 404) return `${repo} has no tokenizer.json.`;
	return `Hugging Face returned ${status} for ${repo}.`;
}

/** Downloads a tokenizer file. Rejects with a message that can be shown as is. */
export async function downloadTokenizer(
	url,
	repo,
	{ maxBytes = 50_000_000, onProgress, fetch = globalThis.fetch } = {},
) {
	const reachable = (promise) =>
		promise.catch((cause) => {
			throw new Error(UNREACHABLE, { cause });
		});

	const response = await reachable(fetch(url));
	if (!response.ok) throw new Error(statusMessage(response.status, repo));

	const reader = response.body.getReader();
	const parts = [];
	let received = 0;
	for (;;) {
		const { done, value } = await reachable(reader.read());
		if (done) break;
		received += value.length;
		// Count what arrives: the size a server declares can be missing or wrong.
		if (received > maxBytes) {
			await reader.cancel();
			throw new Error(`The tokenizer for ${repo} is over 50 MB.`);
		}
		parts.push(value);
		onProgress?.(received);
	}

	const bytes = new Uint8Array(received);
	let offset = 0;
	for (const part of parts) {
		bytes.set(part, offset);
		offset += part.length;
	}
	return bytes;
}
