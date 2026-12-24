# Model-First Tokenizer Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current page with prototype A: pick a model, type a prompt, see its tokens and whether it fits that model's limit.

**Architecture:** Pure modules (catalog, alignment, repo parsing, download, cache) feed a web worker that owns WASM. A small main-thread client owns the worker's lifetime (timeouts, restarts, stale results). React components only render client state.

**Tech Stack:** React 19, Vite 7, Vitest 3, Playwright, Rust `tokenizers` 0.22.2 via wasm-bindgen. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-24-model-first-tokenizer-design.md`. Layout and alignment reference: `prototypes/a.html`, `a.js`, `a.css`, `proto.css`, `engine.js` (throwaway; port ideas, don't import).

## Global Constraints

- Work on branch `model-first-page`. **A push to `main` deploys the live site**; never push without the user's go.
- Commit messages end with a line reading `AI Assisted`. Stage files by path; the repo has unrelated untracked files.
- Token colours: `#063a35` and `#17806f`, white text, 2px gap. Limits use words and strikethrough, never colour alone.
- Limits for added repos: 50 MB (`50_000_000` bytes) counted while streaming; 10 seconds for loading or tokenizing (download time excluded); keep the 3 most recent.
- Repos load only when the visitor adds or selects them, never from a URL.
- Token text is rendered as React text. No `dangerouslySetInnerHTML`.
- Copy is plain: no eyebrows, badges, stat boxes, glow, or text about how the page is built.
- `pkg/` is git-ignored and built by CI. Rebuild locally with `wasm-pack build --target web`.
- Biome style: tabs, double quotes. Run `npx biome check <files you touched>`.

## Review Focus

1. Switching models during a download: only the selected model's result ever appears (Task 5).
2. Empty or whitespace-only prompt: "0 of 75 tokens", no error or stale tokens (Task 6).
3. Hugging Face unreachable: a message with "Try again" that works once the network is back (Task 6).
4. IndexedDB unavailable (private windows): the page still works, just without caching (Task 4).
5. Prompt containing `<b>` or `<|endoftext|>`: shown literally, as typed (Tasks 2 and 6).

---

### Task 1: Model catalog and repo names

**Files:** Create `assets/js/catalog.js`, `assets/js/repo.js`. Test `tests/catalog.test.js`, `tests/repo.test.js`.

**Interfaces (produces):**
- `TOKENIZERS: Record<string, { name, repo, revision, path, mb }>`
- `MODELS: { name, kind: "Image"|"Video", encoders: Encoder[] }[]`, `Encoder = { tokenizer: string, max: number|null, chunk?: true, template?: true, source: string }`
- `findModel(name: string|null): Model`, first model when unknown
- `parseRepo(input: string): string|null`, `tokenizerUrl({ repo, revision = "main", path = "tokenizer.json" }): string`

- [ ] **Step 1: Create the branch** `model-first-page` (a git worktree).
- [ ] **Step 2: Write the failing tests**

```js
test("every encoder points at a known tokenizer, with a source", () => {
	for (const m of MODELS) for (const e of m.encoders) {
		expect(TOKENIZERS[e.tokenizer]).toBeDefined();
		expect(e.source).toMatch(/\S/);
	}
});
test("no model repeats a tokenizer", () => {
	for (const m of MODELS) expect(new Set(m.encoders.map((e) => e.tokenizer)).size).toBe(m.encoders.length);
});
test("built-ins are pinned", () => {
	for (const t of Object.values(TOKENIZERS)) expect(t.revision).toMatch(/^[0-9a-f]{40}$/);
});
test("catalog size", () => { expect(MODELS).toHaveLength(24); expect(Object.keys(TOKENIZERS)).toHaveLength(9); });
test.each([["SD1"], [null], ["nope"]])("findModel(%s) falls back", (n) => expect(findModel(n)).toBe(MODELS[0]));

test.each([
	["Qwen/Qwen3-8B", "Qwen/Qwen3-8B"],
	["  https://huggingface.co/Qwen/Qwen3-8B/tree/main ", "Qwen/Qwen3-8B"],
	["../evil", null], ["a/..", null], ["a/.", null], ["Qwen", null], ["", null],
	["https://evil.com/a/b", null], ["a/b?x=1", null], ["a/b#c", null], ["a%2f/b", null],
])("parseRepo(%s)", (i, o) => expect(parseRepo(i)).toBe(o));
test("url", () => expect(tokenizerUrl({ repo: "a/b", revision: "abc", path: "tokenizer/tokenizer.json" }))
	.toBe("https://huggingface.co/a/b/resolve/abc/tokenizer/tokenizer.json"));
```

