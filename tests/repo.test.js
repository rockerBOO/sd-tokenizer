import { expect, test } from "vitest";
import { parseRepo, tokenizerUrl } from "../assets/js/repo.js";

test.each([
	["Qwen/Qwen3-8B", "Qwen/Qwen3-8B"],
	["  https://huggingface.co/Qwen/Qwen3-8B/tree/main ", "Qwen/Qwen3-8B"],
	["../evil", null],
	["a/..", null],
	["a/.", null],
	["Qwen", null],
	["", null],
	["https://evil.com/a/b", null],
	["a/b?x=1", null],
	["a/b#c", null],
	["a%2f/b", null],
])("parseRepo(%s)", (i, o) => expect(parseRepo(i)).toBe(o));

test("url", () =>
	expect(tokenizerUrl({ repo: "a/b", revision: "abc", path: "tokenizer/tokenizer.json" })).toBe(
		"https://huggingface.co/a/b/resolve/abc/tokenizer/tokenizer.json",
	));
test("url defaults to main and tokenizer.json", () =>
	expect(tokenizerUrl({ repo: "a/b" })).toBe("https://huggingface.co/a/b/resolve/main/tokenizer.json"));
