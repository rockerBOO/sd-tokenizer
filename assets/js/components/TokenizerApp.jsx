import { useEffect, useRef, useState } from "react";
import TokenizerWorker from "@/worker?worker";
import { findModel, TOKENIZERS } from "../catalog";
import { createClient } from "../client";
import { downloadImage } from "../image";
import { parseRepo } from "../repo";
import { readSaved, save } from "../storage";
import { EncoderResult } from "./EncoderResult";
import { ModelSelector } from "./ModelSelector";
import { RepoField } from "./RepoField";

const EXAMPLE =
	"A glorious dog outside a café, hydrology poster that says “Neon Tōkyō”, (masterpiece:1.2), cinematic lighting 🦊";
const KEEP_ADDED = 3;
const LOADING = { status: "loading", bytes: 0 };
const EMPTY = { status: "ready", pieces: [], ids: [], prompt: "" };

const repoModel = (repo) => ({
	name: repo,
	encoders: [{ tokenizer: repo, max: null }],
});

function savedRepos() {
	try {
		const saved = JSON.parse(readSaved("added-repos"));
		return saved
			.filter((r) => typeof r === "string" && parseRepo(r) === r)
			.slice(0, KEEP_ADDED);
	} catch {
		return [];
	}
}

const tokenizerFor = (key) =>
	TOKENIZERS[key]
		? { key, ...TOKENIZERS[key] }
		: { key, name: key, repo: key, added: true };

export default function TokenizerApp() {
	const [model, setModel] = useState(() =>
		findModel(readSaved("selected-model")),
	);
	const [repos, setRepos] = useState(savedRepos);
	const [prompt, setPrompt] = useState("");
	const [settledPrompt, setSettledPrompt] = useState("");
	const [attempt, setAttempt] = useState(0);
	const [states, setStates] = useState({});
	const [imageFailed, setImageFailed] = useState(false);
	const client = useRef(null);

	useEffect(() => {
		client.current = createClient({
			createWorker: () => new TokenizerWorker(),
			onUpdate: (key, state) => setStates((all) => ({ ...all, [key]: state })),
		});
		return () => client.current.dispose();
	}, []);

	useEffect(() => {
		const timer = setTimeout(() => setSettledPrompt(prompt), 120);
		return () => clearTimeout(timer);
	}, [prompt]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` repeats a failed request
	useEffect(() => {
		const keys = model.encoders.map((e) => e.tokenizer);
		// Results for other models are dropped, so they can't show up later with an old prompt.
		setStates((all) =>
			Object.fromEntries(keys.filter((k) => all[k]).map((k) => [k, all[k]])),
		);
		client.current.request(
			settledPrompt.trim() ? keys.map(tokenizerFor) : [],
			settledPrompt,
		);
	}, [model, settledPrompt, attempt]);

	const select = (next) => {
		setModel(next);
		// Added repos only load when they are picked, so they aren't remembered here.
		if (TOKENIZERS[next.encoders[0].tokenizer])
			save("selected-model", next.name);
	};

	const addRepo = (repo) => {
		const next = [repo, ...repos.filter((r) => r !== repo)].slice(
			0,
			KEEP_ADDED,
		);
		setRepos(next);
		save("added-repos", JSON.stringify(next));
		setModel(repoModel(repo));
	};

	const retry = (key) => {
		setStates((all) => ({ ...all, [key]: LOADING }));
		setAttempt((n) => n + 1);
	};

	const blank = prompt.trim() === "";
	const current = model.encoders.map((encoder) => ({
		encoder,
		state: states[encoder.tokenizer],
	}));
	const done = current.filter(
		({ state }) => state?.status === "ready" && state.prompt === prompt,
	);
	const failed = current.filter(({ state }) => state?.status === "error");
	const canDownload =
		!blank && done.length > 0 && done.length + failed.length === current.length;

	const saveImage = () => {
		setImageFailed(false);
		downloadImage({
			title: model.name,
			sections: done.map(({ encoder, state }) => ({
				name: tokenizerFor(encoder.tokenizer).name,
				encoder,
				prompt: state.prompt,
				pieces: state.pieces,
				count: state.ids.length,
			})),
		}).catch(() => setImageFailed(true));
	};

	return (
		<>
			<h1>Diffusion Tokenizer</h1>
			<div className="tokenizer">
				<aside className="models">
					<ModelSelector
						selected={model}
						added={repos.map(repoModel)}
						onSelect={select}
					/>
					<RepoField onAdd={addRepo} />
				</aside>
				<div>
					<label htmlFor="prompt">Prompt</label>
					<textarea
						id="prompt"
						rows={4}
						value={prompt}
						onChange={(e) => setPrompt(e.target.value)}
					/>
					<div className="controls">
						<button type="button" onClick={() => setPrompt("")}>
							Clear
						</button>
						<button type="button" onClick={() => setPrompt(EXAMPLE)}>
							Show example
						</button>
						<button type="button" disabled={!canDownload} onClick={saveImage}>
							Download image
						</button>
					</div>
					{imageFailed && (
						<p role="alert" className="error">
							Your browser couldn’t make the image.
						</p>
					)}
					<div data-testid="results">
						{model.encoders.map((encoder) => {
							const key = encoder.tokenizer;
							return (
								<EncoderResult
									key={key}
									modelName={model.name}
									encoder={encoder}
									tokenizer={tokenizerFor(key)}
									state={blank ? EMPTY : (states[key] ?? LOADING)}
									onRetry={() => retry(key)}
								/>
							);
						})}
					</div>
				</div>
			</div>
		</>
	);
}
