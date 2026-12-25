import { readFileSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
import { initSync, SDTokenizer } from "../pkg/sd_tokenizer.js";

let wasm;
beforeAll(() => {
	wasm = initSync({ module: readFileSync("pkg/sd_tokenizer_bg.wasm") });
});

const load = (file) => new SDTokenizer(new TextEncoder().encode(JSON.stringify(file)));
const file = (model, extra) => ({ version: "1.0", added_tokens: [], model, ...extra });

test("bad input throws and leaves WASM usable", () => {
	let err;
	try {
		new SDTokenizer(new TextEncoder().encode("nope"));
	} catch (e) {
		err = e;
	}
	expect(err).toBeInstanceOf(Error);
	expect(err).not.toBeInstanceOf(WebAssembly.RuntimeError);
	const e = new SDTokenizer(readFileSync("tests/fixtures/tiny.json")).encode("a dog", false);
	expect([...e.input_ids]).toEqual([1, 2]);
});

test("truncation and padding saved in the file don't change the count", () => {
	const file = JSON.parse(readFileSync("tests/fixtures/tiny.json", "utf8"));
	file.truncation = { direction: "Right", max_length: 4, strategy: "LongestFirst", stride: 0 };
	file.padding = {
		strategy: { Fixed: 4 },
		direction: "Right",
		pad_to_multiple_of: null,
		pad_id: 0,
		pad_type_id: 0,
		pad_token: "[UNK]",
	};
	const tokenizer = new SDTokenizer(new TextEncoder().encode(JSON.stringify(file)));
	expect([...tokenizer.encode("a dog", false).input_ids]).toEqual([1, 2]);
	expect([...tokenizer.encode("a dog a dog a dog", false).input_ids]).toEqual([1, 2, 1, 2, 1, 2]);
});

test("merges can be text or pairs, and come before the vocabulary", () => {
	const vocab = { a: 0, b: 1, ab: 2, c: 3, abc: 4 };
	const merges = [["a b", "ab c"], [["a", "b"], ["ab", "c"]]];
	for (const m of merges) {
		const tokenizer = load(file({ type: "BPE", merges: m, vocab }));
		expect([...tokenizer.encode("abcab", false).input_ids]).toEqual([4, 2]);
	}
});

test("added tokens keep their vocabulary id, or are numbered after it", () => {
	const added = (id, content) => ({
		id, content, single_word: false, lstrip: false, rstrip: false, normalized: false, special: true,
	});
	const tokenizer = load(
		file(
			{ type: "BPE", vocab: { a: 0, b: 1, "<s>": 2 }, merges: [] },
			{ added_tokens: [added(2, "<s>"), added(3, "<x>"), added(4, "<y>")] },
		),
	);
	expect([...tokenizer.encode("<y>a<s>b<x>", false).input_ids]).toEqual([4, 0, 2, 1, 3]);
});

test("Unigram picks the best-scoring path", () => {
	const vocab = [["<unk>", 0], ["a", -3], ["b", -3], ["ab", -4], ["abc", -20], ["c", -2]];
	const tokenizer = load(file({ type: "Unigram", unk_id: 0, vocab }));
	expect([...tokenizer.encode("abcb?", false).input_ids]).toEqual([3, 5, 2, 0]);
});

test("says how the file spells its tokens", () => {
	const model = { type: "BPE", vocab: { a: 0 }, merges: [] };
	expect(load(file(model)).byte_level).toBe(false);
	expect(load(file(model)).continuing_prefix).toBeUndefined();
	const gpt = { type: "ByteLevel", add_prefix_space: false, trim_offsets: true, use_regex: true };
	expect(load(file(model, { pre_tokenizer: gpt })).byte_level).toBe(true);
	const wordpiece = {
		type: "WordPiece", unk_token: "[UNK]", continuing_subword_prefix: "##",
		max_input_chars_per_word: 100, vocab: { "[UNK]": 0, a: 1 },
	};
	expect(load(file(wordpiece)).continuing_prefix).toBe("##");
});

test("a large vocabulary loads without much more memory than its file", () => {
	const before = wasm.memory.buffer.byteLength;
	const vocab = [["<unk>", 0]];
	for (let i = 0; i < 150_000; i++) vocab.push([`t${(i * 2654435761 % 4294967296).toString(36)}`, -i / 1e4]);
	const bytes = new TextEncoder().encode(JSON.stringify(file({ type: "Unigram", unk_id: 0, vocab })));
	new SDTokenizer(bytes).free();
	const grown = wasm.memory.buffer.byteLength - before;
	expect(grown / 1e6).toBeLessThan(40);
});
