import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// Every download gets this small tokenizer, so tests don't need the network.
// It knows "a", "dog" and "cat"; anything else becomes [UNK].
const tiny = readFileSync("tests/fixtures/tiny.json");
const HUB = "https://huggingface.co/**";

const serveTiny = (page) =>
	page.route(HUB, (route) => route.fulfill({ body: tiny, contentType: "application/json" }));
const prompt = (page) => page.getByLabel("Prompt");
const model = (page, name) => page.getByRole("button", { name, exact: true });
const results = (page) => page.getByTestId("results");
const addRepo = async (page, name) => {
	await page.getByLabel("Hugging Face repo").fill(name);
	await page.getByRole("button", { name: "Add", exact: true }).click();
};

test.beforeEach(async ({ page }) => {
	await serveTiny(page);
});

test("has title", async ({ page }) => {
	await page.goto("/");
	await expect(page).toHaveTitle(/diffusion tokenizer/i);
});

for (const saved of [null, "SD1"])
	test(`starts on the first model when the saved one is ${saved}`, async ({ page }) => {
		if (saved) await page.addInitScript((m) => localStorage.setItem("selected-model", m), saved);
		await page.goto("/");
		await expect(model(page, "Stable Diffusion 1.x / 2.x")).toHaveAttribute("aria-pressed", "true");
		await prompt(page).fill("a dog");
		await expect(results(page)).toContainText("2 of 75 tokens");
		await expect(results(page).locator(".token")).toHaveText(["a", "dog"]);
	});

test("remembers the selected model", async ({ page }) => {
	await page.goto("/");
	await model(page, "Wan 2").click();
	await page.reload();
	await expect(model(page, "Wan 2")).toHaveAttribute("aria-pressed", "true");
});

test("a blank prompt has no tokens and no error", async ({ page }) => {
	await page.goto("/");
	await expect(results(page)).toContainText("0 of 75 tokens");
	await prompt(page).fill("a dog");
	await expect(results(page)).toContainText("2 of 75 tokens");
	await prompt(page).fill("   ");
	await expect(results(page)).toContainText("0 of 75 tokens");
	await expect(results(page).locator(".token")).toHaveCount(0);
	await expect(page.getByRole("alert")).toHaveCount(0);
});

test("says how many tokens the model's own instructions use", async ({ page }) => {
	await page.goto("/");
	await model(page, "Z-Image").click();
	await prompt(page).fill("a dog");
	await expect(results(page)).toContainText("2 of 509 tokens");
	await expect(results(page)).toContainText(
		"Z-Image takes 512 tokens. Its own instructions use 3 of them, which leaves 509 for the prompt.",
	);
});

test("Stable Diffusion XL continues in a new chunk", async ({ page }) => {
	await page.goto("/");
	await model(page, "Stable Diffusion XL").click();
	await prompt(page).fill("dog ".repeat(76));
	await expect(results(page)).toContainText("76 tokens in 2 chunks of 75");
	await expect(results(page)).toContainText("75 tokens, new chunk");
	await expect(results(page).getByRole("heading")).toHaveText(["CLIP ViT-L and OpenCLIP ViT-bigG"]);
});

test("FLUX.1 is cut off", async ({ page }) => {
	await page.goto("/");
	await model(page, "FLUX.1").click();
	await prompt(page).fill("dog ".repeat(76));
	await expect(results(page)).toContainText("76 of 75 tokens");
	await expect(results(page)).toContainText("75 tokens, cut off here");
	await expect(results(page)).toContainText("76 of 511 tokens");
	await expect(results(page).locator("s")).toHaveCount(1);
});

test("markup in the prompt is shown as typed", async ({ page }) => {
	await page.goto("/");
	await prompt(page).fill("<b>dog</b>");
	await expect(results(page).locator(".token").first()).toBeVisible();
	expect((await results(page).locator(".token").allTextContents()).join("")).toBe("<b>dog</b>");
	await expect(results(page).locator("b")).toHaveCount(0);
});

