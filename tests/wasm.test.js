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
