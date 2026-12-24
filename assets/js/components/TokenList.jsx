import { Fragment, memo } from "react";
import { splitByLimit } from "../align";

function Token({ piece, index }) {
	const { text, blank, tokens } = piece;
	const shade = index % 2 ? "token-b" : "token-a";
	return (
		<span
			className={`token ${shade}${blank ? " blank" : ""}`}
			title={tokens.map((t) => `${t.raw}  ${t.id}`).join("\n")}
		>
			{text}
			{tokens.length > 1 && <sub>{tokens.length}</sub>}
		</span>
	);
}

/** The prompt split into tokens, with a line where the model's limit falls. */
export const TokenList = memo(function TokenList({
	prompt,
	pieces,
	max,
	chunk,
}) {
	let index = 0;
	let position = 0;

	const draw = (piece) => {
		const gap = prompt.slice(position, piece.start);
		position = Math.max(position, piece.end);
		const i = index++;
		return (
			<Fragment key={i}>
				{gap}
				<Token piece={piece} index={i} />
			</Fragment>
		);
	};

	return (
		<p className="tokens">
			{splitByLimit(pieces, { max, chunk }).map((segment, i) => {
				const drawn = segment.pieces.map(draw);
				return (
					// biome-ignore lint/suspicious/noArrayIndexKey: segments are positions in the prompt
					<Fragment key={i}>
						{i > 0 && (
							<span className="limit">
								{max * i} tokens, {segment.over ? "cut off here" : "new chunk"}
							</span>
						)}
						{segment.over ? <s>{drawn}</s> : drawn}
					</Fragment>
				);
			})}
		</p>
	);
});