- [ ] **Step 3: Run** `npx vitest run tests/catalog.test.js tests/repo.test.js`. Expected: FAIL, modules missing.
- [ ] **Step 4: Implement.** Copy models, limits, names, paths and sizes from `prototypes/engine.js` (`enc`→`encoders`, `t`→`tokenizer`). `source` names the diffusers pipeline file, e.g. `diffusers flux/pipeline_flux.py`; MOSS uses `OpenMOSS-Team/MOSS-Image-SFT pipeline_moss_image.py`; CLIP uses `CLIP context length 77`. Name segments match `/^[A-Za-z0-9][\w.-]*$/`. Revisions:

| id | revision |
|---|---|
| clip | 32bd64288804d66eefd0ccbe215aa642df71cc41 |
| t5 | df1b051c49625cf57a3d0d8d3863ed4d13564fe4 |
| umt5 | 66cb9e7e85526fe440a945569e42c72fb6cbc0ad |
| qwen | cc594898137f460bfe9f0759e9844b3ce807cfb5 |
| qwen35 | f972bd4b4b9e3852133cc5da954d87bc32cd8fb9 |
| mistral | ba6496e3dce1d0bdc93848804b1d4b9d5f3c57bc |
| gemma | 53504abd8178b30685b6c4c7a4cd181ff78b73e9 |
| llama3 | a2856192dd7c25b842431f39c179a6c2c2f627d1 |
| aura | f16d500f22e8689f10581936c6a453d7c6fe646a |

- [ ] **Step 5: Run the tests.** Expected: PASS.
- [ ] **Step 6: Check the pins resolve.** Request each `tokenizerUrl` with `curl -sIL`. Expected: 200 for all nine.
- [ ] **Step 7: Commit** the four files: `Add model catalog with pinned tokenizers`.

### Task 2: Match tokens to the prompt text

**Files:** Create `assets/js/align.js`. Test `tests/align.test.js`.

**Interfaces (produces):**
- `alignTokens(prompt: string, tokens: string[], ids: number[], byteLevel: boolean): Piece[]`, `Piece = { start, end, text, blank: boolean, tokens: { id, raw }[] }`. Offsets are UTF-16 indexes into `prompt`; tokens sharing one character share a piece.
- `splitByLimit(pieces: Piece[], { max, chunk }): { pieces: Piece[], over: boolean }[]`. A piece belongs to the segment its first token falls in. `max: null` gives one segment.

- [ ] **Step 1: Write the failing tests** (token strings are real output from these tokenizers)

```js
const texts = (p, t, b) => alignTokens(p, t, t.map((_, i) => i), b).map((x) => x.text);
test("CLIP keeps case and accents", () => expect(texts("A glorious dog, hydrology café",
	["a</w>", "glorious</w>", "dog</w>", ",</w>", "hydro", "logy</w>", "cafÃ©</w>"], true))
	.toEqual(["A", "glorious", "dog", ",", "hydro", "logy", "café"]));
test("tokens sharing a character share a piece", () => {
	const [p] = alignTokens("🦊", ["ðŁ¦", "Ĭ</w>"], [6040, 488], true);
	expect(p).toMatchObject({ text: "🦊", start: 0, end: 2 });
	expect(p.tokens.map((t) => t.id)).toEqual([6040, 488]);
});
test("sentencepiece byte fallback", () => expect(texts("dog 🦊",
	["▁dog", "▁", "<0xF0>", "<0x9F>", "<0xA6>", "<0x8A>"], false)).toEqual(["dog", "␣", "🦊"]));
test("T5 lone space sits after the space it stands for", () => {
	const p = alignTokens("outside a", ["▁outside", "▁", "a"], [1, 3, 9], false);
	expect(p[1]).toMatchObject({ text: "␣", blank: true, start: 8, end: 8 });
});
test("newline", () => expect(texts("a\nb", ["a", "Ċ", "b"], true)).toEqual(["a", "↵", "b"]));
test("markup and special tokens stay literal", () => {
	expect(texts("<b>", ["<", "b", ">"], true)).toEqual(["<", "b", ">"]);
	expect(texts("<|endoftext|>", ["<|endoftext|>"], true)).toEqual(["<|endoftext|>"]);
});
test("recovers after normalised text", () => expect(texts("wait… dog", ["▁wait", "...", "▁dog"], false))
	.toEqual(["wait", "…", "dog"]));
test("empty", () => expect(alignTokens("", [], [], true)).toEqual([]));

const n = (k) => Array.from({ length: k }, (_, i) => ({ start: i, end: i + 1, text: "x", blank: false, tokens: [{ id: i, raw: "x" }] }));
const shape = (s) => s.map((x) => [x.pieces.length, x.over]);
test("limits", () => {
	expect(shape(splitByLimit(n(75), { max: 75 }))).toEqual([[75, false]]);
	expect(shape(splitByLimit(n(77), { max: 75 }))).toEqual([[75, false], [2, true]]);
	expect(shape(splitByLimit(n(154), { max: 75, chunk: true }))).toEqual([[75, false], [75, false], [4, false]]);
	expect(shape(splitByLimit(n(9), { max: null }))).toEqual([[9, false]]);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/align.test.js`. Expected: FAIL, module missing.
