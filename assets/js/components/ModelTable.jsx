import { MODELS, TOKENIZERS } from "../catalog";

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
								<a
									href={`https://huggingface.co/${model.repo}`}
									target="_blank"
									rel="noopener"
								>
									{model.name}
								</a>
							) : (
								model.name
							)}
						</th>
						<td>
							{model.encoders.map(({ tokenizer }) => (
								<div key={tokenizer}>
									{TOKENIZERS[tokenizer].name} ({TOKENIZERS[tokenizer].repo}),{" "}
									{TOKENIZERS[tokenizer].mb.toFixed(1)} MB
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
