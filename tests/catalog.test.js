import { expect, test } from "vitest";
import { findModel, MODELS, TOKENIZERS } from "../assets/js/catalog.js";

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
	expect(MODELS).toHaveLength(24);
	expect(Object.keys(TOKENIZERS)).toHaveLength(9);
});
test.each([["SD1"], [null], ["nope"]])("findModel(%s) falls back", (n) =>
	expect(findModel(n)).toBe(MODELS[0]));
test("findModel finds by name", () => expect(findModel("Wan 2").name).toBe("Wan 2"));
