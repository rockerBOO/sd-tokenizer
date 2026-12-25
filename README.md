# SD-Tokenizer

See how image and video models split your prompt into tokens, and how many tokens fit. Pick a
model, or add a tokenizer from Hugging Face.

https://sd-tokenizer.rocker.boo/

![FLUX.1 selected, with a prompt split into CLIP and T5 tokens](docs/screenshot.png)

Prompts stay in your browser. Tokenizer files are downloaded from Hugging Face and run locally
with [Hugging Face Tokenizers](https://github.com/huggingface/tokenizers), compiled from Rust
to WASM.

## Develop

You need Node.js, Yarn, Rust and [wasm-pack](https://rustwasm.github.io/wasm-pack/installer/).

```bash
yarn install
wasm-pack build --target web
yarn dev
```

Run `wasm-pack` again after changing anything in `src/`.

## Test

```bash
yarn test
cargo test
yarn playwright install chromium
yarn playwright test --project=chromium
```

## Adding models

See [Adding a model or tokenizer](docs/adding-tokenizers.md).

## Deploy

Pushing to `main` builds the site and deploys it to Fly.io, using
[this workflow](.github/workflows/fly.yml).

To check a production build locally:

```bash
yarn build
yarn preview
```

## Contributions

Open and welcome for issues or PRs.