- [ ] **Step 3: Implement**, porting the byte-walk in `prototypes/engine.js` `encode()`: compare lowercase bytes; on a mismatch, scan up to 24 bytes ahead for the next token's text and consume to there.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit:** `Align tokens with the original prompt text`.

### Task 3: WASM returns errors

**Files:** Modify `src/lib.rs`. Test `tests/wasm.test.js`; create `tests/fixtures/tiny.json`.

**Interfaces (produces):** JS `new SDTokenizer(bytes)` and `.encode(text, false)` throw an `Error` instead of trapping. `tiny.json` is a valid WordLevel tokenizer with a `Whitespace` pre-tokenizer and vocab `{"[UNK]":0,"a":1,"dog":2,"cat":3}`.

- [ ] **Step 1: Write the failing test.** Load `pkg/` with `initSync({ module: readFileSync("pkg/sd_tokenizer_bg.wasm") })`.

```js
test("bad input throws and leaves WASM usable", () => {
	expect(() => new SDTokenizer(new TextEncoder().encode("nope"))).toThrow(Error);
	let err;
	try { new SDTokenizer(new TextEncoder().encode("nope")); } catch (e) { err = e; }
	expect(err).not.toBeInstanceOf(WebAssembly.RuntimeError);
	const e = new SDTokenizer(readFileSync("tests/fixtures/tiny.json")).encode("a dog", false);
	expect([...e.input_ids]).toEqual([1, 2]);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/wasm.test.js`. Expected: FAIL with `RuntimeError: unreachable`.
- [ ] **Step 3: Change signatures** to `from_buffer(json: &[u8]) -> Result<SDTokenizer, JsError>` and `encode(&self, text: &str, add_special_tokens: bool) -> Result<EncodingWasm, JsError>`; update the wasm tests in the file to unwrap.
- [ ] **Step 4: Build and test.** `wasm-pack build --target web`, then in parallel `npx vitest run tests/wasm.test.js` and `cargo test`. Expected: PASS.
- [ ] **Step 5: Commit:** `Return tokenizer errors from WASM`.

### Task 4: Download and cache

**Files:** Create `assets/js/download.js`, `assets/js/cache.js` (move `TokenizerCache` out of `worker.js`). Test `tests/download.test.js`, `tests/cache.test.js`.

**Interfaces (produces):**
- `downloadTokenizer(url, repo, { maxBytes = 50_000_000, onProgress, fetch = globalThis.fetch }): Promise<Uint8Array>`; `onProgress(receivedBytes)`
- `class TokenizerCache { get(url): Promise<Uint8Array|null>; put(url, bytes, { added }): Promise<void> }`; neither rejects
- `addedToEvict(entries: { url, added, timestamp }[], keep = 3): string[]`

- [ ] **Step 1: Write the failing tests** using fake `fetch` functions returning `Response` objects:

