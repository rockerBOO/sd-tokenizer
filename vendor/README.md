# Changed libraries

`tk-encode` is version 0.1.1 of Hugging Face's [tokenizers](https://github.com/huggingface/tokenizers)
engine (Apache 2.0), changed so large tokenizers use much less memory. Every change is marked with
an `sd-tokenizer:` comment:

- `src/models/unigram/trie.rs`: a flat search tree, which takes UMT5 from about 150 MB to 30 MB.
- `src/models/bpe/serialization.rs`: `from_id_merges`, which builds a model without holding every
  merge as text.
- `src/tokenizer/pipeline/mod.rs`: `with_model`, which adds the model after reading the rest of
  the file.

When updating `tokenizers`, copy in the matching `tk-encode`, make the same changes, and run
`yarn test`. If a newer version no longer needs them, delete this folder and the
`[patch.crates-io]` lines in `Cargo.toml`.
