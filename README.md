# SD-Tokenizer

See how image and video models split your prompt into tokens, and how many tokens fit. Pick a
model, or add a tokenizer from Hugging Face.

https://sd-tokenizer.rocker.boo/

![FLUX.1 selected, with a prompt split into CLIP and T5 tokens](docs/screenshot.png)

Prompts stay in your browser. Tokenizer files are downloaded from Hugging Face and run locally
with [Hugging Face Tokenizers](https://github.com/huggingface/tokenizers), compiled from Rust
to WASM.

## Run it locally

You need Node.js, Yarn, Rust and [wasm-pack](https://rustwasm.github.io/wasm-pack/installer/).

```bash
yarn install
wasm-pack build --target web
yarn dev
```

The [developer guide](docs/developing.md) covers tests, how the code is laid out and deploying.

## Contributing

Issues and pull requests are welcome. Start with [Contributing](CONTRIBUTORS.md). To add a model,
see [Adding a model or tokenizer](docs/adding-tokenizers.md).