test("switching models while one downloads shows only the selected one", async ({ page }) => {
	let release;
	const held = new Promise((resolve) => {
		release = resolve;
	});
	await page.route("https://huggingface.co/google/umt5-xxl/**", async (route) => {
		await held;
		await route.fulfill({ body: tiny });
	});
	await page.goto("/");
	await prompt(page).fill("a dog");
	await model(page, "Wan 2").click();
	await expect(results(page).getByRole("heading")).toHaveText(["UMT5-XXL"]);
	await model(page, "PixArt Alpha").click();
	await expect(results(page)).toContainText("2 of 119 tokens");
	release();
	await page.waitForTimeout(300);
	await expect(results(page).getByRole("heading")).toHaveText(["T5 v1.1 XXL"]);
	await expect(results(page)).toContainText("2 of 119 tokens");
});

test("an added repo is selected and has no limit", async ({ page }) => {
	await page.goto("/");
	await prompt(page).fill("a dog");
	await addRepo(page, "a/b");
	await expect(model(page, "a/b")).toHaveAttribute("aria-pressed", "true");
	await expect(results(page)).toContainText("2 tokens");
	await expect(results(page)).not.toContainText(" of ");
});

test("added repos are listed on the next visit but not loaded", async ({ page }) => {
	await page.goto("/");
	for (const name of ["a/one", "a/two", "a/three", "a/four"]) await addRepo(page, name);
	const requested = [];
	page.on("request", (r) => requested.push(r.url()));
	await page.reload();
	await expect(model(page, "Stable Diffusion 1.x / 2.x")).toHaveAttribute("aria-pressed", "true");
	await expect(model(page, "a/four")).toBeVisible();
	await expect(model(page, "a/two")).toBeVisible();
	await expect(model(page, "a/one")).toHaveCount(0);
	await prompt(page).fill("a dog");
	await expect(results(page)).toContainText("2 of 75 tokens");
	expect(requested.filter((u) => u.includes("huggingface.co/a/"))).toEqual([]);
});

test("rejects a name that isn't a repo", async ({ page }) => {
	await page.goto("/");
	await addRepo(page, "../x");
	await expect(page.getByText("Use owner/name, like Qwen/Qwen3-8B.")).toBeVisible();
	await expect(model(page, "Stable Diffusion 1.x / 2.x")).toHaveAttribute("aria-pressed", "true");
});

test("a file that isn't a tokenizer gives an error, and others still work", async ({ page }) => {
	await page.route("https://huggingface.co/a/bad/**", (route) => route.fulfill({ body: "nope" }));
	await page.goto("/");
	await prompt(page).fill("a dog");
	await addRepo(page, "a/bad");
	await expect(page.getByRole("alert")).toContainText("This tokenizer couldn’t be loaded.");
	await model(page, "Stable Diffusion XL").click();
	await expect(results(page)).toContainText("2 of 75 tokens");
});

test("can try again after a failed download", async ({ page }) => {
	await page.route(HUB, (route) => route.abort());
	await page.goto("/");
	await prompt(page).fill("a dog");
	await expect(results(page)).toContainText("Couldn’t reach Hugging Face. Trying again.");
	await expect(page.getByRole("alert")).toContainText("Couldn’t reach Hugging Face.");
	await serveTiny(page);
	await page.getByRole("button", { name: "Try again" }).click();
	await expect(results(page)).toContainText("2 of 75 tokens");
});

test("downloads are kept for the next visit", async ({ page }) => {
	await page.goto("/");
	await prompt(page).fill("a dog");
	await expect(results(page)).toContainText("2 of 75 tokens");
	await page.route(HUB, (route) => route.abort());
	await page.reload();
	await prompt(page).fill("a dog");
	await expect(results(page)).toContainText("2 of 75 tokens");
});

