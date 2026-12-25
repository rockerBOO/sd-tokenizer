const SEGMENT = /^[A-Za-z0-9][\w.-]*$/;
const HOST = "https://huggingface.co/";

/** Returns "owner/name", or null when the input isn't a Hugging Face repo. */
export function parseRepo(input) {
	const text = input.trim();
	const isUrl = text.startsWith(HOST);
	const parts = (isUrl ? text.slice(HOST.length) : text).split("/");
	// A pasted page address may have more after the name, like /tree/main.
	if (isUrl ? parts.length < 2 : parts.length !== 2) return null;
	const [owner, name] = parts;
	return SEGMENT.test(owner) && SEGMENT.test(name) ? `${owner}/${name}` : null;
}

export function tokenizerUrl({
	repo,
	revision = "main",
	path = "tokenizer.json",
}) {
	return `${HOST}${repo}/resolve/${revision}/${path}`;
}
