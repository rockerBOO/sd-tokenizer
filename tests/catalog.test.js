import { expect, test } from "vitest";
import { findModel, MODELS, TOKENIZERS } from "../assets/js/catalog.js";
import { encoderName } from "../assets/js/labels.js";
import { Loaded } from "../assets/js/loaded.js";

test("every encoder points at a known tokenizer, with a source", () => {
	for (const m of MODELS)
		for (const e of m.encoders) {
			expect(TOKENIZERS[e.tokenizer]).toBeDefined();
			expect(e.source).toMatch(/\S/);
		}
});
test("no model repeats a tokenizer", () => {
	for (const m of MODELS)
		expect(new Set(m.encoders.map((e) => e.tokenizer)).size).toBe(m.encoders.length);
});
test("built-ins are pinned", () => {
	for (const t of Object.values(TOKENIZERS)) expect(t.revision).toMatch(/^[0-9a-f]{40}$/);
});
test("catalog size", () => {
	expect(MODELS).toHaveLength(29);
	expect(Object.keys(TOKENIZERS)).toHaveLength(10);
});
test.each([["SD1"], [null], ["nope"]])("findModel(%s) falls back", (n) =>
	expect(findModel(n).name).toBe("Stable Diffusion 1.x / 2.x"));
test("findModel finds by name", () => expect(findModel("Wan 2").name).toBe("Wan 2"));
test("every model has a Hugging Face repo, except Mochi 1, whose repo is gone", () => {
	expect(MODELS.filter((m) => !m.repo).map((m) => m.name)).toEqual(["Mochi 1"]);
	for (const m of MODELS) if (m.repo) expect(m.repo).toMatch(/^[\w.-]+\/[\w.-]+$/);
});
test("every encoder names the text encoders it stands for", () => {
	for (const m of MODELS)
		for (const e of m.encoders) {
			expect(e.textEncoders.length).toBeGreaterThan(0);
			for (const t of e.textEncoders) {
				expect(t.tokenizer).toBe(e.tokenizer);
				expect(t.repo).toMatch(/^[\w.-]+\/[\w.-]+$/);
			}
		}
});
test("names say whether text encoders are used together or depend on the version", () => {
	const names = (model) => findModel(model).encoders.map(encoderName);
	expect(names("Stable Diffusion XL")).toEqual(["CLIP ViT-L and OpenCLIP ViT-bigG"]);
	expect(names("FLUX.2 Klein")).toEqual(["Qwen3-4B or Qwen3-8B"]);
	expect(names("FLUX.3 Klein")).toEqual(["Qwen3-VL-4B"]);
	expect(encoderName({ tokenizer: "a/b", max: null })).toBe("a/b");
});
test("models are in alphabetical order", () => {
	const names = MODELS.map((m) => m.name.toLowerCase());
	expect(names).toEqual([...names].sort());
});
test("limits leave room for each model's own instructions", () => {
	const max = (model, i = 0) => findModel(model).encoders[i].max;
	expect(max("FLUX.2 dev")).toBe(480);
	expect(max("FLUX.2 Klein")).toBe(509);
	expect(max("Z-Image")).toBe(509);
	expect(max("Ideogram 4")).toBe(2040);
	expect(max("Lumina Image 2")).toBe(225);
	expect(max("Krea 2")).toBe(507);
	expect(max("Sana")).toBe(299);
	expect(max("HiDream I1", 2)).toBe(127);
	for (const m of MODELS)
		for (const e of m.encoders) if (e.instructions) expect(e.max + e.instructions).toBe(e.total);
});
test("a model's tokenizers all fit in memory together", () => {
	for (const m of MODELS) {
		const loaded = new Loaded();
		const keys = m.encoders.map((e) => e.tokenizer);
		for (const key of keys)
			loaded.add(key, TOKENIZERS[key].mb, { promise: Promise.resolve({ tokenizer: { free() {} } }) });
		for (const key of keys) expect(loaded.use(key), `${m.name} ${key}`).toBeDefined();
	}
});
