import { expect, test, vi } from "vitest";
import { downloadTokenizer, fetchSize, Partials } from "../assets/js/download.js";

test.each([
	[401, "a/b requires a Hugging Face login, or doesn’t exist."],
	[403, "a/b requires a Hugging Face login, or doesn’t exist."],
	[404, "a/b has no tokenizer.json."],
	[500, "Hugging Face returned 500 for a/b."],
])("status %i", (status, msg) =>
	expect(
		downloadTokenizer("u", "a/b", { fetch: async () => new Response("x", { status }) }),
	).rejects.toThrow(msg));

// A server for a file of bytes 1 to 6. Each step says how one request goes:
// `send` is how many bytes arrive before the connection drops, or stalls.
const FILE = [1, 2, 3, 4, 5, 6];
function server(steps) {
	const asked = [];
	const fetch = async (_url, { headers, signal }) => {
		const range = headers?.Range;
		asked.push(range ?? "all");
		const step = steps.shift() ?? {};
		if (step.unreachable) throw new TypeError("x");
		if (step.silent) return new Promise(() => {});
		if (step.status) return new Response("x", { status: step.status });
		const start = range && !step.ignoresRange ? Number(range.match(/\d+/)[0]) : 0;
		const rest = FILE.slice(start, start + (step.send ?? FILE.length));
		let sent = false;
		const body = new ReadableStream({
			pull(c) {
				if (!sent && rest.length) {
					sent = true;
					return c.enqueue(new Uint8Array(rest));
				}
				if (step.stalls) return new Promise(() => {});
				if (step.send === undefined) c.close();
				else c.error(new TypeError("network error"));
			},
		});
		signal?.addEventListener("abort", () => {
			step.aborted = true;
		});
		const etag = step.etag ?? (start ? '"v1"' : 'W/"v1"');
		return new Response(body, {
			status: start ? 206 : 200,
			headers: {
				etag,
				...(start && { "content-range": `bytes ${start}-5/${step.total ?? 6}` }),
			},
		});
	};
	return { fetch, asked };
}
const get = (fetch, options) =>
	downloadTokenizer("u", "a/b", { fetch, retryMs: 0, ...options });

test("gives up when Hugging Face can't be reached three times", async () => {
	const { fetch, asked } = server(Array(9).fill({ unreachable: true }));
	await expect(get(fetch)).rejects.toThrow("Couldn’t reach Hugging Face.");
	expect(asked).toEqual(["all", "all", "all"]);
});

test("continues where a lost connection left off, and says so", async () => {
	const { fetch, asked } = server([{ send: 2 }, { send: 1 }]);
	const seen = [];
	const out = await get(fetch, {
		onProgress: (n) => seen.push(n),
		onInterrupted: (n) => seen.push(`interrupted at ${n}`),
	});
	expect([...out]).toEqual(FILE);
	expect(asked).toEqual(["all", "bytes=2-", "bytes=3-"]);
	expect(seen).toEqual([2, "interrupted at 2", 3, "interrupted at 3", 6]);
});

test("only attempts that bring nothing new count towards giving up", async () => {
	const { fetch } = server([
		{ send: 1 },
		{ unreachable: true },
		{ unreachable: true },
		{ send: 1 },
		{ unreachable: true },
		{ unreachable: true },
	]);
	expect([...(await get(fetch))]).toEqual(FILE);
});

test("a server that always starts over and drops doesn't loop forever", async () => {
	const { fetch, asked } = server(Array(20).fill({ send: 2, ignoresRange: true }));
	await expect(get(fetch)).rejects.toThrow("The download stopped partway.");
	expect(asked).toHaveLength(4);
});

test("30 s without data counts as interrupted, slow data doesn't", async () => {
	vi.useFakeTimers();
	try {
		const stalled = { send: 2, stalls: true };
		const { fetch, asked } = server([stalled]);
		const interrupted = vi.fn();
		const out = get(fetch, { onInterrupted: interrupted });
		await vi.advanceTimersByTimeAsync(29_000);
		expect(interrupted).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(2_000);
		expect(interrupted).toHaveBeenCalledTimes(1);
		expect(stalled.aborted).toBe(true);
		expect([...(await out)]).toEqual(FILE);
		expect(asked).toEqual(["all", "bytes=2-"]);

		let left = 4;
		const slow = new ReadableStream({
			pull: (c) =>
				new Promise((resolve) =>
					setTimeout(() => {
						if (left-- > 0) c.enqueue(new Uint8Array([left]));
						else c.close();
						resolve();
					}, 25_000),
				),
		});
		const slowly = get(async () => new Response(slow), { onInterrupted: interrupted });
		await vi.advanceTimersByTimeAsync(130_000);
		expect([...(await slowly)]).toEqual([3, 2, 1, 0]);
		expect(interrupted).toHaveBeenCalledTimes(1);
	} finally {
		vi.useRealTimers();
	}
});

test("gives up on a server that never answers", async () => {
	vi.useFakeTimers();
	try {
		const { fetch } = server(Array(3).fill({ silent: true }));
		const failed = expect(get(fetch)).rejects.toThrow("Couldn’t reach Hugging Face.");
		await vi.advanceTimersByTimeAsync(91_000);
		await failed;
	} finally {
		vi.useRealTimers();
	}
});

test.each([
	["the file changed", { etag: '"v2"' }],
	["the size doesn't match", { total: 9 }],
	["the server can't continue it", { status: 416 }],
])("starts over when %s", async (_, step) => {
	const { fetch, asked } = server([{ send: 2 }, step]);
	expect([...(await get(fetch))]).toEqual(FILE);
	expect(asked).toEqual(["all", "bytes=2-", "all"]);
});

test("trying again continues the same download", async () => {
	const { fetch, asked } = server([{ send: 2 }, ...Array(3).fill({ unreachable: true })]);
	const partials = new Partials();
	await expect(get(fetch, { partial: partials.for("u") })).rejects.toThrow(
		"The download stopped partway. Trying again will continue from there.",
	);
	expect([...(await get(fetch, { partial: partials.for("u") }))]).toEqual(FILE);
	expect(asked.at(-1)).toBe("bytes=2-");
});

test("keeps the three latest unfinished downloads", () => {
	const partials = new Partials();
	const a = partials.for("a");
	const b = partials.for("b");
	partials.for("c");
	expect(partials.for("a")).toBe(a);
	partials.for("d");
	expect(partials.for("a")).toBe(a);
	expect(partials.for("b")).not.toBe(b);
	partials.remove("a");
	expect(partials.for("a")).not.toBe(a);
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

test("finds the size of a file without downloading it", async () => {
	const asked = [];
	const fetch = async (_url, { headers }) => {
		asked.push(headers.Range);
		return new Response("x", {
			status: 206,
			headers: { "content-range": "bytes 0-0/7031645" },
		});
	};
	expect(await fetchSize("u", { fetch })).toBe(7031645);
	expect(asked).toEqual(["bytes=0-0"]);
});

test.each([
	["the server doesn't say", async () => new Response("x")],
	["it can't be reached", async () => Promise.reject(new TypeError("x"))],
])("the size is unknown when %s", async (_, fetch) =>
	expect(await fetchSize("u", { fetch })).toBeNull());
