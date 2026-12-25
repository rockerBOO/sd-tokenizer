# Model-first tokenizer page

Status: approved 2026-12-24. Reference: `prototypes/a.html` (throwaway).

## Why

Someone writing a prompt wants to know how their model splits it and whether it fits.
The current page hides the limit, repeats identical CLIP results, garbles non-ASCII
text and does nothing for first-time visitors. It also covers few current models.

## Goals

- Pick a model, type a prompt, see the tokens and the count against that model's limit.
- Adding a model that uses a known tokenizer is one list entry.
- Any public Hugging Face repo with a `tokenizer.json` can be used.
- Follows LLM_UI_SMELLS.md: no stat boxes, glow, eyebrows or copy about how it's built.

Not goals: comparing tokenizers side by side, Hugging Face login, counting chat template
tokens, models without a `tokenizer.json` (Kolors).

## Approaches

- **A. By model (chosen by the user).** Answers "does my prompt fit?" directly.
- B. All tokenizers in rows. Good reference, too much to read for one prompt.
- C. Word-by-word table. Good for comparison, which is not the main task.

## Page

- Left: model search, then Image and Video lists. On phones the list sits above the prompt
  in a short scrolling area.
- Below the list: a "Hugging Face repo" field. An added repo is selected and shows a count
  with no limit. (Proposed; the prototype has this on page B.)
- Right: prompt with Clear and Show example, then one section per *distinct* tokenizer:
  name, "34 of 75 tokens", the prompt split into tokens, and token ids behind a toggle.
- Tokens show the original prompt text, including case, accents and emoji. A character that
  takes several tokens shows how many. Hover shows the raw token and id.
- Past the limit: SD 1.x/2.x and SDXL mark each new 75-token chunk; other models mark
  "cut off here" and strike through the rest.
- Large tokenizers show download progress. Failures say what went wrong.

## Colour

Tokens alternate `#063a35` and `#17806f` with white text and a gap between them. They differ
by brightness, so they work without hue (OKLab difference x100: 22-24 for normal, protan,
deutan, tritan and greyscale; text contrast at least 4.8:1). Limits also use words and
strikethrough, never colour alone.

## Data

- 24 models over 9 tokenizers, as listed in `prototypes/engine.js`. All Qwen 2.5/3 models
  share `Qwen/Qwen2.5-VL-7B-Instruct` (7 MB; vocab and merges match Qwen3-8B, Qwen3-VL-8B
  and Qwen3-VL-4B).
- Krea 2, Ideogram 4/4.6 and FLUX.2 dev are gated, so they use public equivalents. FLUX.2
  dev's is the same file; Krea 2 and Ideogram 4 give the same tokens except for literal
  `<think>` and `<tool_response>` tags. Ideogram 4.6 needs approval and is unchecked.
- Limits are mostly diffusers defaults. Each entry records its source.

## Untrusted repos

`tokenizer.json` is data, parsed in WASM in the visitor's own browser; no repo code runs and
no server of ours is involved. The realistic risks are a frozen tab, filled storage and
markup in token text.

- Accept only `owner/name` in Hugging Face's format, reject `.` and `..` segments, and
  always build the `https://huggingface.co/` URL ourselves.
- Stop downloads at 50 MB, counted while streaming (largest file seen so far: 34 MB).
- Run in the worker. If loading or tokenizing takes over 10 seconds, or WASM crashes,
  terminate the worker, start a new one and show an error.
- Render token text as text, never HTML.
- Keep only the few most recent added repos in storage.
- Load a repo only when the visitor adds it, never from a link.
- Pin the built-in tokenizers to a commit so a later repo change can't alter them.

No popularity check: download counts can be inflated and don't show that a file is safe,
and the check would block new or small repos.

## Fixes included

- Unknown or old saved model names fall back to the first model.
- Check the HTTP status before caching, so error pages are never stored.
- Return errors from the WASM layer instead of panicking.
- Ignore results that arrive after the prompt or model has changed.
- Correct the notes: models table, download sizes, and that tokenizers are downloaded from
  Hugging Face while prompt text stays in the browser.

## Left to the builder

Keep React, the web worker and the existing cache. Move text alignment into its own module
with tests (accents, emoji, newlines, T5 spaces, limits). Remove the unused duplicate
components after checking nothing imports them. Delete `prototypes/` when the page ships.

## Follow-up: download an image

Requested while building. "Download image" beside Show example saves a PNG to share: model
name, then each tokenizer's name, count and tokens, with the limit marked as on the page and
the site address in small text. It is drawn in the browser, so the prompt still isn't sent
anywhere. The button is off until every tokenizer has finished with the current prompt;
tokenizers that failed are left out. Very long prompts get a lower-resolution image so they
stay within browser canvas limits.
