import { TokenList } from "./TokenList";

function countText(count, { max, chunk }) {
	if (!max) return count === 1 ? "1 token" : `${count} tokens`;
	if (chunk && count > max)
		return `${count} tokens in ${Math.ceil(count / max)} chunks of ${max}`;
	return `${count} of ${max} tokens`;
}

function loadingText(bytes, mb) {
	if (!bytes) return "Loading";
	const received = bytes / 1e6;
	if (!mb) return `Downloading, ${received.toFixed(1)} MB so far`;
	return `Downloading ${Math.min(received, mb).toFixed(1)} of ${mb.toFixed(1)} MB`;
}

/** What one tokenizer makes of the prompt. `state` comes from client.js. */
export function EncoderResult({
	modelName,
	encoder,
	tokenizer,
	state,
	onRetry,
}) {
	const { max, chunk, template } = encoder;
	const ready = state.status === "ready";
	const count = ready ? state.ids.length : 0;
	const cutOff = max && !chunk && count > max;

	return (
		<section className="encoder">
			<header>
				<h2>{tokenizer.name}</h2>
				{ready && (
					<span className={cutOff ? "count over" : "count"}>
						{countText(count, encoder)}
					</span>
				)}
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
			{ready && template && (
				<p>
					{modelName} adds its own instructions around the prompt, which also
					count toward {max}.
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
