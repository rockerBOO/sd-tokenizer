use tokenizers::{DecodeOptions, EncodeOptions, Tokenizer};
use wasm_bindgen::prelude::*;

fn to_js_error(error: impl std::fmt::Display) -> JsError {
    JsError::new(&error.to_string())
}

fn encode(
    tokenizer: &Tokenizer,
    text: &str,
    add_special_tokens: bool,
) -> tokenizers::Result<EncodingWasm> {
    // Files can carry settings for batching. Obeying them would change the count.
    let options = EncodeOptions::default()
        .with_add_special_tokens(add_special_tokens)
        .without_padding()
        .without_truncation();
    let encodings = tokenizer.encode(text, &options).wait()?;
    let ids: Vec<u32> = encodings.iter().flat_map(|e| e.ids()).copied().collect();
    let tokens = tokenizer.decode_tokens(&ids, &DecodeOptions::keep_specials());
    Ok(EncodingWasm { ids, tokens })
}

#[wasm_bindgen]
pub struct SDTokenizer {
    tokenizer: Tokenizer,
}

#[wasm_bindgen]
impl SDTokenizer {
    #[wasm_bindgen(constructor)]
    pub fn from_buffer(json: &[u8]) -> Result<SDTokenizer, JsError> {
        let tokenizer = tokenizers::from_bytes(json).map_err(to_js_error)?;
        Ok(SDTokenizer { tokenizer })
    }

    pub fn encode(&self, text: &str, add_special_tokens: bool) -> Result<EncodingWasm, JsError> {
        encode(&self.tokenizer, text, add_special_tokens).map_err(to_js_error)
    }
}

#[wasm_bindgen]
pub struct EncodingWasm {
    ids: Vec<u32>,
    tokens: Vec<String>,
}

#[wasm_bindgen]
impl EncodingWasm {
    #[wasm_bindgen(getter = input_ids)]
    pub fn get_ids(&self) -> Vec<u32> {
        self.ids.clone()
    }

    #[wasm_bindgen(getter = tokens)]
    pub fn get_tokens(&self) -> Vec<String> {
        self.tokens.clone()
    }
}

#[cfg(test)]
mod tests {
    use super::encode;

    const JSON: &str = r#"{
        "version": "1.0",
        "truncation": { "direction": "Right", "max_length": 1, "strategy": "LongestFirst", "stride": 0 },
        "padding": null,
        "added_tokens": [],
        "normalizer": null,
        "pre_tokenizer": { "type": "Whitespace" },
        "post_processor": null,
        "decoder": null,
        "model": {
            "type": "WordLevel",
            "unk_token": "[UNK]",
            "vocab": { "[UNK]": 0, "hello": 1, "world": 2 }
        }
    }"#;

    #[test]
    fn loads_a_tokenizer_file() {
        assert!(tokenizers::from_bytes(JSON.as_bytes()).is_ok());
    }

    #[test]
    fn rejects_a_file_that_is_not_a_tokenizer() {
        assert!(tokenizers::from_bytes(b"nope").is_err());
    }

    #[test]
    fn ids_and_tokens_match_and_ignore_truncation_in_the_file() {
        let tokenizer = tokenizers::from_bytes(JSON.as_bytes()).unwrap();
        let encoding = encode(&tokenizer, "hello world there", false).unwrap();
        assert_eq!(encoding.ids, [1, 2, 0]);
        assert_eq!(encoding.tokens, ["hello", "world", "[UNK]"]);
    }
}
