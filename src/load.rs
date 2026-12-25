//! Loads a tokenizer.json without building the whole file up in memory.
//!
//! The library reads a file into a tree first, and holds every merge as two strings. That takes
//! up to 250 MB for a 17 MB file, and WASM memory never shrinks again. Here the vocabulary and the
//! merges, which are nearly all of the file, go straight into their final form. The library still
//! reads everything else.

use std::borrow::Cow;
use std::fmt;

use serde::de::{DeserializeSeed, Deserializer, Error as _, MapAccess, SeqAccess, Visitor};
use serde_json::value::RawValue;
use serde_json::{json, Map, Value};
use tokenizers::models::bpe::{BpeConfig, Pair, Vocab, BPE};
use tokenizers::models::unigram::Unigram;
use tokenizers::pipeline::Model;
use tokenizers::{Result, Tokenizer};

/// The parts of a JSON object, still as text, in order.
struct Parts<'a>(Vec<(String, &'a RawValue)>);

impl<'a> serde::Deserialize<'a> for Parts<'a> {
    fn deserialize<D: Deserializer<'a>>(deserializer: D) -> std::result::Result<Self, D::Error> {
        struct PartsVisitor;
        impl<'a> Visitor<'a> for PartsVisitor {
            type Value = Parts<'a>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("an object")
            }
            fn visit_map<A: MapAccess<'a>>(
                self,
                mut map: A,
            ) -> std::result::Result<Self::Value, A::Error> {
                let mut parts = Vec::new();
                while let Some(part) = map.next_entry()? {
                    parts.push(part);
                }
                Ok(Parts(parts))
            }
        }
        deserializer.deserialize_map(PartsVisitor)
    }
}

impl<'a> Parts<'a> {
    fn get(&self, key: &str) -> Option<&'a RawValue> {
        // A repeated key counts as its last value, like in any JSON object.
        let (_, value) = self.0.iter().rev().find(|(k, _)| k == key)?;
        (value.get() != "null").then_some(*value)
    }

    /// The parts as values, without the large ones.
    fn values_except(&self, large: &[&str]) -> Result<Map<String, Value>> {
        let mut values = Map::new();
        for (key, value) in &self.0 {
            if !large.contains(&key.as_str()) {
                values.insert(key.clone(), serde_json::from_str(value.get())?);
            }
        }
        Ok(values)
    }
}

/// Reads merges, `"a b"` or `["a", "b"]`, as the ids of both sides and of the result.
struct Merges<'v> {
    vocab: &'v Vocab,
    prefix: &'v str,
}

/// A string that is only copied when it has escapes.
#[derive(serde::Deserialize)]
struct Text<'a>(#[serde(borrow)] Cow<'a, str>);

enum Merge<'a> {
    Pair(Text<'a>, Text<'a>),
    Joined(Cow<'a, str>),
}

impl<'de> serde::Deserialize<'de> for Merge<'de> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> std::result::Result<Self, D::Error> {
        struct MergeVisitor;
        impl<'de> Visitor<'de> for MergeVisitor {
            type Value = Merge<'de>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("a merge")
            }
            fn visit_borrowed_str<E>(self, text: &'de str) -> std::result::Result<Merge<'de>, E> {
                Ok(Merge::Joined(text.into()))
            }
            fn visit_str<E>(self, text: &str) -> std::result::Result<Merge<'de>, E> {
                Ok(Merge::Joined(text.to_string().into()))
            }
            fn visit_seq<A: SeqAccess<'de>>(
                self,
                mut pair: A,
            ) -> std::result::Result<Merge<'de>, A::Error> {
                match (pair.next_element()?, pair.next_element()?) {
                    (Some(left), Some(right)) => Ok(Merge::Pair(left, right)),
                    _ => Err(A::Error::custom("a merge is not two tokens")),
                }
            }
        }
        deserializer.deserialize_any(MergeVisitor)
    }
}

impl<'de> DeserializeSeed<'de> for Merges<'_> {
    type Value = Vec<(Pair, u32)>;
    fn deserialize<D: Deserializer<'de>>(
        self,
        deserializer: D,
    ) -> std::result::Result<Self::Value, D::Error> {
        deserializer.deserialize_seq(self)
    }
}

