import { expect, test } from "vitest";
import { canvasScale, imageFileName, layoutImage } from "../assets/js/image-layout.js";

const measure = (text) => [...text].length * 10; // every character is 10 wide
const token = (start, text, count = 1) => ({
	start,
	end: start + text.length,
	text,
	blank: false,
	tokens: Array.from({ length: count }, (_, i) => ({ id: i, raw: text })),
});
const words = (prompt) => [...prompt.matchAll(/\S+/g)].map((m) => token(m.index, m[0]));
const section = (prompt, encoder = { max: null }, pieces = words(prompt)) => ({
	name: "CLIP",
	encoder,
	prompt,
	pieces,
	count: pieces.reduce((n, p) => n + p.tokens.length, 0),
});
const lay = (s, width = 400) => layoutImage({ title: "SDXL", sections: [s] }, measure, width);
const tokens = (layout) => layout.items.filter((i) => i.font === "token");
const text = (layout) => layout.items.filter((i) => i.kind === "text").map((i) => i.text);

test("shows the model, tokenizer, count and every token", () => {
	const all = text(lay(section("a dog", { max: 75 })));
	for (const t of ["SDXL", "CLIP", "2 of 75 tokens", "a", "dog"]) expect(all).toContain(t);
});
test("keeps everything inside the image", () => {
	const layout = lay(section(`${"dog ".repeat(60)}${"x".repeat(200)}`));
	for (const i of layout.items) {
		expect(i.x).toBeGreaterThanOrEqual(0);
		expect(i.x + (i.width ?? measure(i.text))).toBeLessThanOrEqual(400);
		expect(i.y).toBeLessThan(layout.height);
	}
	expect(new Set(tokens(layout).map((t) => t.y)).size).toBeGreaterThan(5);
});
test("a token wider than the image continues on the next line, whole characters only", () => {
	const parts = tokens(lay(section("🦊".repeat(100))));
	expect(parts.length).toBeGreaterThan(1);
	expect(parts.map((p) => p.text).join("")).toBe("🦊".repeat(100));
	for (const p of parts) expect(p.text).toMatch(/^(🦊)+$/u);
});
test("a newline in the prompt starts a new line", () => {
	const [a, b] = tokens(lay(section("a\nb")));
	expect(b.y).toBeGreaterThan(a.y);
	expect(b.x).toBe(a.x);
});
test("neighbouring tokens get different backgrounds", () => {
	const rects = lay(section("a b c")).items.filter((i) => i.kind === "rect");
	expect(rects.map((r) => r.color)).toEqual(["token-a", "token-b", "token-a"]);
});
test("shows how many tokens share a character", () =>
	expect(text(lay(section("🦊", { max: null }, [token(0, "🦊", 2)])))).toContain("2"));
test("marks where the prompt is cut off", () => {
	const layout = lay(section("a b c", { max: 2 }));
	expect(text(layout)).toContain("2 tokens, cut off here");
	expect(tokens(layout).map((t) => Boolean(t.strike))).toEqual([false, false, true]);
	expect(layout.items.filter((i) => i.color.startsWith("token-"))).toHaveLength(2);
});
test("marks new chunks without striking them out", () => {
	const layout = lay(section("a b c", { max: 2, chunk: true }));
	expect(text(layout)).toContain("2 tokens, new chunk");
	expect(tokens(layout).some((t) => t.strike)).toBe(false);
});
test("scale stays within canvas limits", () => {
	expect(canvasScale(1200, 600)).toBe(2);
	const height = 20_000;
	const scale = canvasScale(1200, height);
	expect(1200 * scale * height * scale).toBeLessThanOrEqual(16_777_216);
	expect(height * scale).toBeLessThanOrEqual(16_384);
});
test.each([
	["SD 1.x / 2.x", "tokens-sd-1-x-2-x.png"],
	["Qwen/Qwen3-8B", "tokens-qwen-qwen3-8b.png"],
])("file name for %s", (name, file) => expect(imageFileName(name)).toBe(file));

test.each([
	["A glorious dog, outside a café", "tokens-sana-a-glorious-dog-outside-a-café.png"],
	["../../etc/passwd", "tokens-sana-etc-passwd.png"],
	['a<b>:"c"|d?*\\e\n\u0000\u202egnp.exe', "tokens-sana-a-b-c-d-e-gnp-exe.png"],
	["猫と犬の水彩画", "tokens-sana-猫と犬の水彩画.png"],
	["🦊 !!", "tokens-sana.png"],
	["", "tokens-sana.png"],
])("the file name starts with the prompt, safely: %j", (prompt, name) =>
	expect(imageFileName("Sana", prompt)).toBe(name));
test("only the start of a long prompt is used, ending on a whole word", () => {
	expect(imageFileName("Sana", "a watercolour painting of a lighthouse at sunset, seagulls")).toBe(
		"tokens-sana-a-watercolour-painting-of-a-lighthouse.png",
	);
	const bytes = (text) => new TextEncoder().encode(text).length;
	expect(bytes(imageFileName("Sana", "\u{20000}".repeat(500)))).toBeLessThan(200);
	expect(imageFileName("Sana", "\u{20000}".repeat(500)).isWellFormed()).toBe(true);
});
