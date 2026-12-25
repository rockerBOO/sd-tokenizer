import { countLabel, encoderName, isCutOff } from "../labels";
import { TokenList } from "./TokenList";

function loadingText({ bytes, interrupted }, mb) {
	if (!bytes)
		return interrupted
			? "Couldn’t reach Hugging Face. Trying again."
			: "Loading";
	const received = bytes / 1e6;
	const amount = mb
		? `${Math.min(received, mb).toFixed(1)} of ${mb.toFixed(1)} MB`
		: `${received.toFixed(1)} MB`;
	if (interrupted) return `Download interrupted at ${amount}. Reconnecting.`;
	return mb ? `Downloading ${amount}` : `Downloading, ${amount} so far`;
}

/** What one tokenizer makes of the prompt. `state` comes from client.js. Children go beside the count. */
export function EncoderResult({
	modelName,
	encoder,
	tokenizer,
	state,
	onRetry,
	onDownload,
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
			{state.status === "loading" && <p>{loadingText(state, tokenizer.mb)}</p>}
			{state.status === "ask" && (
				<button type="button" onClick={onDownload}>
					Download {encoderName(encoder)}
					{state.mb ? `, ${state.mb.toFixed(1)} MB` : ""}
				</button>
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