impl<'de> Visitor<'de> for Merges<'_> {
    type Value = Vec<(Pair, u32)>;

    fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str("a list of merges")
    }

    fn visit_seq<A: SeqAccess<'de>>(
        self,
        mut merges: A,
    ) -> std::result::Result<Self::Value, A::Error> {
        let id = |token: &str| {
            self.vocab
                .get(token)
                .copied()
                .ok_or_else(|| A::Error::custom(format!("{token:?} is not in the vocabulary")))
        };
        let mut found = Vec::new();
        let mut merged = String::new();
        while let Some(merge) = merges.next_element::<Merge>()? {
            let (left, right) = match &merge {
                Merge::Pair(left, right) => (&*left.0, &*right.0),
                Merge::Joined(text) if text.starts_with("#version") => continue,
                Merge::Joined(text) => match text.split_once(' ') {
                    Some((left, right)) if !right.contains(' ') => (left, right),
                    _ => return Err(A::Error::custom("a merge is not two tokens")),
                },
            };
            merged.clear();
            merged.push_str(left);
            merged.push_str(right.strip_prefix(self.prefix).ok_or_else(|| {
                A::Error::custom("a merge has no continuing_subword_prefix")
            })?);
            found.push(((id(left)?, id(right)?), id(&merged)?));
        }
        Ok(found)
    }
}

/// The converter looks for these in the vocabulary, to decide how `Digits` may split.
const NUMERIC_BYTES: [char; 6] = ['²', '³', '¹', '¼', '½', '¾'];

pub struct Loaded {
    pub tokenizer: Tokenizer,
    /// Tokens are spelled in the alphabet that stands for raw bytes.
    pub byte_level: bool,
    /// What tokens that continue a word start with, such as `##`.
    pub continuing_prefix: Option<String>,
}

pub fn from_bytes(bytes: Vec<u8>) -> Result<Loaded> {
    let text = std::str::from_utf8(&bytes)?;
    let root: Parts = serde_json::from_str(text)?;
    let model: Parts = match root.get("model") {
        Some(model) => serde_json::from_str(model.get())?,
        None => return Err("the file has no model".into()),
    };

    let kind = model.get("type").map(|kind| kind.get());
    let is_bpe = kind == Some("\"BPE\"") || (kind.is_none() && model.get("merges").is_some());
    let is_unigram = kind == Some("\"Unigram\"");

    let config = root.values_except(&["model"])?;
    let model_config = model.values_except(&["vocab", "merges"])?;
    let byte_level = config.values().any(has_byte_level);
    let continuing_prefix = model_config
        .get("continuing_subword_prefix")
        .and_then(Value::as_str)
        .filter(|prefix| !prefix.is_empty())
        .map(str::to_string);

    let vocab = model.get("vocab").map(RawValue::get);
    let tokenizer = match vocab {
        Some(vocab) if is_unigram => {
            let vocab = read_scores(vocab)?;
            drop(bytes);
            load_unigram(config, model_config, vocab)?
        }
        Some(vocab) if is_bpe => {
            let vocab: Vocab = serde_json::from_str(vocab)?;
            let merges = model.get("merges").ok_or("the BPE model has no merges")?;
            let merges = Merges {
                vocab: &vocab,
                prefix: continuing_prefix.as_deref().unwrap_or_default(),
            }
            .deserialize(&mut serde_json::Deserializer::from_str(merges.get()))?;
            drop(bytes);
            load_bpe(config, model_config, vocab, merges)?
        }
        // The other kinds have small vocabularies.
        _ => tokenizers::from_bytes(&bytes)?,
    };
    Ok(Loaded {
        tokenizer,
        byte_level,
        continuing_prefix,
    })
}

fn has_byte_level(value: &Value) -> bool {
    match value {
        Value::Object(fields) => {
            fields.get("type").and_then(Value::as_str) == Some("ByteLevel")
                || fields.values().any(has_byte_level)
        }
        Value::Array(items) => items.iter().any(has_byte_level),
        _ => false,
    }
}

