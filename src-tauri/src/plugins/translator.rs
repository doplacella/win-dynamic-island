use crate::http_client::shared_http_client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Manager, State};
use url::Url;

const MYMEMORY_API_URL: &str = "https://api.mymemory.translated.net/get";
const DEEPL_FREE_API_URL: &str = "https://api-free.deepl.com/v2/translate";
const DEEPL_PRO_API_URL: &str = "https://api.deepl.com/v2/translate";
const MAX_TRANSLATE_CHARS: usize = 2000;
const MYMEMORY_CHUNK_MAX_CHARS: usize = 450;
const MAX_CACHE_ENTRIES: usize = 80;

#[cfg(windows)]
#[link(name = "kernel32")]
extern "system" {
    fn GetUserDefaultLocaleName(lp_locale_name: *mut u16, cch_locale_name: i32) -> i32;
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct StoredTranslatorConfig {
    #[serde(default)]
    deepl_api_key: String,
    #[serde(default)]
    mymemory_email: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TranslatorConfigStatus {
    pub has_deepl_key: bool,
    pub deepl_key_preview: String,
    pub deepl_is_free_tier: bool,
    pub mymemory_email: String,
    pub system_locale: String,
    pub default_target_lang: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TranslateRequest {
    pub text: String,
    pub source_lang: String,
    pub target_lang: String,
    #[serde(default)]
    pub fallback_target_lang: Option<String>,
    #[serde(default)]
    pub engine: Option<String>,
    #[serde(default = "default_true")]
    pub auto_flip: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TranslateResult {
    pub translated_text: String,
    pub detected_source_lang: Option<String>,
    pub effective_source_lang: String,
    pub effective_target_lang: String,
    pub auto_flipped: bool,
    pub engine_used: String,
    pub from_cache: bool,
    pub warning: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectLangResult {
    pub code: Option<String>,
    pub confidence: f32,
}

pub struct TranslatorState {
    config_path: PathBuf,
    config: Arc<Mutex<StoredTranslatorConfig>>,
    cache: Arc<Mutex<HashMap<String, TranslateResult>>>,
}

fn default_true() -> bool {
    true
}

fn is_deepl_free_key(key: &str) -> bool {
    key.trim().to_ascii_lowercase().ends_with(":fx")
}

fn mask_api_key(key: &str) -> String {
    let trimmed = key.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let chars: Vec<char> = trimmed.chars().collect();
    if chars.len() <= 8 {
        return "••••••••".to_string();
    }
    let tail: String = chars[chars.len().saturating_sub(6)..].iter().collect();
    format!("••••{tail}")
}

fn normalize_lang_code(raw: &str) -> String {
    let lower = raw.trim().to_ascii_lowercase().replace('_', "-");
    if lower.is_empty() || lower == "auto" {
        return "auto".to_string();
    }
    let base = lower.split('-').next().unwrap_or(&lower);
    match base {
        "it" | "en" | "de" | "fr" | "es" | "pt" | "nl" | "pl" | "ru" | "uk" | "ja" | "zh"
        | "ko" | "ar" | "tr" | "sv" | "ro" | "el" | "cs" | "da" | "fi" => base.to_string(),
        _ => "en".to_string(),
    }
}

fn detect_system_locale_tag() -> String {
    #[cfg(windows)]
    unsafe {
        let mut buf = [0u16; 85];
        let written = GetUserDefaultLocaleName(buf.as_mut_ptr(), buf.len() as i32);
        if written > 1 {
            let tag = String::from_utf16_lossy(&buf[..(written as usize - 1)])
                .trim()
                .to_string();
            if !tag.is_empty() {
                return tag;
            }
        }
    }
    if let Ok(lang) = std::env::var("LANG") {
        let cleaned = lang
            .split('.')
            .next()
            .unwrap_or("")
            .trim()
            .replace('_', "-");
        if !cleaned.is_empty() {
            return cleaned;
        }
    }
    "it-IT".to_string()
}

fn default_target_from_locale(locale_tag: &str) -> String {
    let normalized = normalize_lang_code(locale_tag);
    if normalized == "auto" {
        "it".to_string()
    } else {
        normalized
    }
}

fn build_config_status(cfg: &StoredTranslatorConfig) -> TranslatorConfigStatus {
    let locale = detect_system_locale_tag();
    let default_target = default_target_from_locale(&locale);
    let key = cfg.deepl_api_key.trim();
    TranslatorConfigStatus {
        has_deepl_key: !key.is_empty(),
        deepl_key_preview: mask_api_key(key),
        deepl_is_free_tier: is_deepl_free_key(key),
        mymemory_email: cfg.mymemory_email.trim().to_string(),
        system_locale: locale,
        default_target_lang: default_target,
    }
}

fn persist_config(path: &Path, cfg: &StoredTranslatorConfig) {
    if let Ok(json) = serde_json::to_string_pretty(cfg) {
        let _ = fs::write(path, json);
    }
}

pub fn init_translator(app: &AppHandle) -> TranslatorState {
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&data_dir);
    let config_path = data_dir.join("translator_config.json");
    let config: StoredTranslatorConfig = fs::read_to_string(&config_path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();

    TranslatorState {
        config_path,
        config: Arc::new(Mutex::new(config)),
        cache: Arc::new(Mutex::new(HashMap::new())),
    }
}

fn detect_language_offline(text: &str) -> (Option<String>, f32) {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return (None, 0.0);
    }

    let mut hangul = 0usize;
    let mut kana = 0usize;
    let mut cjk = 0usize;
    let mut cyrillic = 0usize;
    let mut greek = 0usize;
    let mut arabic = 0usize;
    let mut latin = 0usize;
    let mut uk_markers = 0usize;

    for ch in trimmed.chars() {
        let code = ch as u32;
        if (0xAC00..=0xD7AF).contains(&code) || (0x1100..=0x11FF).contains(&code) {
            hangul += 1;
        } else if (0x3040..=0x30FF).contains(&code) {
            kana += 1;
        } else if (0x4E00..=0x9FFF).contains(&code) {
            cjk += 1;
        } else if (0x0400..=0x04FF).contains(&code) {
            cyrillic += 1;
            if matches!(ch, 'і' | 'І' | 'ї' | 'Ї' | 'є' | 'Є' | 'ґ' | 'Ґ') {
                uk_markers += 1;
            }
        } else if (0x0370..=0x03FF).contains(&code) {
            greek += 1;
        } else if (0x0600..=0x06FF).contains(&code) {
            arabic += 1;
        } else if ch.is_alphabetic() {
            latin += 1;
        }
    }

    if hangul >= 2 {
        return (Some("ko".to_string()), 0.96);
    }
    if kana >= 2 {
        return (Some("ja".to_string()), 0.96);
    }
    if cjk >= 2 && kana == 0 {
        return (Some("zh".to_string()), 0.90);
    }
    if cyrillic >= 3 {
        let code = if uk_markers > 0 { "uk" } else { "ru" };
        return (Some(code.to_string()), 0.92);
    }
    if greek >= 3 {
        return (Some("el".to_string()), 0.94);
    }
    if arabic >= 3 {
        return (Some("ar".to_string()), 0.94);
    }

    if latin < 4 {
        return (None, 0.0);
    }

    let lower = trimmed.to_lowercase();
    let words: Vec<&str> = lower
        .split(|c: char| !c.is_alphabetic() && c != '\'' && c != '’')
        .filter(|w| !w.is_empty())
        .collect();

    let profiles: &[(&str, &[&str], &[char])] = &[
        (
            "it",
            &[
                "il", "lo", "la", "gli", "che", "non", "per", "con", "una", "sono", "come",
                "della", "delle", "degli", "nella", "anche", "questo", "questa", "ciao", "grazie",
                "vorrei", "posso", "puoi", "siamo", "stato", "molto", "tutto", "tutti", "oggi",
                "domani", "sempre", "fatto", "dire", "dove", "quando", "perché",
            ],
            &['à', 'è', 'é', 'ì', 'ò', 'ù'],
        ),
        (
            "en",
            &[
                "the", "and", "to", "of", "in", "is", "you", "that", "for", "with", "on", "are",
                "this", "have", "from", "not", "can", "will", "would", "what", "when", "where",
                "your", "our", "let's", "review", "team", "join", "hello", "thanks", "please",
                "morning", "whole", "move", "so", "be", "at", "by", "we",
            ],
            &[],
        ),
        (
            "fr",
            &[
                "le", "la", "les", "des", "une", "est", "que", "pour", "dans", "pas", "sur",
                "plus", "avec", "vous", "nous", "mais", "comme", "tout", "merci", "bonjour",
                "cette", "sont", "avoir", "faire", "très", "être", "aux", "qui",
            ],
            &['ç', 'ê', 'î', 'ô', 'û', 'œ', 'é', 'è', 'à'],
        ),
        (
            "de",
            &[
                "der", "die", "das", "und", "ist", "ein", "eine", "nicht", "mit", "für", "auf",
                "den", "dem", "sich", "zu", "auch", "wie", "aber", "wir", "sie", "ich", "hallo",
                "danke", "bitte", "kann", "wird", "uns", "damit", "oder", "sind",
            ],
            &['ä', 'ö', 'ü', 'ß'],
        ),
        (
            "es",
            &[
                "el", "la", "los", "las", "que", "por", "para", "con", "una", "como", "pero",
                "más", "del", "este", "esta", "hola", "gracias", "muy", "todo", "todos", "está",
                "están", "también", "sobre", "cuando", "donde", "puede", "puedo", "nosotros",
            ],
            &['ñ', '¿', '¡', 'á', 'é', 'í', 'ó', 'ú'],
        ),
        (
            "pt",
            &[
                "os", "as", "que", "por", "para", "com", "uma", "não", "mais", "como", "mas",
                "dos", "das", "isso", "este", "esta", "olá", "obrigado", "obrigada", "muito",
                "tudo", "você", "está", "também", "pode", "nosso", "são",
            ],
            &['ã', 'õ', 'ç', 'ê', 'á', 'é', 'í', 'ó', 'ú'],
        ),
        (
            "nl",
            &[
                "de", "het", "een", "van", "en", "dat", "op", "voor", "met", "niet", "zijn",
                "maar", "aan", "ook", "naar", "kan", "wel", "als", "dank", "hallo", "dit", "wij",
            ],
            &['ë', 'ï'],
        ),
        (
            "pl",
            &[
                "i",
                "w",
                "na",
                "nie",
                "do",
                "się",
                "jest",
                "to",
                "że",
                "z",
                "jak",
                "ale",
                "czy",
                "dla",
                "po",
                "od",
                "oraz",
                "cześć",
                "dziękuję",
                "proszę",
                "możesz",
                "bardzo",
            ],
            &['ą', 'ć', 'ę', 'ł', 'ń', 'ó', 'ś', 'ź', 'ż'],
        ),
        (
            "sv",
            &[
                "och", "att", "det", "som", "på", "är", "av", "för", "med", "inte", "till", "om",
                "har", "men", "kan", "vi", "hej", "tack", "också", "mycket",
            ],
            &['å', 'ä', 'ö'],
        ),
        (
            "ro",
            &[
                "și",
                "în",
                "de",
                "la",
                "cu",
                "pe",
                "din",
                "care",
                "nu",
                "este",
                "sunt",
                "pentru",
                "dar",
                "mai",
                "sau",
                "salut",
                "mulțumesc",
                "foarte",
                "tot",
            ],
            &['ă', 'â', 'î', 'ș', 'ț'],
        ),
        (
            "tr",
            &[
                "ve",
                "bir",
                "bu",
                "için",
                "ile",
                "de",
                "da",
                "ne",
                "çok",
                "var",
                "yok",
                "gibi",
                "ama",
                "merhaba",
                "teşekkürler",
                "lütfen",
                "ben",
                "sen",
                "biz",
            ],
            &['ğ', 'ı', 'İ', 'ş', 'ç', 'ö', 'ü'],
        ),
    ];

    let mut scores: Vec<(&str, f32)> = Vec::with_capacity(profiles.len());
    for &(code, stopwords, diacritics) in profiles {
        let mut sc = 0.0f32;
        for w in &words {
            if stopwords.contains(w) {
                sc += 2.2;
            }
            // Contrazioni italiane/francesi comuni
            if code == "it"
                && (w.starts_with("l'")
                    || w.starts_with("dell'")
                    || w.starts_with("nell'")
                    || w.starts_with("all'")
                    || w.starts_with("un'")
                    || w.starts_with("c'")
                    || w.starts_with("d'"))
            {
                sc += 1.6;
            }
            if code == "fr"
                && (w.starts_with("l'")
                    || w.starts_with("d'")
                    || w.starts_with("qu'")
                    || w.starts_with("j'")
                    || w.starts_with("c'")
                    || w.starts_with("n'"))
            {
                sc += 1.5;
            }
            if code == "en"
                && (w.ends_with("'s")
                    || w.ends_with("'t")
                    || w.ends_with("'re")
                    || w.ends_with("'ve")
                    || w.ends_with("'ll"))
            {
                sc += 2.0;
            }
        }
        for ch in lower.chars() {
            if diacritics.contains(&ch) {
                sc += if matches!(
                    ch,
                    'ß' | 'ñ'
                        | 'ç'
                        | 'ł'
                        | 'ą'
                        | 'ę'
                        | 'ğ'
                        | 'ş'
                        | 'å'
                        | 'ă'
                        | 'ț'
                        | 'ș'
                        | 'ã'
                        | 'õ'
                ) {
                    2.6
                } else {
                    0.9
                };
            }
        }
        if code == "it" && lower.contains("zione") {
            sc += 1.8;
        }
        if code == "en" && (lower.contains(" the ") || lower.contains("ing ")) {
            sc += 1.4;
        }
        if code == "de" && (lower.contains("ung") || lower.contains("sch")) {
            sc += 1.4;
        }
        scores.push((code, sc));
    }

    scores.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
    let (best_code, best_score) = scores[0];
    let second_score = scores.get(1).map(|s| s.1).unwrap_or(0.0);

    if best_score < 2.0 {
        return (None, 0.0);
    }
    let margin = (best_score - second_score) / best_score.max(1.0);
    let conf = (0.45 + margin * 0.5).clamp(0.0, 0.99);
    if conf < 0.50 || (words.len() < 2 && best_score < 2.6) {
        return (None, conf);
    }
    (Some(best_code.to_string()), conf)
}

fn decode_html_entities(input: &str) -> String {
    if !input.contains('&') {
        return input.to_string();
    }
    input
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&#x27;", "'")
        .replace("&apos;", "'")
        .replace("&nbsp;", " ")
}

fn chunk_text_for_mymemory(text: &str, max_chars: usize) -> Vec<String> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }
    if trimmed.chars().count() <= max_chars {
        return vec![trimmed.to_string()];
    }

    let mut chunks = Vec::new();
    let mut current = String::new();
    for line in trimmed.split('\n') {
        let piece_len = line.chars().count();
        if piece_len > max_chars {
            if !current.is_empty() {
                chunks.push(current.trim_end().to_string());
                current.clear();
            }
            let mut word_buf = String::new();
            for word in line.split_whitespace() {
                let added = if word_buf.is_empty() {
                    word.chars().count()
                } else {
                    word_buf.chars().count() + 1 + word.chars().count()
                };
                if added > max_chars && !word_buf.is_empty() {
                    chunks.push(word_buf.clone());
                    word_buf.clear();
                }
                if word.chars().count() > max_chars {
                    let mut slice = String::new();
                    for ch in word.chars() {
                        slice.push(ch);
                        if slice.chars().count() >= max_chars {
                            chunks.push(slice.clone());
                            slice.clear();
                        }
                    }
                    if !slice.is_empty() {
                        word_buf = slice;
                    }
                } else {
                    if !word_buf.is_empty() {
                        word_buf.push(' ');
                    }
                    word_buf.push_str(word);
                }
            }
            if !word_buf.is_empty() {
                current = word_buf;
            }
            continue;
        }

        let sep_len = if current.is_empty() { 0 } else { 1 };
        if current.chars().count() + sep_len + piece_len > max_chars && !current.is_empty() {
            chunks.push(current.trim_end().to_string());
            current.clear();
        }
        if !current.is_empty() {
            current.push('\n');
        }
        current.push_str(line);
    }
    if !current.trim().is_empty() {
        chunks.push(current.trim_end().to_string());
    }
    chunks
}

fn map_deepl_target_lang(code: &str) -> String {
    match normalize_lang_code(code).as_str() {
        "en" => "EN-US".to_string(),
        "pt" => "PT-PT".to_string(),
        "zh" => "ZH-HANS".to_string(),
        other => other.to_ascii_uppercase(),
    }
}

fn map_deepl_source_lang(code: &str) -> Option<String> {
    let norm = normalize_lang_code(code);
    if norm == "auto" {
        None
    } else {
        Some(norm.to_ascii_uppercase())
    }
}

fn resolve_effective_pair(
    raw_source: &str,
    raw_target: &str,
    fallback_target: Option<&str>,
    detected: Option<&str>,
    auto_flip: bool,
) -> (String, String, bool) {
    let source = normalize_lang_code(raw_source);
    let target = {
        let t = normalize_lang_code(raw_target);
        if t == "auto" {
            default_target_from_locale(&detect_system_locale_tag())
        } else {
            t
        }
    };
    let mut effective_target = target.clone();
    let mut auto_flipped = false;

    if auto_flip && source == "auto" {
        if let Some(det) = detected {
            if det == target {
                let candidate = fallback_target
                    .map(normalize_lang_code)
                    .filter(|c| c != "auto" && c != det)
                    .unwrap_or_else(|| {
                        if det == "en" {
                            "it".to_string()
                        } else {
                            "en".to_string()
                        }
                    });
                if candidate != target {
                    effective_target = candidate;
                    auto_flipped = true;
                }
            }
        }
    }
    (source, effective_target, auto_flipped)
}

async fn translate_via_mymemory(
    text: &str,
    source_lang: &str,
    target_lang: &str,
    email: &str,
) -> Result<(String, Option<String>), String> {
    let client = shared_http_client();
    let chunks = chunk_text_for_mymemory(text, MYMEMORY_CHUNK_MAX_CHARS);
    if chunks.is_empty() {
        return Err("Inserisci del testo da tradurre.".to_string());
    }

    let src = if source_lang == "auto" {
        if target_lang == "en" {
            "it"
        } else {
            "en"
        }
    } else {
        source_lang
    };
    let langpair = format!("{src}|{target_lang}");

    let mut translated_parts: Vec<String> = Vec::with_capacity(chunks.len());
    for chunk in &chunks {
        let mut params: Vec<(&str, &str)> = vec![("q", chunk.as_str()), ("langpair", &langpair)];
        let trimmed_email = email.trim();
        if !trimmed_email.is_empty() && trimmed_email.contains('@') {
            params.push(("de", trimmed_email));
        }
        let url = Url::parse_with_params(MYMEMORY_API_URL, &params)
            .map_err(|e| format!("URL MyMemory non valido: {e}"))?;

        let resp = client
            .get(url)
            .send()
            .await
            .map_err(|e| format!("Errore di rete MyMemory: {e}"))?;

        let status = resp.status();
        let body_text = resp
            .text()
            .await
            .map_err(|e| format!("Lettura risposta MyMemory fallita: {e}"))?;

        if !status.is_success() {
            return Err(format!("MyMemory ha risposto HTTP {status}."));
        }

        let json: serde_json::Value = serde_json::from_str(&body_text)
            .map_err(|e| format!("Risposta JSON MyMemory non valida: {e}"))?;

        if json
            .get("quotaFinished")
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
        {
            return Err(
                "Quota giornaliera gratuita di MyMemory esaurita (aggiungi una email in Impostazioni o passa a DeepL)."
                    .to_string(),
            );
        }

        let resp_status = json
            .get("responseStatus")
            .and_then(|v| {
                v.as_u64()
                    .or_else(|| v.as_str().and_then(|s| s.trim().parse::<u64>().ok()))
            })
            .unwrap_or(200);
        if resp_status != 200 {
            let details = json
                .get("responseDetails")
                .and_then(|v| v.as_str())
                .unwrap_or("errore sconosciuto");
            return Err(format!("MyMemory errore {resp_status}: {details}"));
        }

        let piece = json
            .get("responseData")
            .and_then(|rd| rd.get("translatedText"))
            .and_then(|v| v.as_str())
            .ok_or_else(|| "Traduzione assente nella risposta MyMemory.".to_string())?;

        translated_parts.push(decode_html_entities(piece));
    }

    let warning = if source_lang == "auto" {
        Some(format!(
            "Lingua sorgente non chiara: usato {src_up} come ipotesi iniziale.",
            src_up = src.to_ascii_uppercase()
        ))
    } else {
        None
    };
    Ok((translated_parts.join("\n"), warning))
}

async fn translate_via_deepl(
    text: &str,
    source_lang: &str,
    target_lang: &str,
    api_key: &str,
) -> Result<(String, Option<String>), String> {
    let key = api_key.trim();
    if key.is_empty() {
        return Err(
            "Chiave API DeepL mancante. Configurala in Impostazioni → Traduttore.".to_string(),
        );
    }
    let endpoint = if is_deepl_free_key(key) {
        DEEPL_FREE_API_URL
    } else {
        DEEPL_PRO_API_URL
    };

    let mut body = serde_json::Map::new();
    body.insert(
        "text".to_string(),
        serde_json::Value::Array(vec![serde_json::Value::String(text.to_string())]),
    );
    body.insert(
        "target_lang".to_string(),
        serde_json::Value::String(map_deepl_target_lang(target_lang)),
    );
    if let Some(src) = map_deepl_source_lang(source_lang) {
        body.insert("source_lang".to_string(), serde_json::Value::String(src));
    }

    let resp = shared_http_client()
        .post(endpoint)
        .header("Authorization", format!("DeepL-Auth-Key {key}"))
        .json(&serde_json::Value::Object(body))
        .send()
        .await
        .map_err(|e| format!("Errore di rete DeepL: {e}"))?;

    let status = resp.status();
    if status.as_u16() == 403 {
        return Err("Chiave API DeepL non valida o non autorizzata (HTTP 403).".to_string());
    }
    if status.as_u16() == 456 {
        return Err("Quota mensile caratteri DeepL esaurita (HTTP 456).".to_string());
    }
    if status.as_u16() == 429 {
        return Err(
            "Troppe richieste verso DeepL: attendi qualche secondo (HTTP 429).".to_string(),
        );
    }

    let body_text = resp
        .text()
        .await
        .map_err(|e| format!("Lettura risposta DeepL fallita: {e}"))?;
    if !status.is_success() {
        return Err(format!("DeepL ha risposto HTTP {status}."));
    }

    let json: serde_json::Value = serde_json::from_str(&body_text)
        .map_err(|e| format!("Risposta JSON DeepL non valida: {e}"))?;
    let first = json
        .get("translations")
        .and_then(|v| v.as_array())
        .and_then(|arr| arr.first())
        .ok_or_else(|| "Traduzione assente nella risposta DeepL.".to_string())?;

    let translated = first
        .get("text")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "Campo testo mancante nella risposta DeepL.".to_string())?
        .to_string();
    let detected = first
        .get("detected_source_language")
        .and_then(|v| v.as_str())
        .map(normalize_lang_code)
        .filter(|c| c != "auto");

    Ok((translated, detected))
}

#[tauri::command]
pub fn get_translator_config_status(state: State<'_, TranslatorState>) -> TranslatorConfigStatus {
    let cfg = state.config.lock().map(|g| g.clone()).unwrap_or_default();
    build_config_status(&cfg)
}

#[tauri::command]
pub fn save_translator_deepl_key(
    api_key: String,
    state: State<'_, TranslatorState>,
) -> Result<TranslatorConfigStatus, String> {
    let cleaned = api_key.trim().to_string();
    if cleaned.len() > 256 || cleaned.contains(['\r', '\n', '\0']) {
        return Err("Formato chiave DeepL non valido.".to_string());
    }
    let next = {
        let mut cfg = state
            .config
            .lock()
            .map_err(|_| "Impossibile accedere alla configurazione.".to_string())?;
        cfg.deepl_api_key = cleaned;
        persist_config(&state.config_path, &cfg);
        cfg.clone()
    };
    if let Ok(mut cache) = state.cache.lock() {
        cache.clear();
    }
    Ok(build_config_status(&next))
}

#[tauri::command]
pub fn save_translator_mymemory_email(
    email: String,
    state: State<'_, TranslatorState>,
) -> Result<TranslatorConfigStatus, String> {
    let cleaned = email.trim().to_string();
    if !cleaned.is_empty() && (!cleaned.contains('@') || cleaned.len() > 160) {
        return Err("Inserisci un indirizzo email valido (o lascia vuoto).".to_string());
    }
    let next = {
        let mut cfg = state
            .config
            .lock()
            .map_err(|_| "Impossibile accedere alla configurazione.".to_string())?;
        cfg.mymemory_email = cleaned;
        persist_config(&state.config_path, &cfg);
        cfg.clone()
    };
    Ok(build_config_status(&next))
}

#[tauri::command]
pub fn detect_translator_language(text: String) -> DetectLangResult {
    let (code, confidence) = detect_language_offline(&text);
    DetectLangResult { code, confidence }
}

#[tauri::command]
pub async fn translate_text(
    req: TranslateRequest,
    state: State<'_, TranslatorState>,
) -> Result<TranslateResult, String> {
    let trimmed = req.text.trim();
    if trimmed.is_empty() {
        return Err("Inserisci del testo da tradurre.".to_string());
    }
    if trimmed.chars().count() > MAX_TRANSLATE_CHARS {
        return Err(format!(
            "Testo troppo lungo (limite {MAX_TRANSLATE_CHARS} caratteri)."
        ));
    }

    let cfg = state.config.lock().map(|g| g.clone()).unwrap_or_default();
    let requested_engine = req
        .engine
        .as_deref()
        .unwrap_or("mymemory")
        .trim()
        .to_ascii_lowercase();
    let use_deepl = requested_engine == "deepl";

    let (offline_det, _) = if req.source_lang.trim().eq_ignore_ascii_case("auto") {
        detect_language_offline(trimmed)
    } else {
        (None, 0.0)
    };

    let (norm_source, effective_target, auto_flipped) = resolve_effective_pair(
        &req.source_lang,
        &req.target_lang,
        req.fallback_target_lang.as_deref(),
        offline_det.as_deref(),
        req.auto_flip,
    );

    let effective_source_for_cache = if norm_source == "auto" {
        offline_det.clone().unwrap_or_else(|| "auto".to_string())
    } else {
        norm_source.clone()
    };
    let engine_id = if use_deepl { "deepl" } else { "mymemory" };
    let cache_key =
        format!("{engine_id}|{effective_source_for_cache}|{effective_target}|{trimmed}");
    if let Ok(cache) = state.cache.lock() {
        if let Some(hit) = cache.get(&cache_key) {
            let mut res = hit.clone();
            res.from_cache = true;
            return Ok(res);
        }
    }

    let result = if use_deepl {
        let src_for_deepl = if norm_source == "auto" {
            "auto"
        } else {
            &norm_source
        };
        let (translated_text, deepl_det) = translate_via_deepl(
            trimmed,
            src_for_deepl,
            &effective_target,
            &cfg.deepl_api_key,
        )
        .await?;
        let final_det = deepl_det.or_else(|| offline_det.clone());
        let final_src = final_det.clone().unwrap_or_else(|| norm_source.clone());
        TranslateResult {
            translated_text,
            detected_source_lang: final_det,
            effective_source_lang: final_src,
            effective_target_lang: effective_target.clone(),
            auto_flipped,
            engine_used: "deepl".to_string(),
            from_cache: false,
            warning: None,
        }
    } else {
        let src_for_mm = if norm_source == "auto" {
            offline_det.as_deref().unwrap_or("auto")
        } else {
            norm_source.as_str()
        };
        if src_for_mm != "auto" && src_for_mm == effective_target {
            TranslateResult {
                translated_text: trimmed.to_string(),
                detected_source_lang: offline_det.clone(),
                effective_source_lang: src_for_mm.to_string(),
                effective_target_lang: effective_target.clone(),
                auto_flipped,
                engine_used: "mymemory".to_string(),
                from_cache: false,
                warning: None,
            }
        } else {
            let (translated_text, warning) =
                translate_via_mymemory(trimmed, src_for_mm, &effective_target, &cfg.mymemory_email)
                    .await?;
            let final_src = if src_for_mm == "auto" {
                offline_det.clone().unwrap_or_else(|| "auto".to_string())
            } else {
                src_for_mm.to_string()
            };
            TranslateResult {
                translated_text,
                detected_source_lang: offline_det.clone(),
                effective_source_lang: final_src,
                effective_target_lang: effective_target.clone(),
                auto_flipped,
                engine_used: "mymemory".to_string(),
                from_cache: false,
                warning,
            }
        }
    };

    if let Ok(mut cache) = state.cache.lock() {
        if cache.len() >= MAX_CACHE_ENTRIES {
            cache.clear();
        }
        cache.insert(cache_key, result.clone());
    }

    Ok(result)
}

#[tauri::command]
pub async fn copy_translation_to_clipboard(text: String) -> Result<(), String> {
    let trimmed = text.trim().to_string();
    if trimmed.is_empty() {
        return Err("Nessuna traduzione da copiare.".to_string());
    }
    tokio::task::spawn_blocking(move || super::clipboard::copy_text_to_clipboard(&trimmed))
        .await
        .map_err(|e| format!("Errore thread appunti: {e}"))?
}

#[tauri::command]
pub fn trigger_voice_dictation() -> Result<(), String> {
    #[cfg(windows)]
    {
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
            KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_LWIN,
        };

        const VK_H_CODE: VIRTUAL_KEY = VIRTUAL_KEY(0x48);

        let make_key = |vk: VIRTUAL_KEY, flags: KEYBD_EVENT_FLAGS| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: flags,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };

        // Attende un breve istante affinché WebView2 consolidi il focus sulla textarea prima di Win+H
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(90));
            unsafe {
                let down = [
                    make_key(VK_LWIN, KEYBD_EVENT_FLAGS(0)),
                    make_key(VK_H_CODE, KEYBD_EVENT_FLAGS(0)),
                ];
                let _ = SendInput(&down, std::mem::size_of::<INPUT>() as i32);
                std::thread::sleep(std::time::Duration::from_millis(25));
                let up = [
                    make_key(VK_H_CODE, KEYEVENTF_KEYUP),
                    make_key(VK_LWIN, KEYEVENTF_KEYUP),
                ];
                let _ = SendInput(&up, std::mem::size_of::<INPUT>() as i32);
            }
        });
        Ok(())
    }
    #[cfg(not(windows))]
    {
        Err("Dettatura vocale Win+H disponibile solo su Windows 10/11.".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_scripts_and_common_latin_languages_offline() {
        assert_eq!(
            detect_language_offline("こんにちは世界").0.as_deref(),
            Some("ja")
        );
        assert_eq!(
            detect_language_offline("안녕하세요 반갑습니다")
                .0
                .as_deref(),
            Some("ko")
        );
        assert_eq!(detect_language_offline("你好世界").0.as_deref(), Some("zh"));
        assert_eq!(
            detect_language_offline("Привет, как дела сегодня")
                .0
                .as_deref(),
            Some("ru")
        );
        assert_eq!(
            detect_language_offline("Привіт, як справи").0.as_deref(),
            Some("uk")
        );
        assert_eq!(
            detect_language_offline("Καλημέρα φίλε").0.as_deref(),
            Some("el")
        );
        assert_eq!(
            detect_language_offline("مرحبا بالعالم").0.as_deref(),
            Some("ar")
        );

        assert_eq!(
            detect_language_offline(
                "Let's move the product review to Thursday morning so the whole team can join."
            )
            .0
            .as_deref(),
            Some("en")
        );
        assert_eq!(
            detect_language_offline(
                "Ciao, vorrei sapere come posso aggiornare questo progetto domani."
            )
            .0
            .as_deref(),
            Some("it")
        );
        assert_eq!(
            detect_language_offline(
                "Lassen Sie uns die Produktbewertung auf Donnerstagmorgen verschieben."
            )
            .0
            .as_deref(),
            Some("de")
        );
        assert_eq!(
            detect_language_offline("Bonjour, merci beaucoup pour votre réponse très rapide.")
                .0
                .as_deref(),
            Some("fr")
        );
        assert_eq!(detect_language_offline("ok").0, None);
    }

    #[test]
    fn chunks_long_text_within_mymemory_limit() {
        let short = "Breve frase di test.";
        assert_eq!(chunk_text_for_mymemory(short, 450), vec![short.to_string()]);

        let long = (0..120)
            .map(|i| format!("parola{i}"))
            .collect::<Vec<_>>()
            .join(" ");
        let parts = chunk_text_for_mymemory(&long, 120);
        assert!(parts.len() > 2);
        assert!(parts.iter().all(|p| p.chars().count() <= 120));
        assert_eq!(parts.join(" "), long);
    }

    #[test]
    fn decodes_html_entities_cleanly() {
        assert_eq!(
            decode_html_entities("Don&#39;t stop &amp; keep &quot;moving&quot; &lt;now&gt;"),
            "Don't stop & keep \"moving\" <now>"
        );
    }

    #[test]
    fn maps_deepl_codes_and_key_tiers() {
        assert!(is_deepl_free_key("abc123:fx"));
        assert!(is_deepl_free_key("abc123:FX"));
        assert!(!is_deepl_free_key("abc123-pro"));
        assert_eq!(map_deepl_target_lang("en"), "EN-US");
        assert_eq!(map_deepl_target_lang("pt"), "PT-PT");
        assert_eq!(map_deepl_target_lang("zh"), "ZH-HANS");
        assert_eq!(map_deepl_target_lang("it"), "IT");
        assert_eq!(map_deepl_source_lang("auto"), None);
        assert_eq!(map_deepl_source_lang("de").as_deref(), Some("DE"));
    }

    #[test]
    fn masks_api_keys_without_exposing_secret() {
        assert_eq!(mask_api_key(""), "");
        assert_eq!(mask_api_key("short"), "••••••••");
        assert_eq!(mask_api_key("12345678-aaaa-bbbb-cccc:fx"), "••••ccc:fx");
    }

    #[test]
    fn resolves_auto_flip_when_source_matches_target() {
        let (src, tgt, flipped) =
            resolve_effective_pair("auto", "it", Some("en"), Some("it"), true);
        assert_eq!(src, "auto");
        assert_eq!(tgt, "en");
        assert!(flipped);

        let (_, tgt2, flipped2) =
            resolve_effective_pair("auto", "it", Some("en"), Some("it"), false);
        assert_eq!(tgt2, "it");
        assert!(!flipped2);

        let (_, tgt3, flipped3) =
            resolve_effective_pair("auto", "it", Some("en"), Some("de"), true);
        assert_eq!(tgt3, "it");
        assert!(!flipped3);
    }
}
