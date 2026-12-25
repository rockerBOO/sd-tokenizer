# Adding a model or tokenizer

Everything is listed in `assets/js/catalog.js`. The model picker and the table in the notes
are built from it.

- `TOKENIZERS`: the files the page downloads.
- `TEXT_ENCODERS`: the text encoders people see, such as Qwen3-4B, and the tokenizer each uses.
- `MODELS`: each model, the text encoders it uses and how many prompt tokens fit.
- `MODEL_REPOS`: the Hugging Face page each model name links to.

Many new models reuse a text encoder that is already listed. Skip any step for
something that is already there.

## 1. Find the model's tokenizer

Look in the model's Hugging Face repo for `tokenizer/tokenizer.json`. Models with several text
encoders also have `tokenizer_2/`, `tokenizer_3/` and so on.

If the repo needs a login, accept its terms on the website, then download with your own login:

```bash
hf download OWNER/MODEL --include 'tokenizer*/*' --local-dir /tmp/new-model
```

If there is no `tokenizer.json`, look for the same tokenizer in another repo that has one. The
page can't read `vocab.json`, `merges.txt` or `spiece.model`.

### Is it one we already have?

Compare the file with the closest one in `TOKENIZERS`. The same `sha256sum` means the same
file. If the sums differ, the files can still give the same tokens, so encode some text with
both. Run this from the project root, after building the WASM
(`wasm-pack build --target web`):

```bash
node --input-type=module - /tmp/a.json /tmp/b.json <<'JS'
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const { initSync, SDTokenizer } = await import(pathToFileURL("pkg/sd_tokenizer.js"));
initSync({ module: readFileSync("pkg/sd_tokenizer_bg.wasm") });
const [a, b] = process.argv.slice(2).map((f) => new SDTokenizer(readFileSync(f)));
const texts = [
	"a photo of a cat, (masterpiece:1.2)", "  two  spaces\n\n\ttab", "I'LL don't 12345 3.14",
	"猫と犬 고양이 кошка قطة", "👩‍👩‍👧 café", "<think>", "<|im_start|>user",
	...readFileSync("index.html", "utf8").split("\n"),
];
const ids = (t, text) => t.encode(text, false).input_ids.join();
const different = texts.filter((text) => ids(a, text) !== ids(b, text));
console.log(`${different.length} of ${texts.length} differ`, different.slice(0, 10));
JS
```

If nothing differs, or only special tags such as `<think>` do, reuse the existing tokenizer.
Visitors then don't download a second copy.

## 2. Add the tokenizer, if it is new

```js
qwen: {
	repo: "Qwen/Qwen2.5-VL-7B-Instruct",
	revision: "cc594898137f460bfe9f0759e9844b3ce807cfb5",
	path: "tokenizer.json",
	mb: 7.0,
},
```

- `repo` must download without a login. For a login-only model, use a public repo and compare
  it with the original as above. Never put a Hugging Face token in the site: every visitor
  could read it.
- `revision` is the full 40-character commit, so later changes to the repo can't change our
  counts.
- `path` is the file's path inside the repo.
- `mb` is the file size in millions of bytes. It is used for download progress and the table.
  Files over 50 MB are refused.

Get the commit, then check the public download and its size:

```bash
curl -s https://huggingface.co/api/models/OWNER/REPO | jq -r .sha
curl -sL -o /tmp/b.json -w '%{http_code} %{size_download}\n' \
  https://huggingface.co/OWNER/REPO/resolve/COMMIT/tokenizer.json
```

## 3. Add the text encoder, if it is new

Look in the model's `text_encoder/config.json`, or its README, for the exact encoder and size.
Add it to `TEXT_ENCODERS`, with the encoder's own Hugging Face repo to link to:

```js
"qwen3-4b": { name: "Qwen3-4B", repo: "Qwen/Qwen3-4B", tokenizer: "qwen" },
```

## 4. Find the prompt limit

Use the default `max_sequence_length` (or `tokenizer_max_length`) in the model's
[diffusers pipeline](https://github.com/huggingface/diffusers/tree/main/src/diffusers/pipelines),
or in the model's own code if it isn't in diffusers. Check whether the pipeline adds start or
end tokens, or wraps the prompt in a template, because that decides which helper to use.

| Helper | Use it when |
| --- | --- |
| `clipChunk(encoders)` | CLIP, and longer prompts continue in another chunk |
| `clipCut(encoders)` | CLIP, and longer prompts are cut off |
| `t5(length, pipeline)` | T5. Pass the full length; it subtracts the end token |
| `plain(encoders, max, pipeline)` | The limit covers only the prompt. Subtract any start or end tokens yourself |
| `chat(encoders, total, instructions, pipeline)` | The model's own instructions count against the limit too. `instructions` is how many tokens they take |

To count the instructions, put the text that comes before the prompt through the tokenizer,
including any start token. Leave out what comes after the prompt: a model that cuts from the end
drops that first. If the model refuses long prompts instead of cutting them, count both.

If the model never cuts a prompt off, use `null` for `max`, as Qwen-Image 2.1 does.

`pipeline` is the file the limit came from, so it can be checked again later.

## 5. Add the model

Add one line anywhere in `MODELS`, using `image` or `video`. The page sorts them by name:

```js
image("Krea 2", plain("qwen3-vl-4b", 507, "krea2/pipeline_krea2.py")),
```

Then add its page to `MODEL_REPOS`, under exactly the same name:

```js
"Krea 2": "krea/Krea-2-Turbo",
```

Text encoders that share a tokenizer go in one entry, because they get the same tokens:

- Used together, as in Stable Diffusion XL: `clipChunk(["clip-l", "clip-g"])`
- A different one for each version, as in FLUX.2 Klein:
  `chat({ "4B": "qwen3-4b", "9B": "qwen3-8b" }, 512, "flux2/pipeline_flux2_klein.py")`

## 6. Update the tests and check it

Some tests count the entries on purpose, so nothing disappears unnoticed:

- `tests/catalog.test.js`: the number of models and tokenizers.
- `e2e-tests/index/index.spec.js`: the number of table rows and links. There is one row per
  tokenizer a model uses, and one link per model and text encoder.

```bash
yarn test
yarn playwright test --project=chromium
yarn dev
```

The browser tests use a tiny stand-in tokenizer, so also open the page, choose the new model and
try a real prompt. Check that the tokens join back into what you typed, including accents, emoji
and a language such as Japanese.

Merging to `main` deploys the site.
