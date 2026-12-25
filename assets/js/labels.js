// Wording shared by the page and the downloaded image.

/** The text encoders behind a result. Added repos have none, so use the repo's name. */
export function encoderName({ tokenizer, textEncoders }) {
	if (!textEncoders) return tokenizer;
	const joiner = textEncoders[0].version ? " or " : " and ";
	return textEncoders.map((t) => t.name).join(joiner);
}

export function countLabel(count, { max, chunk }) {
	if (!max) return count === 1 ? "1 token" : `${count} tokens`;
	if (chunk && count > max)
		return `${count} tokens in ${Math.ceil(count / max)} chunks of ${max}`;
	return `${count} of ${max} tokens`;
}

export const isCutOff = (count, { max, chunk }) =>
	Boolean(max && !chunk && count > max);

export const limitLabel = (tokens, over) =>
	`${tokens} tokens, ${over ? "cut off here" : "new chunk"}`;
