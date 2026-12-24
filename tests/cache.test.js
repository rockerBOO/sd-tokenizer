import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { addedToEvict, TokenizerCache } from "../assets/js/cache.js";

beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

test("evicts only the oldest added repos", () =>
	expect(
		addedToEvict([
			{ url: "built", added: false, timestamp: 0 },
			...[1, 2, 3, 4].map((t) => ({ url: `r${t}`, added: true, timestamp: t })),
		]),
	).toEqual(["r1"]));

// Node has no IndexedDB, like some private windows. Real storage is covered in e2e.
test("works without IndexedDB", async () => {
	const c = new TokenizerCache();
	expect(await c.get("u")).toBeNull();
	await expect(c.put("u", new Uint8Array(1), { added: false })).resolves.toBeUndefined();
});

// Another tab still using the old database version stops the upgrade.
test("doesn't wait for a blocked upgrade", async () => {
	vi.stubGlobal("indexedDB", {
		open: () => {
			const request = {};
			queueMicrotask(() => request.onblocked?.());
			return request;
		},
	});
	expect(await new TokenizerCache().get("u")).toBeNull();
}, 500);
