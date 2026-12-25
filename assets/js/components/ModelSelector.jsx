import { useState } from "react";
import { MODELS } from "../catalog";

// Spaces are ignored, so "sd xl" and "sdxl" both work.
const searchable = (text) => text.toLowerCase().replaceAll(/\s/g, "");

export function ModelSelector({ selected, added, onSelect }) {
	const [search, setSearch] = useState("");
	const query = searchable(search);
	const groups = [
		["Image", MODELS.filter((m) => m.kind === "Image")],
		["Video", MODELS.filter((m) => m.kind === "Video")],
		["Hugging Face", added],
	]
		.map(([title, models]) => [
			title,
			models.filter(
				({ name }) =>
					searchable(name).includes(query) ||
					searchable(name.replace("Stable Diffusion", "SD")).includes(query),
			),
		])
		.filter(([, models]) => models.length > 0);

	return (
		<>
			<input
				type="search"
				aria-label="Find a model"
				placeholder="Find a model"
				value={search}
				onChange={(e) => setSearch(e.target.value)}
			/>
			<div className="model-list">
				{groups.map(([title, models]) => (
					<section key={title}>
						<h2>{title}</h2>
						<ul>
							{models.map((model) => (
								<li key={model.name}>
									<button
										type="button"
										aria-pressed={model.name === selected.name}
										onClick={() => onSelect(model)}
									>
										{model.name}
									</button>
								</li>
							))}
						</ul>
					</section>
				))}
				{groups.length === 0 && <p>No model with that name.</p>}
			</div>
		</>
	);
}