```js
test.each([
	[401, "a/b requires a Hugging Face login, or doesn’t exist."],
	[403, "a/b requires a Hugging Face login, or doesn’t exist."],
	[404, "a/b has no tokenizer.json."],
	[500, "Hugging Face returned 500 for a/b."],
])("status %i", (status, msg) => expect(downloadTokenizer("u", "a/b", { fetch: async () => new Response("x", { status }) })).rejects.toThrow(msg));
test("network failure", () => expect(downloadTokenizer("u", "a/b", { fetch: async () => { throw new TypeError("x"); } }))
	.rejects.toThrow("Couldn’t reach Hugging Face."));
test("stops at the size limit and cancels the stream", async () => {
	let cancelled = false;
	const body = new ReadableStream({ pull: (c) => c.enqueue(new Uint8Array(10)), cancel: () => { cancelled = true; } });
	await expect(downloadTokenizer("u", "a/b", { maxBytes: 25, fetch: async () => new Response(body) }))
		.rejects.toThrow("The tokenizer for a/b is over 50 MB.");
	expect(cancelled).toBe(true);
});
test("reports progress", async () => {
	const seen = [];
	const out = await downloadTokenizer("u", "a/b", { onProgress: (n) => seen.push(n), fetch: async () => new Response("abc") });
	expect(out).toHaveLength(3); expect(seen.at(-1)).toBe(3);
});
test("evicts only the oldest added repos", () => expect(addedToEvict([
	{ url: "built", added: false, timestamp: 0 },
	...[1, 2, 3, 4].map((t) => ({ url: `r${t}`, added: true, timestamp: t })),
])).toEqual(["r1"]));
test("works without IndexedDB", async () => { // Node has none
	const c = new TokenizerCache();
	expect(await c.get("u")).toBeNull();
	await expect(c.put("u", new Uint8Array(1), { added: false })).resolves.toBeUndefined();
});
```

- [ ] **Step 2: Run** `npx vitest run tests/download.test.js tests/cache.test.js`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement.** Bump the IndexedDB version to 3, dropping and recreating the store (old entries may hold cached error pages). Key by URL. Keep the 7-day expiry. After `put`, delete what `addedToEvict` returns.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit:** `Check, cap and cache tokenizer downloads`.

### Task 5: Worker and client

**Files:** Rewrite `assets/js/worker.js`; create `assets/js/client.js`. Test `tests/client.test.js`.

**Interfaces:**
- Consumes: Tasks 1-4.
- Messages to worker: `{ requestId, tokenizer: { key, repo, revision, path, added }, prompt }`.
- Messages from worker: `{ requestId, key, type: "progress", bytes }`, `{ …, type: "working" }` (download done, sent before parsing or tokenizing), `{ …, type: "result", pieces, ids }`, `{ …, type: "error", message }`.
- Produces: `createClient({ createWorker, onUpdate, timeoutMs = 10_000 })` returning `{ request(tokenizers, prompt), dispose() }`. `onUpdate(key, state)`, `state = { status: "loading", bytes } | { status: "ready", pieces, ids, prompt } | { status: "error", message }`. Each `request` replaces the previous one.

- [ ] **Step 1: Write the failing tests** with a fake worker (`postMessage`, `terminate`, `onmessage`, `onerror`) and `vi.useFakeTimers()`:

```js
test("ignores results from an earlier request")          // request A, request B, reply to A → onUpdate not called with A's result
test("times out 10 s after 'working', restarts the worker") // error message: "This tokenizer took too long, so it was stopped."; terminate called once; next request uses a second worker
test("download time doesn't count")                      // 60 s of progress messages → no timeout
test("a worker crash reports an error and restarts")     // onerror → "This tokenizer couldn’t be loaded."; createWorker called twice
test("one failure leaves the other tokenizer alone")     // error for t5 → clip still reaches "ready"
```
The comments give each test's exact assertions. After a restart, re-send only the current request's tokenizers that have not finished or failed.

- [ ] **Step 2: Run** `npx vitest run tests/client.test.js`. Expected: FAIL, module missing.
- [ ] **Step 3: Implement both files.** The worker handles its queue one tokenizer at a time, keeps loaded tokenizers in a `Map` by key, detects `byteLevel` with `/"type":\s*"ByteLevel"/` on the JSON, calls `free()` on encodings, and caches bytes only after they parse successfully.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit:** `Add worker client with timeouts and restarts`.

### Task 6: The page