test("only the latest three added repos stay in storage", async ({ page }) => {
	await page.goto("/");
	await prompt(page).fill("a dog");
	await expect(results(page)).toContainText("2 of 75 tokens");
	const stored = () =>
		page.evaluate(
			() =>
				new Promise((resolve) => {
					const open = indexedDB.open("TokenizerCache");
					open.onsuccess = () => {
						const all = open.result.transaction("tokenizers").objectStore("tokenizers").getAllKeys();
						all.onsuccess = () => {
							open.result.close();
							resolve(all.result.map((u) => u.split("/").slice(3, 5).join("/")).sort());
						};
					};
				}),
		);
	await expect.poll(stored).toEqual(["openai/clip-vit-large-patch14"]);
	for (const name of ["a/one", "a/two", "a/three", "a/four"]) {
		await addRepo(page, name);
		await expect(results(page)).toContainText("2 tokens");
		await expect.poll(async () => (await stored()).includes(name)).toBe(true);
	}
	expect(await stored()).toEqual(["a/four", "a/three", "a/two", "openai/clip-vit-large-patch14"]);
});

test("works when the browser blocks storage", async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(window, "localStorage", {
			get() {
				throw new DOMException("denied", "SecurityError");
			},
		});
	});
	await page.goto("/");
	await prompt(page).fill("a dog");
	await model(page, "Stable Diffusion XL").click();
	await expect(results(page)).toContainText("2 of 75 tokens");
});

test("Clear and Show example", async ({ page }) => {
	await page.goto("/");
	await page.getByRole("button", { name: "Show example" }).click();
	await expect(prompt(page)).not.toHaveValue("");
	await expect(results(page).locator(".token").first()).toBeVisible();
	await page.getByRole("button", { name: "Clear" }).click();
	await expect(prompt(page)).toHaveValue("");
	await expect(results(page)).toContainText("0 of 75 tokens");
});

test("finds a model by name", async ({ page }) => {
	await page.goto("/");
	await page.getByLabel("Find a model").fill("flux");
	await expect(model(page, "FLUX.2 Klein")).toBeVisible();
	await expect(model(page, "Stable Diffusion XL")).toHaveCount(0);
	await page.getByLabel("Find a model").fill("zzz");
	await expect(page.getByText("No model with that name.")).toBeVisible();
});

