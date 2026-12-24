// Works out which part of the prompt each token stands for, so tokens can be shown
// as the text that was typed rather than the tokenizer's internal spelling.

const encoder = new TextEncoder();
const NORMALISED_SCAN = 24; // bytes to look ahead when a token's text was changed

// Byte-level tokenizers spell each byte as a printable character. This is that
// alphabet (from GPT-2), reversed.
const byteOf = new Map();
for (let byte = 0, extra = 0; byte < 256; byte++) {
	const printable =
		(byte >= 33 && byte <= 126) || (byte >= 161 && byte <= 172) || byte >= 174;
	byteOf.set(String.fromCodePoint(printable ? byte : 256 + extra++), byte);
}

const isSpace = (b) => b === 32 || b === 10 || b === 13 || b === 9;

/** The bytes of prompt text a token stands for, without surrounding spaces. */
function tokenBytes(raw, byteLevel, continuing) {
	let text = raw.replace(/<\/w>$/, "");
	if (
		continuing &&
		text.length > continuing.length &&
		text.startsWith(continuing)
	)
		text = text.slice(continuing.length);
	const hex = !byteLevel && /^<0x([0-9A-F]{2})>$/.exec(text);
	let bytes;
	if (hex) bytes = [Number.parseInt(hex[1], 16)];
	else if (byteLevel)
		bytes = [...text].flatMap((c) =>
			byteOf.has(c) ? [byteOf.get(c)] : [...encoder.encode(c)],
		);
	else bytes = [...encoder.encode(text.replaceAll("▁", " "))];

	let start = 0;
	let end = bytes.length;
	while (start < end && isSpace(bytes[start])) start++;
	while (end > start && isSpace(bytes[end - 1])) end--;
	return bytes.slice(start, end);
}

/** The prompt as bytes, also lowercased, with the text index each byte came from. */
function promptBytes(prompt) {
	const typed = [];
	const lower = [];
	const indexAt = [];
	let index = 0;
	for (const char of prompt) {
		const own = encoder.encode(char);
		const low = encoder.encode(char.toLowerCase());
		typed.push(...own);
		lower.push(...(low.length === own.length ? low : own));
		for (let i = 0; i < own.length; i++) indexAt.push(index);
		index += char.length;
	}
	indexAt.push(prompt.length);
	return { typed, lower, indexAt };
}

/**
 * Returns pieces of the prompt in order: { start, end, text, blank, tokens }.
 * Tokens that split one character between them share a piece. Tokens that are only
 * whitespace have no text of their own, so they get a visible mark and `blank`.
 * `continuing` is the mark on tokens that carry on a word, like "##" in WordPiece.
 */
export function alignTokens(prompt, tokens, ids, byteLevel, continuing = "") {
	const { typed, lower, indexAt } = promptBytes(prompt);
	const total = typed.length;
	const wanted = tokens.map((raw) => tokenBytes(raw, byteLevel, continuing));

	const matches = (bytes, at) =>
		bytes.every((b, i) => typed[at + i] === b || lower[at + i] === b);
	const skipSpace = (at) => {
		while (at < total && isSpace(typed[at])) at++;
		return at;
	};
	const betweenCharacters = (at) =>
		at >= total || indexAt[at] !== indexAt[at - 1];

	const pieces = [];
	let pos = 0;
	let open = null; // a piece that ends partway through a character

	tokens.forEach((raw, i) => {
		const token = { id: ids[i], raw };
		const bytes = wanted[i];

		if (bytes.length === 0) {
			const newline = /Ċ|\n|0x0A/.test(raw);
			const at = indexAt[newline ? pos : skipSpace(pos)];
			pieces.push({
				start: at,
				end: at,
				text: newline ? "↵" : "␣",
				blank: true,
				tokens: [token],
			});
			return;
		}

		if (!open) pos = skipSpace(pos);
		const from = pos;
		if (matches(bytes, pos)) pos += bytes.length;
		else {
			// The tokenizer changed this text, so take everything up to the next token.
			const next = wanted.slice(i + 1).find((b) => b.length > 0);
			let length = next ? bytes.length : total;
			for (let k = 1; next && k < NORMALISED_SCAN; k++) {
				if (matches(next, skipSpace(pos + k))) {
					length = k;
					break;
				}
			}
			pos = Math.min(total, pos + length);
		}

		if (open) open.tokens.push(token);
		else {
			open = {
				start: indexAt[from],
				end: 0,
				text: "",
				blank: false,
				tokens: [token],
			};
			pieces.push(open);
		}
		open.end = indexAt[pos];
		if (betweenCharacters(pos)) {
			open.text = prompt.slice(open.start, open.end);
			open = null;
		}
	});

	if (open) {
		open.end = prompt.length;
		open.text = prompt.slice(open.start);
	}
	return pieces;
}

/**
 * Splits pieces where the limit falls: into chunks when `chunk` is set, otherwise
 * into what fits and what is cut off. A piece goes where its first token does.
 */
export function splitByLimit(pieces, { max, chunk }) {
	const segments = [{ pieces: [], over: false }];
	let count = 0;
	for (const piece of pieces) {
		let index = 0;
		if (max && chunk) index = Math.floor(count / max);
		else if (max && count >= max) index = 1;
		while (segments.length <= index)
			segments.push({ pieces: [], over: !chunk });
		segments[index].pieces.push(piece);
		count += piece.tokens.length;
	}
	return segments;
}
