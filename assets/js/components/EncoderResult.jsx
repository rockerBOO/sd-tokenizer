import { countLabel, encoderName, isCutOff } from "../labels";
import { TokenList } from "./TokenList";

function loadingText(bytes, mb) {
	if (!bytes) return "Loading";
	const received = bytes / 1e6;
	if (!mb) return `Downloading, ${received.toFixed(1)} MB so far`;
	return `Downloading ${Math.min(received, mb).toFixed(1)} of ${mb.toFixed(1)} MB`;
}

/** What one tokenizer makes of the prompt. `state` comes from client.js. Children go beside the count. */
export function EncoderResult({
	modelName,
	encoder,
	tokenizer,
	state,
	onRetry,
	children,
}) {
	const { max, chunk, total, instructions } = encoder;
	const ready = state.status === "ready";
	const count = ready ? state.ids.length : 0;

	return (
		<section className="encoder">
			<header>
				<h2>{encoderName(encoder)}</h2>
				<div className="result-side">
					{ready && (
						<span className={isCutOff(count, encoder) ? "count over" : "count"}>
							{countLabel(count, encoder)}
						</span>
					)}
					{children}
				</div>
			</header>
			{state.status === "loading" && (
				<p>{loadingText(state.bytes, tokenizer.mb)}</p>
			)}
			{state.status === "error" && (
				<div role="alert">
					<p className="error">{state.message}</p>
					<button type="button" onClick={onRetry}>
						Try again
					</button>
				</div>
			)}
			{count > 0 && (
				<TokenList
					prompt={state.prompt}
					pieces={state.pieces}
					max={max}
					chunk={chunk}
				/>
			)}
			{ready && instructions && (
				<p>
					{modelName} takes {total} tokens. Its own instructions use{" "}
					{instructions} of them, which leaves {max} for the prompt.
				</p>
			)}
			{count > 0 && (
				<details>
					<summary>Token ids</summary>
					<p className="ids">{state.ids.join(", ")}</p>
				</details>
			)}
		</section>
	);
}
