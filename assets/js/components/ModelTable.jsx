import { MODELS, TOKENIZERS } from "../catalog";

function RepoLink({ repo, children }) {
	return (
		<a href={`https://huggingface.co/${repo}`} target="_blank" rel="noopener">
			{children}
		</a>
	);
}

export function ModelTable() {
	return (
		<table className="model-table">
			<thead>
				<tr>
					<th scope="col">Model</th>
					<th scope="col">Tokenizer</th>
					<th scope="col" className="number">
						Size (MB)
					</th>
					<th scope="col" className="number">
						Prompt tokens
					</th>
				</tr>
			</thead>
			{MODELS.map((model) => (
				<tbody key={model.name}>
					{model.encoders.map(({ tokenizer, max, chunk }, i) => (
						<tr key={tokenizer}>
							{i === 0 && (
								<th scope="rowgroup" rowSpan={model.encoders.length}>
									{model.repo ? (
										<RepoLink repo={model.repo}>{model.name}</RepoLink>
									) : (
										model.name
									)}
								</th>
							)}
							<td>
								{TOKENIZERS[tokenizer].name}{" "}
								<small>
									<RepoLink repo={TOKENIZERS[tokenizer].repo}>
										{TOKENIZERS[tokenizer].repo}
									</RepoLink>
								</small>
							</td>
							<td className="number">{TOKENIZERS[tokenizer].mb.toFixed(1)}</td>
							<td className="number">
								{max ?? <small>no set limit</small>}
								{chunk && <small>per chunk</small>}
							</td>
						</tr>
					))}
				</tbody>
			))}
		</table>
	);
}
