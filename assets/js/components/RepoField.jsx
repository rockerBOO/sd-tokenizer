import { useState } from "react";
import { parseRepo } from "../repo";

export function RepoField({ onAdd }) {
	const [value, setValue] = useState("");
	const [invalid, setInvalid] = useState(false);

	const submit = (event) => {
		event.preventDefault();
		const repo = parseRepo(value);
		setInvalid(!repo);
		if (!repo) return;
		setValue("");
		onAdd(repo);
	};

	return (
		<form className="repo" onSubmit={submit}>
			<label htmlFor="repo">Hugging Face repo</label>
			<div>
				<input
					type="text"
					id="repo"
					placeholder="owner/name"
					autoCapitalize="none"
					autoComplete="off"
					spellCheck={false}
					value={value}
					aria-invalid={invalid}
					aria-describedby={invalid ? "repo-error" : undefined}
					onChange={(e) => setValue(e.target.value)}
				/>
				<button type="submit">Add</button>
			</div>
			{invalid && (
				<p id="repo-error" className="error">
					Use owner/name, like Qwen/Qwen3-8B.
				</p>
			)}
		</form>
	);
}
