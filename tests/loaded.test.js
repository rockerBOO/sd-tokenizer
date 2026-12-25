import { expect, test } from "vitest";
import { Loaded } from "../assets/js/loaded.js";

const entry = () => {
	const e = { freed: 0 };
	e.promise = Promise.resolve({ tokenizer: { free: () => e.freed++ } });
	return e;
};

test("keeps the three used last, and frees the rest", async () => {
	const loaded = new Loaded();
	const [a, b, c, d] = [entry(), entry(), entry(), entry()];
	loaded.add("a", 2, a);
	loaded.add("b", 2, b);
	loaded.add("c", 2, c);
	expect(loaded.use("a")).toBe(a);
	loaded.add("d", 2, d);
	await Promise.resolve();
	expect(loaded.use("b")).toBeUndefined();
	expect([a.freed, b.freed, c.freed, d.freed]).toEqual([0, 1, 0, 0]);
});

test("large files make room sooner", async () => {
	const loaded = new Loaded();
	const [a, b, c] = [entry(), entry(), entry()];
	loaded.add("a", 17, a);
	loaded.add("b", 17, b);
	loaded.add("c", 32, c);
	await Promise.resolve();
	expect([a.freed, b.freed, c.freed]).toEqual([1, 1, 0]);
});

test("a file over the limit still loads", () => {
	const loaded = new Loaded();
	const big = entry();
	loaded.add("big", 50, big);
	expect(loaded.use("big")).toBe(big);
});

test("a failed load can be removed, or make room, without an error", async () => {
	const loaded = new Loaded();
	const bad = () => ({ promise: Promise.reject(new Error("bad file")) });
	const [removed, replaced] = [bad(), bad()];
	removed.promise.catch(() => {});
	loaded.add("removed", 2, removed);
	loaded.remove("removed", removed);
	expect(loaded.use("removed")).toBeUndefined();
	loaded.add("replaced", 30, replaced);
	loaded.add("next", 30, entry());
	await new Promise((done) => setTimeout(done));
	expect(loaded.use("replaced")).toBeUndefined();
});
