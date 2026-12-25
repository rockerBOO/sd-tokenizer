# Developing

How to run the site on your machine, test it and find your way around the code.

## What you need

- [Node.js](https://nodejs.org/) 26, the current long-term support version
- [Yarn](https://yarnpkg.com/getting-started/install)
- [Rust](https://rustup.rs/)
- [wasm-pack](https://rustwasm.github.io/wasm-pack/installer/)

## Start the site

```bash
git clone https://github.com/rockerBOO/sd-tokenizer.git
cd sd-tokenizer
yarn install
wasm-pack build --target web
yarn dev
```

Open the address it prints, usually http://localhost:5173.

Changes to the page show up straight away. After changing anything in `src/`, run the
`wasm-pack` command again.

## Run the tests

| Command | What it checks |
| --- | --- |
| `yarn test` | The JavaScript, and the built WASM |
| `cargo test` | The Rust code |
| `yarn playwright test --project=chromium` | The page in a real browser |
| `yarn biome check assets/js` | JavaScript formatting and common mistakes |

Before the first browser test, install the browser:

```bash
yarn playwright install chromium
```

The browser tests start their own server, so you don't need `yarn dev` running. They use a tiny
stand-in tokenizer instead of downloading real ones.

To fix formatting automatically, run `yarn biome check --write assets/js`.

## Find your way around

The page is written in React. When you type a prompt, it goes to a background worker, which
downloads the tokenizer if needed and splits the text using the Rust code.

| Where | What it does |
| --- | --- |
| `index.html` | The page and its notes |
| `assets/css/main.css` | Styles |
| `assets/js/components/` | The parts of the page you see |
| `assets/js/catalog.js` | The list of models and tokenizers |
| `assets/js/worker.js` | Downloads tokenizers and runs them in the background |
| `assets/js/download.js` | Downloads a file, and continues it if the connection drops |
| `assets/js/connection.js` | Decides whether to ask before downloading, on slow connections |
| `assets/js/loaded.js` | Decides which tokenizers stay in memory: three at most |
| `assets/js/client.js` | Talks to the worker, and restarts it if it gets stuck |
| `assets/js/align.js` | Matches tokens back to the text you typed |
| `assets/js/image.js` | Draws the image for "Download image" |
| `src/` | The Rust code that becomes WASM. `load.rs` reads tokenizer files using little memory |
| `vendor/` | A library we changed. Its [README](../vendor/README.md) says how |
| `tests/` | Unit tests |
| `e2e-tests/` | Browser tests |

To add a model, see [Adding a model or tokenizer](adding-tokenizers.md).

## Check a production build

```bash
yarn build
yarn preview
```

## Deploy

Merging to `main` deploys the site to Fly.io automatically, once the unit tests and Rust tests
pass. There is no separate release step.

## If something goes wrong

- **It can't find `pkg/sd_tokenizer.js`:** run `wasm-pack build --target web`.
- **A Rust change does nothing:** run `wasm-pack build --target web` again, then reload the page.
- **The browser tests can't find a browser:** run `yarn playwright install chromium`.
