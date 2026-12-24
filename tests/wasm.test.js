import { readFileSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
import { initSync, SDTokenizer } from "../pkg/sd_tokenizer.js";

beforeAll(() => {
	initSync({ module: readFileSync("pkg/sd_tokenizer_bg.wasm") });
});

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
