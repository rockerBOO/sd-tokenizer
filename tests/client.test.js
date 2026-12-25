import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createClient } from "../assets/js/client.js";

const clip = { key: "clip", repo: "o/clip" };
const t5 = { key: "t5", repo: "o/t5" };
const pieces = [{ start: 0, end: 1, text: "a", blank: false, tokens: [{ id: 1, raw: "a" }] }];

let workers;
let updates;
let client;

// Stands in for the browser's Worker; tests play the worker's side by hand.
function createWorker() {
	const worker = {
		sent: [],
		terminated: 0,
		postMessage: (m) => worker.sent.push(m),
		terminate: () => worker.terminated++,
		reply: (message, body) =>
			worker.onmessage({ data: { requestId: message.requestId, key: message.tokenizer.key, ...body } }),
	};
	workers.push(worker);
	return worker;
}

beforeEach(() => {
	vi.useFakeTimers();
	workers = [];
	updates = [];
	client = createClient({ createWorker, onUpdate: (key, state) => updates.push([key, state]) });
});
afterEach(() => vi.useRealTimers());

const states = (key) => updates.filter(([k]) => k === key).map(([, s]) => s);

test("reports progress, then the result with its prompt", () => {
	client.request([clip], "a");
	const [w] = workers;
	expect(w.sent[0]).toMatchObject({ tokenizer: clip, prompt: "a" });
	w.reply(w.sent[0], { type: "progress", bytes: 5 });
	w.reply(w.sent[0], { type: "working" });
	w.reply(w.sent[0], { type: "result", pieces, ids: [1] });
	expect(states("clip")).toEqual([
		{ status: "loading", bytes: 5 },
		{ status: "ready", pieces, ids: [1], prompt: "a" },
	]);
});

test("says when a download was interrupted", () => {
	client.request([clip], "a");
	const [w] = workers;
	w.reply(w.sent[0], { type: "progress", bytes: 5, interrupted: true });
	w.reply(w.sent[0], { type: "progress", bytes: 6 });
	expect(states("clip")).toEqual([
		{ status: "loading", bytes: 5, interrupted: true },
		{ status: "loading", bytes: 6 },
	]);
});

test("passes on that a download needs a yes first", () => {
	client.request([{ ...clip, ask: true }], "a");
	const [w] = workers;
	expect(w.sent[0].tokenizer.ask).toBe(true);
	w.reply(w.sent[0], { type: "ask", mb: 2.2 });
	expect(states("clip")).toEqual([{ status: "ask", mb: 2.2 }]);
});

test("ignores results from an earlier request", () => {
	client.request([clip], "a");
	client.request([t5], "b");
	const [w] = workers;
	w.reply(w.sent[0], { type: "result", pieces, ids: [1] });
	expect(updates).toEqual([]);
});

test("times out 10 s after 'working', and restarts the worker", () => {
	client.request([clip], "a");
	workers[0].reply(workers[0].sent[0], { type: "working" });
	vi.advanceTimersByTime(9_999);
	expect(updates).toEqual([]);
	vi.advanceTimersByTime(1);
	expect(states("clip")).toEqual([
		{ status: "error", message: "This tokenizer took too long, so it was stopped." },
	]);
	expect(workers[0].terminated).toBe(1);
	client.request([clip], "b");
	expect(workers).toHaveLength(2);
	expect(workers[1].sent.at(-1)).toMatchObject({ prompt: "b" });
});

test("a slow device gets 60 s to load a file", () => {
	client.request([clip], "a");
	const [w] = workers;
	w.reply(w.sent[0], { type: "working", loading: true });
	vi.advanceTimersByTime(59_999);
	expect(w.terminated).toBe(0);
	vi.advanceTimersByTime(1);
	expect(w.terminated).toBe(1);
	expect(states("clip").at(-1).status).toBe("error");
});

test("after loading, splitting a prompt still gets 10 s", () => {
	client.request([clip], "a");
	const [w] = workers;
	w.reply(w.sent[0], { type: "working", loading: true });
	w.reply(w.sent[0], { type: "working" });
	vi.advanceTimersByTime(10_000);
	expect(w.terminated).toBe(1);
});

test("download time doesn't count", () => {
	client.request([clip], "a");
	const [w] = workers;
	for (let s = 0; s < 60; s++) {
		w.reply(w.sent[0], { type: "progress", bytes: s });
		vi.advanceTimersByTime(1_000);
	}
	expect(w.terminated).toBe(0);
	expect(states("clip").every((s) => s.status === "loading")).toBe(true);
});

test("the timer stops once the result is in", () => {
	client.request([clip], "a");
	const [w] = workers;
	w.reply(w.sent[0], { type: "working" });
	w.reply(w.sent[0], { type: "result", pieces, ids: [1] });
	vi.advanceTimersByTime(20_000);
	expect(w.terminated).toBe(0);
});

test("a worker crash reports an error and restarts", () => {
	client.request([clip], "a");
	workers[0].reply(workers[0].sent[0], { type: "working" });
	workers[0].onerror({ preventDefault() {} });
	expect(states("clip")).toEqual([
		{ status: "error", message: "This tokenizer couldn’t be loaded." },
	]);
	client.request([clip], "b");
	expect(workers).toHaveLength(2);
});

test("a worker that never starts reports an error without restarting forever", () => {
	client.request([clip, t5], "a");
	workers[0].onerror({ preventDefault() {} });
	expect(states("clip").at(-1).status).toBe("error");
	expect(states("t5").at(-1).status).toBe("error");
});

test("one failure leaves the other tokenizer alone", () => {
	client.request([t5, clip], "a");
	const [w] = workers;
	w.reply(w.sent[0], { type: "error", message: "bad file" });
	w.reply(w.sent[1], { type: "result", pieces, ids: [1] });
	expect(states("t5")).toEqual([{ status: "error", message: "bad file" }]);
	expect(states("clip").at(-1).status).toBe("ready");
});

test("after a restart, only unfinished tokenizers are sent again", () => {
	const aura = { key: "aura", repo: "o/aura" };
	client.request([clip, t5, aura], "a");
	const [w] = workers;
	w.reply(w.sent[0], { type: "result", pieces, ids: [1] });
	w.reply(w.sent[1], { type: "working" });
	vi.advanceTimersByTime(10_000);
	expect(workers[1].sent.map((m) => m.tokenizer.key)).toEqual(["aura"]);
});

test("typing while the worker is stuck doesn't put off the timeout", () => {
	client.request([clip], "a");
	workers[0].reply(workers[0].sent[0], { type: "working" });
	vi.advanceTimersByTime(9_000);
	client.request([t5], "ab");
	vi.advanceTimersByTime(1_000);
	expect(workers[0].terminated).toBe(1);
	expect(workers[1].sent.map((m) => m.tokenizer.key)).toEqual(["t5"]);
	expect(states("t5")).toEqual([]);
});

test("nothing arrives after dispose", () => {
	client.request([clip], "a");
	workers[0].reply(workers[0].sent[0], { type: "working" });
	client.dispose();
	vi.advanceTimersByTime(20_000);
	expect(workers[0].terminated).toBe(1);
	expect(updates).toEqual([]);
});

test("says when an error comes from the prompt rather than the tokenizer", () => {
	client.request([clip], "a");
	const [w] = workers;
	w.reply(w.sent[0], { type: "error", message: "can't read", promptError: true });
	expect(states("clip")).toEqual([{ status: "error", message: "can't read", promptError: true }]);
});
