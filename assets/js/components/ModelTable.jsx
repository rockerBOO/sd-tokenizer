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
		<table>
			<thead>
				<tr>
					<th>Model</th>
					<th>Tokenizer</th>
					<th>Prompt tokens</th>
				</tr>
			</thead>
			<tbody>
				{MODELS.map((model) => (
					<tr key={model.name}>
						<th scope="row">
							{model.repo ? (
								<RepoLink repo={model.repo}>{model.name}</RepoLink>
							) : (
								model.name
							)}
						</th>
						<td>
							{model.encoders.map(({ tokenizer }) => (
								<div key={tokenizer}>
									{TOKENIZERS[tokenizer].name} (
									<RepoLink repo={TOKENIZERS[tokenizer].repo}>
										{TOKENIZERS[tokenizer].repo}
									</RepoLink>
									), {TOKENIZERS[tokenizer].mb.toFixed(1)} MB
								</div>
							))}
						</td>
						<td>
							{model.encoders.map(({ tokenizer, max, chunk }) => (
								<div key={tokenizer}>{chunk ? `${max} per chunk` : max}</div>
							))}
						</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}
