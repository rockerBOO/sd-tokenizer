import { expect, test } from "vitest";
import { downloadTokenizer } from "../assets/js/download.js";

test.each([
	[401, "a/b requires a Hugging Face login, or doesn’t exist."],
	[403, "a/b requires a Hugging Face login, or doesn’t exist."],
	[404, "a/b has no tokenizer.json."],
	[500, "Hugging Face returned 500 for a/b."],
])("status %i", (status, msg) =>
	expect(
		downloadTokenizer("u", "a/b", { fetch: async () => new Response("x", { status }) }),
	).rejects.toThrow(msg));

test("network failure", () =>
	expect(
		downloadTokenizer("u", "a/b", {
			fetch: async () => {
				throw new TypeError("x");
			},
		}),
	).rejects.toThrow("Couldn’t reach Hugging Face."));

test("connection lost partway", () => {
	let sent = false;
	const body = new ReadableStream({
		pull: (c) => {
			if (sent) c.error(new TypeError("network error"));
			else c.enqueue(new Uint8Array(10));
			sent = true;
		},
	});
	return expect(
		downloadTokenizer("u", "a/b", { fetch: async () => new Response(body) }),
	).rejects.toThrow("Couldn’t reach Hugging Face.");
});

test("stops at the size limit and cancels the stream", async () => {
	let cancelled = false;
	const body = new ReadableStream({
		pull: (c) => c.enqueue(new Uint8Array(10)),
		cancel: () => {
			cancelled = true;
		},
	});
	await expect(
		downloadTokenizer("u", "a/b", { maxBytes: 25, fetch: async () => new Response(body) }),
	).rejects.toThrow("The tokenizer for a/b is over 50 MB.");
	expect(cancelled).toBe(true);
});

test("reports progress and returns every byte in order", async () => {
	const seen = [];
	const body = new ReadableStream({
		start: (c) => {
			c.enqueue(new Uint8Array([1, 2]));
			c.enqueue(new Uint8Array([3]));
			c.close();
		},
	});
	const out = await downloadTokenizer("u", "a/b", {
		onProgress: (n) => seen.push(n),
		fetch: async () => new Response(body),
	});
	expect([...out]).toEqual([1, 2, 3]);
	expect(seen).toEqual([2, 3]);
});