fn read_scores(vocab: &str) -> Result<Vec<(String, f64)>> {
    let mut vocab: Vec<(String, f64)> = serde_json::from_str(vocab)?;
    for (_, score) in &mut vocab {
        // The library writes and reads each score once more, which can change the last digit.
        *score = serde_json::from_str(&serde_json::to_string(score)?)?;
    }
    Ok(vocab)
}

fn load_unigram(
    mut config: Map<String, Value>,
    mut model_config: Map<String, Value>,
    vocab: Vec<(String, f64)>,
) -> Result<Tokenizer> {
    model_config.insert("vocab".into(), json!([]));
    config.insert("model".into(), model_config.into());
    let (config, model) = convert(config)?;
    let unk_id = model["unk_id"].as_u64().map(u32::try_from).transpose()?;
    let byte_fallback = model["byte_fallback"].as_bool().unwrap_or(false);
    let unigram = Unigram::from(vocab, unk_id, byte_fallback)?;
    assemble(config, unigram.len(), |token| unigram.token_to_id(token))?
        .with_model(Model::Unigram(unigram))
}

fn load_bpe(
    mut config: Map<String, Value>,
    mut model_config: Map<String, Value>,
    vocab: Vocab,
    merges: Vec<(Pair, u32)>,
) -> Result<Tokenizer> {
    let text_option = |key: &str| model_config.get(key).and_then(Value::as_str).map(str::to_string);
    let mut options = BpeConfig::default();
    options.continuing_subword_prefix = text_option("continuing_subword_prefix");
    options.end_of_word_suffix = text_option("end_of_word_suffix");
    options.unk_token = text_option("unk_token");
    let flag = |key: &str| model_config.get(key).and_then(Value::as_bool).unwrap_or(false);
    options.fuse_unk = flag("fuse_unk");
    options.byte_fallback = flag("byte_fallback");
    options.ignore_merges = flag("ignore_merges");
    options.dropout = model_config.get("dropout").and_then(Value::as_f64).map(|v| v as f32);
    // Remembers words between prompts, which takes memory and saves less than a millisecond.
    options.cache_capacity = 0;

    let numeric: Map<String, Value> = vocab
        .iter()
        .filter(|(token, _)| token.contains(NUMERIC_BYTES))
        .map(|(token, id)| (token.clone(), json!(id)))
        .collect();
    model_config.insert("vocab".into(), numeric.into());
    model_config.insert("merges".into(), json!([]));
    config.insert("model".into(), model_config.into());
    let (config, model) = convert(config)?;
    options.byte_level = model["byte_level"].as_bool().unwrap_or(false);

    let tokenizer = assemble(config, vocab.len(), |token| vocab.get(token).copied())?;
    tokenizer.with_model(Model::BPE(BPE::from_id_merges(vocab, merges, options)?))
}

/// Brings an older file up to date, and takes the model out.
fn convert(config: Map<String, Value>) -> Result<(Value, Value)> {
    let mut config = Value::Object(config);
    tokenizers::canonicalize_value(&mut config)?;
    let model = config["model"].take();
    Ok((config, model))
}

/// Builds everything but the model, around a stand-in that only knows the added tokens.
fn assemble(
    mut config: Value,
    vocab_size: usize,
    token_to_id: impl Fn(&str) -> Option<u32>,
) -> Result<Tokenizer> {
    // The library numbers added tokens that aren't in the vocabulary in order, after it.
    let mut next_id = u32::try_from(vocab_size)?;
    let mut ids = Map::new();
    for token in config["added_tokens"].as_array().into_iter().flatten() {
        let content = token["content"].as_str().unwrap_or_default();
        if content.is_empty() || ids.contains_key(content) {
            continue;
        }
        let id = token_to_id(content).unwrap_or_else(|| {
            next_id += 1;
            next_id - 1
        });
        ids.insert(content.to_string(), json!(id));
    }
    config["model"] = json!({ "type": "WordLevel", "vocab": ids, "unk_token": "" });
    tokenizers::from_json(&config.to_string())
}