**Files:**
- Rewrite `assets/js/components/TokenizerApp.jsx`, `ModelSelector.jsx`, `TokenList.jsx`; create `EncoderResult.jsx`, `RepoField.jsx` beside them.
- Modify `assets/css/main.css`, `playwright.config.ts` (only if the installed browser needs it).
- Delete after confirming nothing imports them: `assets/js/App.jsx`, `TokenDisplay.jsx`, `TokenList.jsx`, `TokenizerForm.jsx`, `useTokenizer.js`, `models.js`.
- Test `e2e-tests/index/index.spec.js` (replace the "loads models" test, which asserts nothing).

**Interfaces (consumes):** `MODELS`, `TOKENIZERS`, `findModel`, `parseRepo`, `createClient`, `splitByLimit`.

- [ ] **Step 1: Write the failing e2e tests.** Route `https://huggingface.co/**` to `tests/fixtures/tiny.json` so no test needs the network.

```
first visit: SD 1.x / 2.x is pressed; typing "a dog" shows "2 of 75 tokens"
saved model "SD1" in localStorage: same as a first visit
empty and "   " prompt: "0 of 75 tokens", no error, no tokens
76 × "dog ": SDXL shows "76 tokens in 2 chunks of 75" and "75 tokens, new chunk"
76 × "dog ": FLUX.1 CLIP shows "76 of 75 tokens" and "75 tokens, cut off here"
SDXL shows exactly one result heading, "CLIP"
prompt "<b>dog</b>": the text appears literally and the results contain no <b> element
adding "a/b": it is selected and shows "2 tokens" with no "of"
adding "../x": "Use owner/name, like Qwen/Qwen3-8B."
route aborted, then restored: "Couldn’t reach Hugging Face." then "Try again" shows tokens
Clear empties the prompt; Show example fills it
390px wide: document.scrollWidth <= innerWidth
```

- [ ] **Step 2: Run** `npx playwright test --project=chromium`. Expected: FAIL. If the browser is missing, run `npx playwright install chromium`.
- [ ] **Step 3: Implement**, following `prototypes/a.*` for layout and states.
  - Debounce typing by 120 ms. Remember the selected built-in model in `localStorage` key `selected-model`; added repos (latest 3) in `added-repos`. Always start on a built-in model.
  - Model buttons use `aria-pressed`; the search field and repo field have labels.
  - Template note: `{model} adds its own instructions around the prompt, which also count toward {max}.`
  - Loading text: `Downloading 3.1 of 7.0 MB`; no total for added repos.
  - Remove the `glow-up` animation, `.metadata` boxes, `.token-0`–`.token-3` and the grey button hover.
- [ ] **Step 4: Run** the e2e tests and `npx vitest run` in parallel. Expected: PASS.
- [ ] **Step 5: Commit:** `Rebuild the page around choosing a model`.

### Task 7: Notes, real-data check, cleanup

**Files:** Modify `index.html`, `README.md` (if it lists models). Delete `prototypes/`.

- [ ] **Step 1: Update the notes in `index.html`.** Generate the models table's rows from `catalog.js` by rendering it in React in place of the static table. Replace the privacy and bandwidth answers with:
  - "Your prompt stays in your browser. Tokenizer files are downloaded from Hugging Face, which can see which files you request."
  - "Each tokenizer is a 1–20 MB download the first time you use it. Your browser keeps it for 7 days."
  - Meta description: "See how image and video models split your prompt into tokens, and whether it fits their limit."
  - Remove the 40vh gap above the notes and fix "Inspector your LoRA models" to "Inspect your LoRA models".
- [ ] **Step 2: Check with real tokenizers.** In the dev server, open each of the 24 models with the prompt `A glorious dog, hydrology café 🦊`. Expected: no errors, and `café` and `🦊` intact. CLIP must show `hydro` `logy`. Test one real added repo (`HuggingFaceTB/SmolLM2-135M`) and one gated repo (`krea/Krea-2-Turbo`, login message).
- [ ] **Step 3: Check colours** in Chrome's emulation for protanopia, deuteranopia, tritanopia and achromatopsia. Expected: neighbouring tokens distinguishable in each.
- [ ] **Step 4: Delete `prototypes/`** after confirming nothing imports it.
- [ ] **Step 5: Run in parallel:** `npx vitest run`, `npx playwright test --project=chromium`, `cargo test`, `npx vite build`. Expected: all pass.
- [ ] **Step 6: Commit:** `Update notes and remove prototypes`. Do not push; ask the user.
