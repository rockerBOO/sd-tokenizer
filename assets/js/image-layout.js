import { splitByLimit } from "./align.js";
import { countLabel, isCutOff, limitLabel } from "./labels.js";

const MARGIN = 40;
const LINE = 44; // from one line of tokens to the next
const BOX = 34; // height of a token's background
const PAD = 4;
const GAP = 3;

/** Cuts text into parts that each fit, without splitting a visible character. */
function fitParts(text, width, measure) {
	if (measure(text, "token") <= width) return [text];
	// Made here because older browsers lack it, and the rest of the page works without.
	const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
	const parts = [""];
	for (const { segment } of graphemes.segment(text)) {
		const longer = parts.at(-1) + segment;
		if (parts.at(-1) && measure(longer, "token") > width) parts.push(segment);
		else parts[parts.length - 1] = longer;
	}
	return parts;
}

/**
 * Places everything in the image. Returns { width, height, items }, where items are
 *   { kind: "text", text, x, y, font, color, strike? }  (y is the baseline)
 *   { kind: "rect", x, y, width, height, color }
 * `measure(text, font)` returns a width in pixels.
 */
export function layoutImage({ title, sections }, measure, width = 1200) {
	const items = [];
	const right = width - MARGIN;
	const text = (value, x, y, font, color, more) =>
		items.push({ kind: "text", text: value, x, y, font, color, ...more });

	let y = MARGIN + 28;
	text(title, MARGIN, y, "title", "fg");

	for (const { name, encoder, prompt, pieces, count } of sections) {
		y += 56;
		const label = countLabel(count, encoder);
		const labelWidth = measure(label, "heading");
		text(name, MARGIN, y, "heading", "fg");
		// A long repo name gets the line to itself.
		if (MARGIN + measure(name, "heading") + 20 + labelWidth > right) y += 32;
		text(
			label,
			right - labelWidth,
			y,
			"heading",
			isCutOff(count, encoder) ? "warn" : "fg",
		);

		y += 48;
		let x = MARGIN;
		let position = 0;
		let index = 0;
		const newLine = () => {
			x = MARGIN;
			y += LINE;
		};

		splitByLimit(pieces, encoder).forEach((segment, i) => {
			if (i > 0) {
				y += 30;
				items.push({
					kind: "rect",
					x: MARGIN,
					y: y - 14,
					width: right - MARGIN,
					height: 1,
					color: "warn",
				});
				text(
					limitLabel(encoder.max * i, segment.over),
					MARGIN,
					y + 8,
					"small",
					"warn",
				);
				y += 50;
				x = MARGIN;
			}
			for (const piece of segment.pieces) {
				const [spaces, ...newLines] = prompt
					.slice(position, piece.start)
					.split("\n");
				position = Math.max(position, piece.end);
				for (const _ of newLines) newLine();
				if (x > MARGIN) x += measure(newLines.at(-1) ?? spaces, "token");

				const many = piece.tokens.length > 1 ? String(piece.tokens.length) : "";
				const manyWidth = many ? measure(many, "small") + 2 : 0;
				const room = right - MARGIN - 2 * PAD - manyWidth;
				const parts = fitParts(piece.text.replace(/\s/g, " "), room, measure);
				parts.forEach((part, n) => {
					const last = n === parts.length - 1;
					const partWidth = measure(part, "token");
					const boxWidth = partWidth + 2 * PAD + (last ? manyWidth : 0);
					if (x > MARGIN && x + boxWidth > right) newLine();
					if (!segment.over)
						items.push({
							kind: "rect",
							x,
							y: y - 25,
							width: boxWidth,
							height: BOX,
							color: index % 2 ? "token-b" : "token-a",
						});
					const color = segment.over ? "muted" : "token";
					text(
						part,
						x + PAD,
						y,
						"token",
						color,
						segment.over ? { strike: true } : {},
					);
					if (many && last)
						text(many, x + PAD + partWidth + 2, y + 4, "small", color);
					x += boxWidth + GAP;
				});
				index++;
			}
		});
	}

	y += 60;
	text("sd-tokenizer.rocker.boo", MARGIN, y, "small", "muted");
	return { width, height: y + MARGIN - 10, items };
}

/** Sharp where possible, smaller where a browser (iOS is strictest) would refuse. */
export function canvasScale(width, height) {
	return Math.min(2, Math.sqrt(16_000_000 / (width * height)), 16_000 / height);
}

const NAME_LENGTH = 40; // characters of the prompt

/** The first words of a prompt, with only letters and numbers, so any system accepts it. */
function promptStart(prompt) {
	const words = prompt
		.normalize("NFC")
		.toLowerCase()
		.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
		.replace(/^-|-$/g, "");
	const characters = [...words];
	if (characters.length <= NAME_LENGTH) return words;
	const start = characters.slice(0, NAME_LENGTH).join("");
	// Drop a word that was cut short, unless it is the only one.
	return characters[NAME_LENGTH] === "-"
		? start
		: start.replace(/(.)-[^-]*$/u, "$1");
}

export function imageFileName(model, prompt = "") {
	const name = model
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
	return `${["tokens", name, promptStart(prompt)].filter(Boolean).join("-")}.png`;
}