test("fits a phone", async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto("/");
	await prompt(page).fill(`${"dog".repeat(80)} a dog`);
	await expect(results(page).locator(".token").first()).toBeVisible();
	await expect(page.getByRole("table")).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("the notes list every model with its text encoders and limit", async ({ page }) => {
	await page.goto("/");
	const table = page.getByRole("table");
	await expect(table.getByRole("row")).toHaveCount(1 + 34); // a heading, then one row per limit
	const flux = table.locator("tbody", { has: page.getByRole("link", { name: "FLUX.1" }) });
	const cells = (n) => flux.getByRole("row").nth(n).locator("td");
	await expect(cells(0)).toHaveText([/^CLIP/, "2.2", "75"]);
	await expect(cells(1)).toHaveText([/^T5/, "1.4", "511"]);
	await expect(table.getByRole("row", { name: "Stable Diffusion XL" })).toContainText("per chunk");
	await expect(table.getByRole("row", { name: "FLUX.2 Klein" })).toContainText("Qwen3-4B (4B)Qwen3-8B (9B)");
	await expect(table.getByRole("row", { name: "FLUX.3 Klein" })).toContainText("Qwen3-VL-4B");
	await expect(table.getByRole("row", { name: "FLUX.3 Klein" })).toContainText("4093");
	await expect(table.getByRole("row", { name: "Qwen-Image 2.1" })).toContainText("no set limit");
});

test("a model with no set limit shows only the count", async ({ page }) => {
	await page.goto("/");
	await model(page, "Qwen-Image 2.1").click();
	await prompt(page).fill("a dog");
	await expect(results(page)).toContainText("2 tokens");
	await expect(results(page)).not.toContainText(" of ");
});

test("model and text encoder names in the notes open Hugging Face in a new tab", async ({ page }) => {
	await page.goto("/");
	const links = page.getByRole("table").getByRole("link");
	await expect(links).toHaveCount(28 + 39); // models, then their text encoders
	const flux = page.getByRole("table").getByRole("link", { name: "FLUX.1" });
	await expect(flux).toHaveAttribute("href", "https://huggingface.co/black-forest-labs/FLUX.1-dev");
	await expect(
		page.getByRole("row", { name: "Stable Diffusion XL" }).getByRole("link", { name: "CLIP ViT-L" }),
	).toHaveAttribute("href", "https://huggingface.co/openai/clip-vit-large-patch14");
	for (const link of await links.all()) {
		await expect(link).toHaveAttribute("target", "_blank");
		await expect(link).toHaveAttribute("rel", "noopener");
	}
});

test("short names still find Stable Diffusion", async ({ page }) => {
	await page.goto("/");
	const search = page.getByLabel("Find a model");
	for (const [typed, name] of [
		["sdxl", "Stable Diffusion XL"],
		["SD 3.5", "Stable Diffusion 3.5"],
		["stable diffusion xl", "Stable Diffusion XL"],
	]) {
		await search.fill(typed);
		await expect(page.locator(".model-list button")).toHaveText([name]);
	}
});

test("downloads an image of the tokens", async ({ page }) => {
	await page.goto("/");
	const button = page.getByRole("button", { name: "Download image" });
	await expect(button).toBeHidden();
	await model(page, "FLUX.1").click();
	await prompt(page).fill("a dog");
	await expect(button).toBeEnabled();
	await expect(button).toHaveCount(1); // one image covers every text encoder
	await expect(results(page).locator("header").first()).toContainText("tokens");
	await expect(results(page).locator("header").first().getByRole("button")).toHaveAttribute(
		"title",
		"Download image",
	);
	const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
	expect(download.suggestedFilename()).toBe("tokens-flux-1-a-dog.png");
	const png = readFileSync(await download.path());
	expect(png.subarray(1, 4).toString()).toBe("PNG");
	expect(png.readUInt32BE(16)).toBe(2400);
});

test("the image can't be downloaded while a tokenizer is still loading", async ({ page }) => {
	let release;
	const held = new Promise((resolve) => {
		release = resolve;
	});
	await page.route("https://huggingface.co/google-t5/**", async (route) => {
		await held;
		await route.fulfill({ body: tiny });
	});
	await page.goto("/");
	await model(page, "FLUX.1").click();
	await prompt(page).fill("a dog");
	await expect(results(page)).toContainText("2 of 75 tokens");
	const button = page.getByRole("button", { name: "Download image" });
	await expect(button).toBeDisabled();
	release();
	await expect(button).toBeEnabled();
});

test("a tokenizer that failed isn't downloaded again until asked", async ({ page }) => {
	let downloads = 0;
	await page.route("https://huggingface.co/a/bad/**", (route) => {
		downloads++;
		return route.fulfill({ body: "nope" });
	});
	await page.goto("/");
	await prompt(page).fill("a dog");
	await addRepo(page, "a/bad");
	await expect(page.getByRole("alert")).toContainText("This tokenizer couldn’t be loaded.");
	for (const text of ["a", "", "a cat"]) {
		await prompt(page).fill(text);
		await page.waitForTimeout(250);
	}
	await expect(page.getByRole("alert")).toContainText("This tokenizer couldn’t be loaded.");
	expect(downloads).toBe(1);
	await page.getByRole("button", { name: "Try again" }).click();
	await expect.poll(() => downloads).toBe(2);
	await model(page, "Stable Diffusion XL").click();
	await model(page, "a/bad").click();
	await expect.poll(() => downloads).toBe(3);
});

test("fixing a prompt the tokenizer couldn't read clears the error", async ({ page }) => {
	const noUnknown = JSON.parse(tiny);
	delete noUnknown.model.vocab["[UNK]"];
	await page.route("https://huggingface.co/a/strict/**", (route) =>
		route.fulfill({ body: JSON.stringify(noUnknown) }),
	);
	await page.goto("/");
	await prompt(page).fill("a bird");
	await addRepo(page, "a/strict");
	await expect(page.getByRole("alert")).toContainText("This tokenizer couldn’t read this prompt.");
	await prompt(page).fill("a dog");
	await expect(results(page)).toContainText("2 tokens");
	await expect(page.getByRole("alert")).toHaveCount(0);
});

test("old tokens don't come back after Clear", async ({ page }) => {
	await page.goto("/");
	await prompt(page).fill("a dog");
	await expect(results(page).locator(".token")).toHaveText(["a", "dog"]);
	const seen = await page.evaluate(async () => {
		const setPrompt = (value) => {
			const box = document.querySelector("#prompt");
			Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(box, value);
			box.dispatchEvent(new Event("input", { bubbles: true }));
		};
		const shown = new Set();
		const wait = (ms) => new Promise((r) => setTimeout(r, ms));
		setPrompt("");
		await wait(20);
		setPrompt("cat");
		for (let i = 0; i < 60; i++) {
			shown.add([...document.querySelectorAll(".token")].map((t) => t.textContent).join(" "));
			await wait(10);
		}
		return [...shown];
	});
	expect(seen).toContain("cat");
	expect(seen).not.toContain("a dog");
});

test.describe("when saving data", () => {
	let downloads;
	test.beforeEach(async ({ page }) => {
		downloads = [];
		await page.addInitScript(() =>
			Object.defineProperty(navigator, "connection", {
				value: { saveData: true, effectiveType: "4g" },
				configurable: true,
			}),
		);
		await page.route(HUB, (route) => {
			const { range } = route.request().headers();
			if (range === "bytes=0-0")
				return route.fulfill({
					status: 206,
					body: "{",
					headers: {
						"access-control-allow-origin": "*",
						"access-control-expose-headers": "*",
						"content-range": "bytes 0-0/7031645",
					},
				});
			downloads.push(new URL(route.request().url()).pathname.split("/")[1]);
			return route.fulfill({ body: tiny });
		});
		await page.goto("/");
		await prompt(page).fill("a dog");
	});

	test("each download waits for a yes, and shows its size", async ({ page }) => {
		await model(page, "FLUX.1").click();
		const clip = page.getByRole("button", { name: "Download CLIP ViT-L, 2.2 MB" });
		const t5 = page.getByRole("button", { name: "Download T5 v1.1 XXL, 1.4 MB" });
		await expect(clip).toBeVisible();
		await expect(t5).toBeVisible();
		expect(downloads).toEqual([]);
		await clip.click();
		await expect(results(page)).toContainText("2 of 75 tokens");
		await prompt(page).fill("a dog a");
		await expect(results(page)).toContainText("3 of 75 tokens");
		await expect(t5).toBeVisible();
		expect(downloads).toEqual(["openai"]);
	});

	test("doesn't ask again for a file that is already here", async ({ page }) => {
		await results(page).getByRole("button", { name: /^Download CLIP/ }).click();
		await expect(results(page)).toContainText("2 of 75 tokens");
		await page.reload();
		await prompt(page).fill("a dog");
		await expect(results(page)).toContainText("2 of 75 tokens");
		expect(downloads).toEqual(["openai"]);
	});

	test("looks up the size of an added repo", async ({ page }) => {
		await addRepo(page, "a/b");
		await page.getByRole("button", { name: "Download a/b, 7.0 MB" }).click();
		await expect(results(page)).toContainText("2 tokens");
		expect(downloads).toEqual(["a"]);
	});
});
