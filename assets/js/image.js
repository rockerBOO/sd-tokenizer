import { canvasScale, imageFileName, layoutImage } from "./image-layout";

function draw(content) {
	const page = getComputedStyle(document.body);
	const variable = (name) => page.getPropertyValue(name).trim();
	const colors = {
		fg: variable("--fg-color"),
		muted: variable("--muted-color"),
		warn: variable("--warn-color"),
		token: "white",
		"token-a": variable("--token-a"),
		"token-b": variable("--token-b"),
	};
	const fonts = {
		title: `italic 900 34px ${page.fontFamily}`,
		heading: `600 22px ${page.fontFamily}`,
		token: `24px ${page.fontFamily}`,
		small: `16px ${page.fontFamily}`,
	};

	const canvas = document.createElement("canvas");
	const context = canvas.getContext("2d");
	const measure = (text, font) => {
		context.font = fonts[font];
		return context.measureText(text).width;
	};
	const { width, height, items } = layoutImage(content, measure);

	const scale = canvasScale(width, height);
	canvas.width = Math.floor(width * scale);
	canvas.height = Math.floor(height * scale);
	context.scale(scale, scale);
	context.fillStyle = variable("--bg-color");
	context.fillRect(0, 0, width, height);

	for (const item of items) {
		context.fillStyle = colors[item.color];
		if (item.kind === "rect") {
			context.beginPath();
			context.roundRect(
				item.x,
				item.y,
				item.width,
				item.height,
				item.height > 4 ? 4 : 0,
			);
			context.fill();
			continue;
		}
		context.font = fonts[item.font];
		context.fillText(item.text, item.x, item.y);
		if (item.strike)
			context.fillRect(
				item.x,
				item.y - 8,
				context.measureText(item.text).width,
				1.5,
			);
	}
	return canvas;
}

/** Draws the tokens and saves them as a PNG. Nothing is sent anywhere. */
export async function downloadImage(content) {
	const canvas = draw(content);
	const blob = await new Promise((resolve) =>
		canvas.toBlob(resolve, "image/png"),
	);
	if (!blob) throw new Error("The browser couldn't make the image");
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = imageFileName(content.title, content.sections[0].prompt);
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
