import { expect, test } from "vitest";
import { alignTokens, splitByLimit } from "../assets/js/align.js";

// Token strings are real output from these tokenizers.
const texts = (p, t, b) => alignTokens(p, t, t.map((_, i) => i), b).map((x) => x.text);

test("CLIP keeps case and accents", () =>
	expect(
		texts(
			"A glorious dog, hydrology café",
			["a</w>", "glorious</w>", "dog</w>", ",</w>", "hydro", "logy</w>", "cafÃ©</w>"],
			true,
		),
	).toEqual(["A", "glorious", "dog", ",", "hydro", "logy", "café"]));
test("tokens sharing a character share a piece", () => {
	const [p] = alignTokens("🦊", ["ðŁ¦", "Ĭ</w>"], [6040, 488], true);
	expect(p).toMatchObject({ text: "🦊", start: 0, end: 2 });
	expect(p.tokens.map((t) => t.id)).toEqual([6040, 488]);
});
test("sentencepiece byte fallback", () =>
	expect(texts("dog 🦊", ["▁dog", "▁", "<0xF0>", "<0x9F>", "<0xA6>", "<0x8A>"], false)).toEqual([
		"dog",
		"␣",
		"🦊",
	]));
test("T5 lone space sits after the space it stands for", () => {
	const p = alignTokens("outside a", ["▁outside", "▁", "a"], [1, 3, 9], false);
	expect(p[1]).toMatchObject({ text: "␣", blank: true, start: 8, end: 8 });
});
test("newline", () => expect(texts("a\nb", ["a", "Ċ", "b"], true)).toEqual(["a", "↵", "b"]));
test("markup and special tokens stay literal", () => {
	expect(texts("<b>", ["<", "b", ">"], true)).toEqual(["<", "b", ">"]);
	expect(texts("<|endoftext|>", ["<|endoftext|>"], true)).toEqual(["<|endoftext|>"]);
});
test("recovers after normalised text", () =>
	expect(texts("wait… dog", ["▁wait", "...", "▁dog"], false)).toEqual(["wait", "…", "dog"]));
test("matches accented capitals whether or not the tokenizer lowercases", () => {
	expect(texts("Ét", ["Ãī", "t"], true)).toEqual(["É", "t"]);
	expect(texts("Ét", ["Ã©", "t</w>"], true)).toEqual(["É", "t"]);
});
test("empty", () => expect(alignTokens("", [], [], true)).toEqual([]));

const n = (k) =>
	Array.from({ length: k }, (_, i) => ({
		start: i,
		end: i + 1,
		text: "x",
		blank: false,
		tokens: [{ id: i, raw: "x" }],
	}));
const shape = (s) => s.map((x) => [x.pieces.length, x.over]);
test("limits", () => {
	expect(shape(splitByLimit(n(75), { max: 75 }))).toEqual([[75, false]]);
	expect(shape(splitByLimit(n(77), { max: 75 }))).toEqual([[75, false], [2, true]]);
	expect(shape(splitByLimit(n(154), { max: 75, chunk: true }))).toEqual([
		[75, false],
		[75, false],
		[4, false],
	]);
	expect(shape(splitByLimit(n(9), { max: null }))).toEqual([[9, false]]);
});
test("a character split across the limit stays with its first token", () => {
	const [a, b, c] = n(3);
	b.tokens.push({ id: 9, raw: "x" });
	expect(splitByLimit([a, b, c], { max: 2 }).map((s) => s.pieces)).toEqual([[a, b], [c]]);
});

test("WordPiece continuation marks aren't part of the text", () => {
	const wordPiece = (p, t) => alignTokens(p, t, t.map((_, i) => i), false, "##").map((x) => x.text);
	expect(wordPiece("photorealistic dog", ["photo", "##real", "##istic", "dog"])).toEqual([
		"photo",
		"real",
		"istic",
		"dog",
	]);
	expect(alignTokens("unbe", ["un", "##be"], [1, 2], false, "##")[1].tokens[0].raw).toBe("##be");
});
