use super::lyrics::{fetch_lyrics_once_checked, LyricsPayload};
use chrono::Utc;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::fmt::Write as _;
use std::fs;
use std::io::Read;
use std::net::IpAddr;
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use url::Url;

const TVITALIA_REPO: &str = "maginetweb-arch/TVITALIA";
const CACHE_FILENAME: &str = "tvitalia_icons_cache.json";
const RADIOBROWSER_CACHE_FILENAME: &str = "radiobrowser_catalog_cache.json";
const RADIOBROWSER_CACHE_TTL_SECS: i64 = 48 * 60 * 60;
const RADIO_BROWSER_MIRRORS: &[&str] = &[
    "https://de1.api.radio-browser.info",
    "https://nl1.api.radio-browser.info",
    "https://at1.api.radio-browser.info",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TvItaliaIconEntry {
    pub name: String,
    pub path: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TvItaliaIconsCache {
    pub repo: String,
    pub branch: String,
    pub updated_at_unix: i64,
    pub icons: Vec<TvItaliaIconEntry>,
    pub last_error: Option<String>,
}

impl Default for TvItaliaIconsCache {
    fn default() -> Self {
        Self {
            repo: TVITALIA_REPO.to_string(),
            branch: "HEAD".to_string(),
            updated_at_unix: 0,
            icons: Vec::new(),
            last_error: None,
        }
    }
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RadioStreamQuery {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub aliases: Vec<String>,
    #[serde(default)]
    pub exclude_urls: Vec<String>,
    #[serde(default)]
    pub https_only: bool,
    #[serde(default = "default_true")]
    pub allow_live_search: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RadioStreamMatch {
    pub station_id: String,
    pub name: String,
    pub url_resolved: String,
    pub fallback_urls: Vec<String>,
    pub codec: String,
    pub bitrate: u32,
}

#[derive(Deserialize)]
struct GitHubRepoInfo {
    default_branch: Option<String>,
}

#[derive(Deserialize)]
struct GitHubTreeNode {
    path: String,
    #[serde(rename = "type")]
    node_type: String,
}

#[derive(Deserialize)]
struct GitHubTreeResponse {
    tree: Vec<GitHubTreeNode>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct RadioBrowserStation {
    name: Option<String>,
    url_resolved: Option<String>,
    url: Option<String>,
    codec: Option<String>,
    bitrate: Option<u32>,
    hls: Option<serde_json::Value>,
    votes: Option<i64>,
    lastcheckok: Option<serde_json::Value>,
    clickcount: Option<i64>,
    #[serde(default)]
    countrycode: Option<String>,
    #[serde(default)]
    favicon: Option<String>,
    #[serde(default)]
    tags: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct RadioBrowserCatalogCache {
    updated_at_unix: i64,
    mirror: String,
    stations: Vec<RadioBrowserStation>,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct RadioBrowserCatalogCacheInfo {
    pub updated_at_unix: i64,
    pub mirror: String,
    pub station_count: usize,
    pub is_fresh: bool,
    pub ttl_hours: u32,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RadioBrowserCatalogItem {
    pub name: String,
    pub stream_url: String,
    pub codec: String,
    pub bitrate: u32,
    pub is_hls: bool,
    pub country_code: String,
    pub favicon: Option<String>,
    pub tags: String,
    pub votes: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RadioBrowserSearchPayload {
    pub cache: RadioBrowserCatalogCacheInfo,
    pub items: Vec<RadioBrowserCatalogItem>,
    pub used_live_query: bool,
}

fn cache_file_path(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&dir);
    dir.join(CACHE_FILENAME)
}

fn radiobrowser_cache_path(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&dir);
    dir.join(RADIOBROWSER_CACHE_FILENAME)
}

fn is_catalog_cache_fresh(updated_at_unix: i64, now_unix: i64, ttl_secs: i64) -> bool {
    updated_at_unix > 0 && ttl_secs > 0 && now_unix.saturating_sub(updated_at_unix) < ttl_secs
}

fn build_catalog_cache_info(
    cache: &RadioBrowserCatalogCache,
    now_unix: i64,
) -> RadioBrowserCatalogCacheInfo {
    RadioBrowserCatalogCacheInfo {
        updated_at_unix: cache.updated_at_unix,
        mirror: cache.mirror.clone(),
        station_count: cache.stations.len(),
        is_fresh: !cache.stations.is_empty()
            && is_catalog_cache_fresh(cache.updated_at_unix, now_unix, RADIOBROWSER_CACHE_TTL_SECS),
        ttl_hours: (RADIOBROWSER_CACHE_TTL_SECS / 3600) as u32,
    }
}

fn load_radiobrowser_cache(app: &AppHandle) -> RadioBrowserCatalogCache {
    let path = radiobrowser_cache_path(app);
    fs::read_to_string(&path)
        .ok()
        .and_then(|raw| serde_json::from_str::<RadioBrowserCatalogCache>(&raw).ok())
        .unwrap_or_default()
}

fn save_radiobrowser_cache(app: &AppHandle, cache: &RadioBrowserCatalogCache) {
    let path = radiobrowser_cache_path(app);
    if let Ok(json) = serde_json::to_string(cache) {
        let _ = fs::write(path, json);
    }
}

fn percent_encode_path(path: &str) -> String {
    path.split('/')
        .map(|seg| {
            let mut out = String::with_capacity(seg.len());
            for b in seg.bytes() {
                let unreserved =
                    b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~');
                if unreserved {
                    out.push(b as char);
                } else {
                    let _ = write!(out, "%{b:02X}");
                }
            }
            out
        })
        .collect::<Vec<_>>()
        .join("/")
}

fn is_supported_icon_file(path: &str) -> bool {
    let low = path.to_ascii_lowercase();
    low.ends_with(".png")
        || low.ends_with(".svg")
        || low.ends_with(".jpg")
        || low.ends_with(".jpeg")
        || low.ends_with(".webp")
        || low.ends_with(".ico")
}

fn normalize_match_token(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .flat_map(|c| c.to_lowercase())
        .collect()
}

fn build_http_client(_timeout_secs: u64) -> reqwest::Client {
    crate::http_client::shared_http_client().clone()
}

#[tauri::command]
pub fn get_tvitalia_icons_cache(app: AppHandle) -> TvItaliaIconsCache {
    let path = cache_file_path(&app);
    fs::read_to_string(&path)
        .ok()
        .and_then(|raw| serde_json::from_str::<TvItaliaIconsCache>(&raw).ok())
        .unwrap_or_default()
}

#[tauri::command]
pub async fn sync_tvitalia_icons(app: AppHandle) -> Result<TvItaliaIconsCache, String> {
    let client = build_http_client(12);

    // 1. Determina il branch predefinito del repository (fallback su "HEAD")
    let repo_url = format!("https://api.github.com/repos/{TVITALIA_REPO}");
    let mut branch = "HEAD".to_string();
    if let Ok(resp) = client
        .get(&repo_url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(info) = resp.json::<GitHubRepoInfo>().await {
                if let Some(def) = info.default_branch.filter(|s| !s.trim().is_empty()) {
                    branch = def;
                }
            }
        }
    }

    // 2. Scarica l'albero ricorsivo del repository
    let tree_url =
        format!("https://api.github.com/repos/{TVITALIA_REPO}/git/trees/{branch}?recursive=1");
    let resp = client
        .get(&tree_url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Impossibile contattare GitHub per {TVITALIA_REPO}: {e}"))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let err_msg = if status.as_u16() == 403 || status.as_u16() == 429 {
            "Limite richieste GitHub API raggiunto temporaneamente. Riprova tra qualche minuto."
                .to_string()
        } else if status.as_u16() == 404 {
            format!("Repository {TVITALIA_REPO} non trovato o non pubblico (HTTP 404).")
        } else {
            format!("Risposta GitHub non valida (HTTP {status}).")
        };
        return Err(err_msg);
    }

    let tree_resp = resp
        .json::<GitHubTreeResponse>()
        .await
        .map_err(|e| format!("Errore lettura elenco file {TVITALIA_REPO}: {e}"))?;

    let mut icons: Vec<TvItaliaIconEntry> = tree_resp
        .tree
        .into_iter()
        .filter(|n| n.node_type == "blob" && is_supported_icon_file(&n.path))
        .map(|n| {
            let file_name = n.path.rsplit('/').next().unwrap_or(&n.path).to_string();
            let encoded = percent_encode_path(&n.path);
            let raw_url =
                format!("https://raw.githubusercontent.com/{TVITALIA_REPO}/{branch}/{encoded}");
            TvItaliaIconEntry {
                name: file_name,
                path: n.path,
                url: raw_url,
            }
        })
        .collect();

    icons.sort_by_key(|a| a.path.to_lowercase());

    let cache = TvItaliaIconsCache {
        repo: TVITALIA_REPO.to_string(),
        branch,
        updated_at_unix: Utc::now().timestamp(),
        icons,
        last_error: None,
    };

    let path = cache_file_path(&app);
    if let Ok(json) = serde_json::to_string_pretty(&cache) {
        let _ = fs::write(path, json);
    }

    Ok(cache)
}

fn is_legacy_playlist_url(url: &str) -> bool {
    let low_url = url.to_ascii_lowercase();
    low_url.contains(".pls") || low_url.ends_with(".asx") || low_url.contains(".asx?")
}

fn is_hls_stream(hls: &Option<serde_json::Value>, url: &str) -> bool {
    let low_url = url.to_ascii_lowercase();
    if low_url.contains(".m3u8") {
        return true;
    }
    match hls {
        Some(serde_json::Value::Number(n)) => n.as_u64() == Some(1),
        Some(serde_json::Value::String(s)) => s.trim() == "1",
        Some(serde_json::Value::Bool(b)) => *b,
        _ => false,
    }
}

fn parse_optional_bool_flag(flag: &Option<serde_json::Value>) -> Option<bool> {
    match flag {
        Some(serde_json::Value::Number(n)) => Some(n.as_u64() == Some(1)),
        Some(serde_json::Value::String(s)) => {
            let t = s.trim();
            if t == "1" || t.eq_ignore_ascii_case("true") {
                Some(true)
            } else if t == "0" || t.eq_ignore_ascii_case("false") {
                Some(false)
            } else {
                None
            }
        }
        Some(serde_json::Value::Bool(b)) => Some(*b),
        _ => None,
    }
}

fn push_unique_string(vec: &mut Vec<String>, val: String) {
    if !val.is_empty() && !vec.iter().any(|existing| existing == &val) {
        vec.push(val);
    }
}

fn expand_query_norms(name: &str, aliases: &[String]) -> Vec<String> {
    let mut norms = Vec::new();
    let mut seed = vec![normalize_match_token(name)];
    for alias in aliases {
        seed.push(normalize_match_token(alias));
    }

    for token in seed {
        if token.is_empty() {
            continue;
        }
        push_unique_string(&mut norms, token.clone());
        // Tolleranza errore di battitura frequente "Radio M20" (zero) <-> "m2o" (lettera o)
        if token.contains("m20") {
            let fixed = token.replace("m20", "m2o");
            push_unique_string(&mut norms, fixed.clone());
            if let Some(stripped) = fixed.strip_prefix("radio").filter(|s| s.len() >= 3) {
                push_unique_string(&mut norms, stripped.to_string());
            }
        } else if token.contains("m2o") {
            let no_radio = token.replace("radio", "");
            if no_radio.len() >= 3 {
                push_unique_string(&mut norms, no_radio.clone());
                push_unique_string(&mut norms, format!("radio{no_radio}"));
            }
        }
    }
    norms
}

fn build_targeted_search_terms(name: &str, aliases: &[String]) -> Vec<String> {
    let mut terms: Vec<String> = Vec::new();
    let norm_name = normalize_match_token(name);
    if norm_name.contains("m20") {
        push_unique_string(&mut terms, "m2o".to_string());
    }
    let trimmed_name = name.trim();
    if !trimmed_name.is_empty() {
        push_unique_string(&mut terms, trimmed_name.to_string());
    }
    if let Some(first_alias) = aliases
        .iter()
        .map(|a| a.trim())
        .find(|a| a.len() >= 3 && !a.eq_ignore_ascii_case(trimmed_name))
    {
        let clean = if normalize_match_token(first_alias).contains("m20") {
            "m2o".to_string()
        } else {
            first_alias.to_string()
        };
        push_unique_string(&mut terms, clean);
    }
    terms.truncate(2);
    terms
}

struct ScoredCandidateUrl {
    score: i32,
    name: String,
    url: String,
    codec: String,
    bitrate: u32,
}

fn score_name_against_terms(terms: &[String], target_raw: &str, raw_name: &str) -> i32 {
    let cand_norm = normalize_match_token(raw_name);
    if cand_norm.is_empty() {
        return -1000;
    }

    let mut best_name_score = -1000i32;
    for target_norm in terms {
        let s = if cand_norm == *target_norm {
            300
        } else if cand_norm.starts_with(target_norm) {
            let extra = (cand_norm.len().saturating_sub(target_norm.len()) as i32).min(40);
            190 - extra * 2
        } else if cand_norm.contains(target_norm) {
            let extra = (cand_norm.len().saturating_sub(target_norm.len()) as i32).min(50);
            130 - extra
        } else {
            let t_no_radio = target_norm.replace("radio", "");
            let c_no_radio = cand_norm.replace("radio", "");
            if t_no_radio.len() >= 3 && c_no_radio == t_no_radio {
                220
            } else if t_no_radio.len() >= 3 && c_no_radio.contains(&t_no_radio) {
                90
            } else {
                -1000
            }
        };
        if s > best_name_score {
            best_name_score = s;
        }
    }

    if best_name_score < 0 {
        return -1000;
    }

    let t_low = target_raw.to_ascii_lowercase();
    let c_low = raw_name.to_ascii_lowercase();
    if t_low.contains("rai") && !c_low.contains("rai") {
        best_name_score -= 120;
    }

    best_name_score
}

fn is_https_stream_url(url: &str) -> bool {
    url.trim().to_ascii_lowercase().starts_with("https://")
}

fn collect_candidate_urls(
    list: &[RadioBrowserStation],
    terms: &[String],
    target_raw: &str,
    min_score: i32,
    exclude_lower: &[String],
    https_only: bool,
    out: &mut Vec<ScoredCandidateUrl>,
) {
    for cand in list {
        let Some(raw_name) = cand.name.as_deref() else {
            continue;
        };
        let name_score = score_name_against_terms(terms, target_raw, raw_name);
        if name_score < 0 {
            continue;
        }

        let mut base_score = name_score;
        let codec = cand.codec.as_deref().unwrap_or("").to_ascii_uppercase();
        if codec.contains("MP3") {
            base_score += 25;
        } else if codec.contains("AAC") {
            base_score += 20;
        } else if codec.contains("OGG") {
            base_score += 10;
        }

        match parse_optional_bool_flag(&cand.lastcheckok) {
            Some(true) => base_score += 45,
            Some(false) => base_score -= 100,
            None => {}
        }

        let votes = cand.votes.unwrap_or(0).clamp(0, 500) as i32;
        base_score += (votes / 10).min(35);

        let clicks = cand.clickcount.unwrap_or(0).clamp(0, 1000) as i32;
        base_score += (clicks / 50).min(20);

        let bitrate = cand.bitrate.unwrap_or(0);
        if (64..=320).contains(&bitrate) {
            base_score += 10;
        }

        let mut raw_urls: Vec<(String, i32)> = Vec::new();
        if let Some(u) = cand.url_resolved.as_deref().map(str::trim).filter(|s| {
            let low = s.to_ascii_lowercase();
            low.starts_with("http://") || low.starts_with("https://")
        }) {
            raw_urls.push((u.to_string(), 0));
        }
        if let Some(u) = cand
            .url
            .as_deref()
            .map(str::trim)
            .filter(|s| {
                let low = s.to_ascii_lowercase();
                low.starts_with("http://") || low.starts_with("https://")
            })
            .filter(|s| !raw_urls.iter().any(|(ex, _)| ex.eq_ignore_ascii_case(s)))
        {
            raw_urls.push((u.to_string(), -15));
        }

        for (stream, url_penalty) in raw_urls {
            if is_legacy_playlist_url(&stream) {
                continue;
            }
            if https_only && !is_https_stream_url(&stream) {
                continue;
            }
            let low_stream = stream.to_ascii_lowercase();
            if exclude_lower.iter().any(|ex| ex == &low_stream) {
                continue;
            }

            let mut score = base_score + url_penalty;
            // Manteniamo gli stream HLS (.m3u8): preferiamo solo leggermente MP3/AAC diretti (supporto ICY)
            if is_hls_stream(&cand.hls, &stream) {
                score -= 15;
            }
            if stream.starts_with("https://") {
                score += 20;
            }

            if score >= min_score {
                out.push(ScoredCandidateUrl {
                    score,
                    name: raw_name.to_string(),
                    url: stream,
                    codec: cand.codec.clone().unwrap_or_default(),
                    bitrate,
                });
            }
        }
    }
}

async fn query_radio_browser_by_name(
    client: &reqwest::Client,
    mirror: &str,
    search_term: &str,
    italy_only: bool,
) -> Vec<RadioBrowserStation> {
    let url = format!("{mirror}/json/stations/search");
    let mut params: Vec<(&str, &str)> = vec![
        ("name", search_term),
        ("hidebroken", "true"),
        ("order", "votes"),
        ("reverse", "true"),
        ("limit", "25"),
    ];
    if italy_only {
        params.push(("countrycode", "IT"));
    }

    match client.get(&url).query(&params).send().await {
        Ok(resp) if resp.status().is_success() => resp
            .json::<Vec<RadioBrowserStation>>()
            .await
            .unwrap_or_default(),
        _ => Vec::new(),
    }
}

fn count_unique_urls(candidates: &[ScoredCandidateUrl]) -> usize {
    let mut seen: Vec<String> = Vec::new();
    for c in candidates {
        let low = c.url.to_ascii_lowercase();
        if !seen.iter().any(|s| s == &low) {
            seen.push(low);
        }
    }
    seen.len()
}

fn sanitize_catalog_favicon(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty() || trimmed.len() > 512 {
        return None;
    }
    if !(trimmed.starts_with("https://") || trimmed.starts_with("http://")) {
        return None;
    }
    if is_blocked_proxy_target(trimmed) {
        return None;
    }
    Some(trimmed.to_string())
}

fn pick_station_stream_url(station: &RadioBrowserStation) -> Option<String> {
    for raw in [station.url_resolved.as_deref(), station.url.as_deref()] {
        let Some(candidate) = raw.map(str::trim) else {
            continue;
        };
        if !(candidate.starts_with("http://") || candidate.starts_with("https://")) {
            continue;
        }
        if is_legacy_playlist_url(candidate) || is_blocked_proxy_target(candidate) {
            continue;
        }
        return Some(candidate.to_string());
    }
    None
}

fn to_catalog_item(station: &RadioBrowserStation) -> Option<RadioBrowserCatalogItem> {
    let name = station.name.as_deref()?.trim();
    if name.is_empty() {
        return None;
    }
    let stream_url = pick_station_stream_url(station)?;
    let codec = station
        .codec
        .as_deref()
        .unwrap_or("")
        .trim()
        .to_ascii_uppercase();
    let bitrate = station.bitrate.unwrap_or(0);
    let is_hls = is_hls_stream(&station.hls, &stream_url);
    let country_code = station
        .countrycode
        .as_deref()
        .unwrap_or("")
        .trim()
        .to_ascii_uppercase();
    let tags = station
        .tags
        .as_deref()
        .unwrap_or("")
        .split(',')
        .map(str::trim)
        .filter(|t| !t.is_empty())
        .take(3)
        .collect::<Vec<_>>()
        .join(" · ");

    Some(RadioBrowserCatalogItem {
        name: name.to_string(),
        stream_url,
        codec,
        bitrate,
        is_hls,
        country_code,
        favicon: sanitize_catalog_favicon(station.favicon.as_deref()),
        tags,
        votes: station.votes.unwrap_or(0).max(0),
    })
}

fn filter_and_rank_catalog_items(
    raw_list: &[RadioBrowserStation],
    query: &str,
    italy_only: bool,
    limit: usize,
) -> Vec<RadioBrowserCatalogItem> {
    let trimmed_q = query.trim();
    let low_q = trimmed_q.to_ascii_lowercase();
    let expanded_norms = if trimmed_q.is_empty() {
        Vec::new()
    } else {
        expand_query_norms(trimmed_q, &[])
    };

    let mut scored: Vec<(i32, RadioBrowserCatalogItem)> = Vec::new();
    for raw in raw_list {
        if italy_only {
            let cc = raw.countrycode.as_deref().unwrap_or("").trim();
            if !cc.is_empty() && !cc.eq_ignore_ascii_case("IT") {
                continue;
            }
        }
        let Some(item) = to_catalog_item(raw) else {
            continue;
        };

        let mut score = 0i32;
        if !low_q.is_empty() {
            let name_norm = normalize_match_token(&item.name);
            let name_low = item.name.to_ascii_lowercase();
            let tags_low = item.tags.to_ascii_lowercase();
            if name_low == low_q || expanded_norms.contains(&name_norm) {
                score += 320;
            } else if name_low.starts_with(&low_q) {
                score += 220;
            } else if name_low.contains(&low_q)
                || expanded_norms
                    .iter()
                    .any(|t| t.len() >= 2 && name_norm.contains(t))
            {
                score += 150;
            } else if tags_low.contains(&low_q) {
                score += 80;
            } else {
                continue;
            }
        }

        match parse_optional_bool_flag(&raw.lastcheckok) {
            Some(true) => score += 45,
            Some(false) => score -= 90,
            None => {}
        }
        if item.codec.contains("MP3") {
            score += 20;
        } else if item.codec.contains("AAC") {
            score += 16;
        } else if item.codec.contains("OGG") {
            score += 10;
        }
        if !item.is_hls {
            score += 12;
        }
        if item.stream_url.starts_with("https://") {
            score += 12;
        }
        score += ((item.votes.clamp(0, 1000)) / 20) as i32;

        scored.push((score, item));
    }

    scored.sort_by(|a, b| {
        b.0.cmp(&a.0)
            .then_with(|| b.1.votes.cmp(&a.1.votes))
            .then_with(|| {
                a.1.name
                    .to_ascii_lowercase()
                    .cmp(&b.1.name.to_ascii_lowercase())
            })
    });

    let mut seen_urls: Vec<String> = Vec::new();
    let mut out: Vec<RadioBrowserCatalogItem> = Vec::new();
    for (_, item) in scored {
        let low_url = item.stream_url.to_ascii_lowercase();
        if seen_urls.contains(&low_url) {
            continue;
        }
        seen_urls.push(low_url);
        out.push(item);
        if out.len() >= limit {
            break;
        }
    }
    out
}

fn resolve_active_mirror(preferred: &str) -> &'static str {
    RADIO_BROWSER_MIRRORS
        .iter()
        .copied()
        .find(|m| *m == preferred)
        .unwrap_or(RADIO_BROWSER_MIRRORS[0])
}

async fn fetch_italian_catalog_with_cache(
    app: &AppHandle,
    client: &reqwest::Client,
    force_refresh: bool,
) -> Result<(RadioBrowserCatalogCache, &'static str), String> {
    let now_unix = Utc::now().timestamp();
    let cached = load_radiobrowser_cache(app);

    if !force_refresh
        && !cached.stations.is_empty()
        && is_catalog_cache_fresh(
            cached.updated_at_unix,
            now_unix,
            RADIOBROWSER_CACHE_TTL_SECS,
        )
    {
        let mirror = resolve_active_mirror(&cached.mirror);
        return Ok((cached, mirror));
    }

    let mut last_err = String::new();
    for mirror in RADIO_BROWSER_MIRRORS {
        let url = format!(
            "{mirror}/json/stations/search?countrycode=IT&hidebroken=true&order=votes&reverse=true&limit=500"
        );
        match client.get(&url).send().await {
            Ok(resp) if resp.status().is_success() => {
                match resp.json::<Vec<RadioBrowserStation>>().await {
                    Ok(list) if !list.is_empty() => {
                        let fresh = RadioBrowserCatalogCache {
                            updated_at_unix: now_unix,
                            mirror: (*mirror).to_string(),
                            stations: list,
                        };
                        save_radiobrowser_cache(app, &fresh);
                        return Ok((fresh, *mirror));
                    }
                    Ok(_) => last_err = "Elenco vuoto ricevuto da Radio Browser.".to_string(),
                    Err(e) => last_err = format!("Errore parsing Radio Browser: {e}"),
                }
            }
            Ok(resp) => last_err = format!("HTTP {} da {mirror}", resp.status()),
            Err(e) => last_err = format!("Errore connessione a {mirror}: {e}"),
        }
    }

    // Se la rete fallisce ma abbiamo una cache scaduta non vuota, usala come fallback resiliente
    if !cached.stations.is_empty() {
        let mirror = resolve_active_mirror(&cached.mirror);
        return Ok((cached, mirror));
    }

    Err(format!(
        "Impossibile recuperare i flussi radio italiani ({last_err})"
    ))
}

#[tauri::command]
pub fn get_radiobrowser_catalog_cache(app: AppHandle) -> RadioBrowserCatalogCacheInfo {
    let cached = load_radiobrowser_cache(&app);
    build_catalog_cache_info(&cached, Utc::now().timestamp())
}

#[tauri::command]
pub async fn search_radio_browser_catalog(
    app: AppHandle,
    query: String,
    italy_only: Option<bool>,
    force_refresh: Option<bool>,
    limit: Option<usize>,
) -> Result<RadioBrowserSearchPayload, String> {
    let client = build_http_client(12);
    let only_it = italy_only.unwrap_or(true);
    let max_items = limit.unwrap_or(24).clamp(1, 50);
    let clean_query = query.trim().to_string();

    let (cache_data, active_mirror) =
        fetch_italian_catalog_with_cache(&app, &client, force_refresh.unwrap_or(false)).await?;
    let cache_info = build_catalog_cache_info(&cache_data, Utc::now().timestamp());

    let mut combined: Vec<RadioBrowserStation> = cache_data.stations.clone();
    let mut items = filter_and_rank_catalog_items(&combined, &clean_query, only_it, max_items);
    let mut used_live_query = false;

    let should_query_live = clean_query.len() >= 2 && (!only_it || items.len() < 8);
    if should_query_live {
        used_live_query = true;
        let search_terms = build_targeted_search_terms(&clean_query, &[]);
        for term in &search_terms {
            let live_hits =
                query_radio_browser_by_name(&client, active_mirror, term, only_it).await;
            combined.extend(live_hits);
        }
        items = filter_and_rank_catalog_items(&combined, &clean_query, only_it, max_items);
    }

    Ok(RadioBrowserSearchPayload {
        cache: cache_info,
        items,
        used_live_query,
    })
}

#[tauri::command]
pub async fn lookup_italian_radio_streams(
    app: AppHandle,
    stations: Vec<RadioStreamQuery>,
    force_refresh: Option<bool>,
) -> Result<Vec<RadioStreamMatch>, String> {
    if stations.is_empty() {
        return Ok(Vec::new());
    }

    let client = build_http_client(12);
    let (cache_data, mirror) =
        fetch_italian_catalog_with_cache(&app, &client, force_refresh.unwrap_or(false)).await?;
    let list = cache_data.stations;

    let mut matches: Vec<RadioStreamMatch> = Vec::new();
    for query in stations {
        let terms = expand_query_norms(&query.name, &query.aliases);
        if terms.is_empty() {
            continue;
        }
        let exclude_lower: Vec<String> = query
            .exclude_urls
            .iter()
            .map(|u| u.trim().to_ascii_lowercase())
            .filter(|u| !u.is_empty())
            .collect();

        let mut candidates: Vec<ScoredCandidateUrl> = Vec::new();
        collect_candidate_urls(
            &list,
            &terms,
            &query.name,
            90,
            &exclude_lower,
            query.https_only,
            &mut candidates,
        );

        // Se nel catalogo top-500 mancano flussi diretti (o ce ne sono pochi), cerca miratamente per nome/alias
        if query.allow_live_search && count_unique_urls(&candidates) < 3 {
            let search_terms = build_targeted_search_terms(&query.name, &query.aliases);
            for term in &search_terms {
                let extra = query_radio_browser_by_name(&client, mirror, term, true).await;
                collect_candidate_urls(
                    &extra,
                    &terms,
                    &query.name,
                    90,
                    &exclude_lower,
                    query.https_only,
                    &mut candidates,
                );
            }
            if candidates.is_empty() {
                for term in &search_terms {
                    let extra = query_radio_browser_by_name(&client, mirror, term, false).await;
                    collect_candidate_urls(
                        &extra,
                        &terms,
                        &query.name,
                        180,
                        &exclude_lower,
                        query.https_only,
                        &mut candidates,
                    );
                }
            }
        }

        candidates.sort_by_key(|c| std::cmp::Reverse(c.score));

        let mut deduped: Vec<ScoredCandidateUrl> = Vec::new();
        for c in candidates {
            let low = c.url.to_ascii_lowercase();
            if !deduped.iter().any(|ex| ex.url.eq_ignore_ascii_case(&low)) {
                deduped.push(c);
                if deduped.len() >= 6 {
                    break;
                }
            }
        }

        if let Some(first) = deduped.first() {
            let fallback_urls: Vec<String> =
                deduped.iter().skip(1).map(|c| c.url.clone()).collect();
            matches.push(RadioStreamMatch {
                station_id: query.id,
                name: first.name.clone(),
                url_resolved: first.url.clone(),
                fallback_urls,
                codec: first.codec.clone(),
                bitrate: first.bitrate,
            });
        }
    }

    Ok(matches)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RadioNowPlayingPayload {
    pub station_id: Option<String>,
    pub stream_url: String,
    pub raw_title: Option<String>,
    pub title: Option<String>,
    pub artist: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub album: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub duration_sec: Option<u64>,
    pub supports_icy: bool,
    pub icy_name: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RadioProxyUrls {
    pub stream_proxy_url: String,
    pub hls_proxy_url: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct RadioStreamHlsEvent {
    station_id: String,
    raw_url: String,
    final_url: String,
    hls_proxy_url: String,
}

struct RadioLyricsCache {
    map: HashMap<String, LyricsPayload>,
    order: VecDeque<String>,
}

fn radio_lyrics_cache() -> &'static Mutex<RadioLyricsCache> {
    static CACHE: OnceLock<Mutex<RadioLyricsCache>> = OnceLock::new();
    CACHE.get_or_init(|| {
        Mutex::new(RadioLyricsCache {
            map: HashMap::new(),
            order: VecDeque::new(),
        })
    })
}

fn decode_icy_bytes(bytes: &[u8]) -> String {
    let trimmed = match bytes.iter().position(|&b| b == 0) {
        Some(i) => &bytes[..i],
        None => bytes,
    };
    match std::str::from_utf8(trimmed) {
        Ok(s) => s.to_string(),
        Err(_) => trimmed.iter().map(|&b| b as char).collect(),
    }
}

fn decode_html_entities(input: &str) -> String {
    input
        .replace("&amp;", "&")
        .replace("&apos;", "'")
        .replace("&#39;", "'")
        .replace("&#039;", "'")
        .replace("&quot;", "\"")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&nbsp;", " ")
}

fn extract_icy_stream_title(meta_block: &str) -> Option<String> {
    let lower = meta_block.to_ascii_lowercase();
    let (quote_ch, start_idx) = lower
        .find("streamtitle='")
        .map(|idx| ('\'', idx + "streamtitle='".len()))
        .or_else(|| {
            lower
                .find("streamtitle=\"")
                .map(|idx| ('"', idx + "streamtitle=\"".len()))
        })?;
    let rest = &meta_block[start_idx..];

    // Cerca il terminatore "<quote>;" per non troncare apostrofi italiani/inglesi interni (es. L'estate, I'm)
    let term_semi = format!("{quote_ch};");
    let term_url = format!("{quote_ch}streamurl=");
    let rest_low = rest.to_ascii_lowercase();
    let end_idx = rest
        .find(&term_semi)
        .or_else(|| rest_low.find(&term_url))
        .or_else(|| rest.rfind(quote_ch))?;
    let raw = decode_html_entities(&rest[..end_idx]);
    let cleaned = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    if cleaned.is_empty() {
        None
    } else {
        Some(cleaned)
    }
}

fn is_non_song_slogan(raw: &str, station_name: &str) -> bool {
    let norm = normalize_match_token(raw);
    if norm.len() < 3 {
        return true;
    }

    let station_norm = normalize_match_token(station_name);
    if !station_norm.is_empty() && norm == station_norm {
        return true;
    }

    let low = raw.trim().to_ascii_lowercase();
    let exact_junk = [
        "on air",
        "in diretta",
        "diretta",
        "live",
        "streaming",
        "pubblicita",
        "pubblicità",
        "spot",
        "news",
        "meteo",
        "traffico",
        "gr1",
        "gr2",
        "gr3",
        "radiogiornale",
        "notiziario",
        "unknown",
        "sconosciuto",
        "untitled",
    ];
    if exact_junk.contains(&low.as_str()) {
        return true;
    }

    let slogan_markers = [
        "very normal people",
        "100% grandi successi",
        "la radio piu ascoltata",
        "la radio più ascoltata",
        "solo musica italiana",
        "one nation one station",
        "radio proud",
        "musica senza interruzioni",
        "ascoltaci in diretta",
        "fm_vrg",
        "fm_105",
        "radiomediaset",
    ];
    slogan_markers.iter().any(|m| low.contains(m))
}

fn maybe_soft_title_case(raw: &str) -> String {
    let alpha_chars: Vec<char> = raw.chars().filter(|c| c.is_alphabetic()).collect();
    if alpha_chars.len() < 6 {
        return raw.to_string();
    }
    let upper_count = alpha_chars.iter().filter(|c| c.is_uppercase()).count();
    if (upper_count as f64) / (alpha_chars.len() as f64) < 0.85 {
        return raw.to_string();
    }

    // Converte solo testi urlati in TUTTO MAIUSCOLO mantenendo acronimi corti come DJ, RMC, TV
    raw.split(' ')
        .map(|word| {
            let clean_len = word.chars().filter(|c| c.is_alphanumeric()).count();
            if clean_len <= 3
                && matches!(
                    word.to_ascii_uppercase().as_str(),
                    "DJ" | "RMC"
                        | "RDS"
                        | "RTL"
                        | "RAI"
                        | "TV"
                        | "FM"
                        | "UK"
                        | "USA"
                        | "II"
                        | "III"
                        | "IV"
                        | "OK"
                        | "AC"
                        | "DC"
                        | "VIP"
                )
            {
                return word.to_string();
            }
            let mut out = String::with_capacity(word.len());
            let mut cap_next = true;
            for ch in word.chars() {
                if ch.is_alphabetic() {
                    if cap_next {
                        for uc in ch.to_uppercase() {
                            out.push(uc);
                        }
                        cap_next = false;
                    } else {
                        for lc in ch.to_lowercase() {
                            out.push(lc);
                        }
                    }
                } else {
                    out.push(ch);
                    cap_next = ch == '\'' || ch == '-' || ch == '(' || ch == '[' || ch == '/';
                }
            }
            out
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn strip_now_playing_prefix(input: &str) -> &str {
    let low = input.to_ascii_lowercase();
    for prefix in [
        "now playing:",
        "in onda:",
        "on air:",
        "ora in onda:",
        "ascolti:",
    ] {
        if low.starts_with(prefix) && input.is_char_boundary(prefix.len()) {
            return input[prefix.len()..].trim();
        }
    }
    input
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ParsedRadioMeta {
    artist: String,
    title: String,
    album: Option<String>,
    duration_sec: Option<u64>,
}

fn looks_like_iso_timestamp(raw: &str) -> bool {
    raw.len() >= 16 && raw.contains('T') && raw.contains('-') && raw.contains(':')
}

fn parse_tilde_radio_metadata(stripped: &str, station_name: &str) -> Option<ParsedRadioMeta> {
    if !stripped.contains('~') {
        return None;
    }
    let parts: Vec<&str> = stripped.split('~').map(str::trim).collect();
    if parts.len() < 3 {
        return None;
    }

    let st_norm = normalize_match_token(station_name);
    let mut artist = parts[0].trim_matches('-').trim().to_string();
    let title = parts[1].trim_matches('-').trim().to_string();

    if !st_norm.is_empty() && normalize_match_token(&artist) == st_norm {
        artist.clear();
    }
    if title.is_empty() || is_non_song_slogan(&title, station_name) {
        return None;
    }
    let combined = if artist.is_empty() {
        title.clone()
    } else {
        format!("{artist} {title}")
    };
    if is_non_song_slogan(&combined, station_name) {
        return None;
    }

    // Formato UnitedRadio/Mediaset:
    // ARTIST~TITLE~ALBUM~YEAR~~DURATION_SEC~START_ISO~AIR_ISO~STATION
    let album = parts
        .get(2)
        .copied()
        .map(|s| s.trim_matches('-').trim())
        .filter(|s| {
            !s.is_empty()
                && !looks_like_iso_timestamp(s)
                && !s.chars().all(|c| c.is_ascii_digit())
                && (st_norm.is_empty() || normalize_match_token(s) != st_norm)
        })
        .map(maybe_soft_title_case);

    let parse_dur = |s: &str| -> Option<u64> {
        if s.is_empty() || !s.chars().all(|c| c.is_ascii_digit()) {
            return None;
        }
        let secs = s.parse::<u64>().ok()?;
        (20..=1800).contains(&secs).then_some(secs)
    };
    let duration_sec = parts
        .get(5)
        .copied()
        .and_then(parse_dur)
        .or_else(|| parts.iter().skip(2).copied().find_map(parse_dur));

    Some(ParsedRadioMeta {
        artist: if artist.is_empty() {
            String::new()
        } else {
            maybe_soft_title_case(&artist)
        },
        title: maybe_soft_title_case(&title),
        album,
        duration_sec,
    })
}

fn parse_radio_metadata(raw: &str, station_name: &str) -> Option<ParsedRadioMeta> {
    let stripped = strip_now_playing_prefix(raw.trim());
    if stripped.contains('~') && stripped.split('~').count() >= 3 {
        return parse_tilde_radio_metadata(stripped, station_name);
    }

    let normalized = stripped
        .replace(" – ", " - ")
        .replace(" — ", " - ")
        .replace(" | ", " - ")
        .replace(" ~ ", " - ");
    let trimmed = normalized.trim().trim_matches('-').trim();
    if is_non_song_slogan(trimmed, station_name) {
        return None;
    }

    let split_pair = trimmed.split_once(" - ").or_else(|| {
        trimmed.split_once(": ").filter(|(l, r)| {
            let l_trim = l.trim();
            !l_trim.is_empty()
                && !r.trim().is_empty()
                && !is_non_song_slogan(l_trim, station_name)
                && l_trim.len() <= 48
        })
    });

    if let Some((left, right)) = split_pair {
        let mut a = left.trim().trim_matches('-').trim().to_string();
        let mut t = right.trim().trim_matches('-').trim().to_string();

        // Rimuove eventuali prefissi/suffissi col nome della radio (es. "RDS - Artista - Titolo")
        let st_norm = normalize_match_token(station_name);
        if !st_norm.is_empty() && normalize_match_token(&a) == st_norm {
            if let Some((a2, t2)) = t.split_once(" - ") {
                a = a2.trim().to_string();
                t = t2.trim().to_string();
            } else {
                a.clear();
            }
        }
        if let Some((t_left, t_right)) = t.split_once(" - ") {
            if !st_norm.is_empty() && normalize_match_token(t_right) == st_norm {
                t = t_left.trim().to_string();
            }
        }

        if t.is_empty() {
            return None;
        }
        if is_non_song_slogan(&format!("{a} {t}"), station_name) {
            return None;
        }
        return Some(ParsedRadioMeta {
            artist: maybe_soft_title_case(&a),
            title: maybe_soft_title_case(&t),
            album: None,
            duration_sec: None,
        });
    }

    // Nessun separatore: se è solo una frase generica troppo lunga/corta evita falsi positivi
    if trimmed.len() >= 3 {
        Some(ParsedRadioMeta {
            artist: String::new(),
            title: maybe_soft_title_case(trimmed),
            album: None,
            duration_sec: None,
        })
    } else {
        None
    }
}

#[cfg(test)]
fn parse_radio_artist_and_title(raw: &str, station_name: &str) -> Option<(String, String)> {
    parse_radio_metadata(raw, station_name).map(|m| (m.artist, m.title))
}

#[tauri::command]
pub async fn fetch_radio_now_playing(
    stream_url: String,
    station_name: String,
) -> Result<RadioNowPlayingPayload, String> {
    let url = stream_url.trim().to_string();
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("URL stream radio non valido.".to_string());
    }

    let client = streaming_http_client();
    let mut resp = client
        .get(&url)
        .timeout(Duration::from_secs(5))
        .header("Icy-MetaData", "1")
        .header("Accept", "*/*")
        .header("Connection", "close")
        .send()
        .await
        .map_err(|e| format!("Errore lettura metadati stream: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("HTTP {} sul probe metadati stream", resp.status()));
    }

    let icy_name = resp
        .headers()
        .get("icy-name")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let metaint_opt = resp
        .headers()
        .get("icy-metaint")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.trim().parse::<usize>().ok())
        .filter(|&n| n > 0 && n <= 262_144);

    let Some(metaint) = metaint_opt else {
        return Ok(RadioNowPlayingPayload {
            station_id: None,
            stream_url: url,
            raw_title: None,
            title: None,
            artist: None,
            album: None,
            duration_sec: None,
            supports_icy: false,
            icy_name,
        });
    };

    // Parser streaming leggero: legge fino a 2 blocchi metadati (max 64 KB) e chiude subito la socket
    let mut audio_remaining = metaint;
    let mut meta_bytes_remaining: Option<usize> = None;
    let mut meta_buf: Vec<u8> = Vec::new();
    let mut total_read = 0usize;
    let mut blocks_checked = 0usize;
    let mut found_raw: Option<String> = None;

    let read_future = async {
        while let Ok(Some(chunk)) = resp.chunk().await {
            let mut offset = 0usize;
            total_read += chunk.len();

            while offset < chunk.len() {
                if let Some(rem_meta) = meta_bytes_remaining {
                    let take = rem_meta.min(chunk.len() - offset);
                    meta_buf.extend_from_slice(&chunk[offset..offset + take]);
                    offset += take;
                    let left = rem_meta - take;
                    if left == 0 {
                        blocks_checked += 1;
                        let meta_str = decode_icy_bytes(&meta_buf);
                        meta_buf.clear();
                        meta_bytes_remaining = None;
                        audio_remaining = metaint;

                        if let Some(st_title) = extract_icy_stream_title(&meta_str) {
                            found_raw = Some(st_title);
                            return;
                        }
                        if blocks_checked >= 2 {
                            return;
                        }
                    } else {
                        meta_bytes_remaining = Some(left);
                    }
                } else if audio_remaining > 0 {
                    let skip = audio_remaining.min(chunk.len() - offset);
                    audio_remaining -= skip;
                    offset += skip;
                } else {
                    let length_byte = chunk[offset] as usize;
                    offset += 1;
                    let meta_len = length_byte * 16;
                    if meta_len == 0 {
                        blocks_checked += 1;
                        audio_remaining = metaint;
                        if blocks_checked >= 2 {
                            return;
                        }
                    } else {
                        meta_bytes_remaining = Some(meta_len);
                        meta_buf.clear();
                    }
                }
            }

            if total_read >= 64 * 1024 {
                return;
            }
        }
    };

    let _ = tokio::time::timeout(Duration::from_secs(4), read_future).await;
    drop(resp);

    let (artist, title, album, duration_sec) = match found_raw.as_deref() {
        Some(raw) => match parse_radio_metadata(raw, &station_name) {
            Some(m) => (
                if m.artist.is_empty() {
                    None
                } else {
                    Some(m.artist)
                },
                Some(m.title),
                m.album,
                m.duration_sec,
            ),
            None => (None, None, None, None),
        },
        None => (None, None, None, None),
    };

    Ok(RadioNowPlayingPayload {
        station_id: None,
        stream_url: url,
        raw_title: found_raw,
        title,
        artist,
        album,
        duration_sec,
        supports_icy: true,
        icy_name,
    })
}

#[tauri::command]
pub async fn fetch_radio_lyrics(
    track_key: String,
    title: String,
    artist: String,
    force_refresh: bool,
    album: Option<String>,
    duration_sec: Option<u64>,
) -> LyricsPayload {
    const MAX_RADIO_LYRICS_CACHE: usize = 30;
    let clean_title = title.trim().to_string();
    let clean_artist = artist.trim().to_string();
    let clean_album = album.as_deref().unwrap_or("").trim().to_string();
    let safe_dur = duration_sec.filter(|&d| d > 0 && d <= 3600).unwrap_or(0);

    if clean_title.is_empty() && clean_artist.is_empty() {
        return LyricsPayload::default();
    }

    if !force_refresh {
        let guard = radio_lyrics_cache().lock().unwrap();
        if let Some(cached) = guard.map.get(&track_key) {
            return cached.clone();
        }
    } else {
        let mut guard = radio_lyrics_cache().lock().unwrap();
        guard.map.remove(&track_key);
        guard.order.retain(|k| k != &track_key);
    }

    let client = build_http_client(9);
    let (fetched, cacheable) = fetch_lyrics_once_checked(
        &client,
        &track_key,
        &clean_title,
        &clean_artist,
        &clean_album,
        safe_dur,
    )
    .await;

    if cacheable {
        let mut guard = radio_lyrics_cache().lock().unwrap();
        if !guard.map.contains_key(&track_key) {
            if guard.order.len() >= MAX_RADIO_LYRICS_CACHE {
                if let Some(oldest) = guard.order.pop_front() {
                    guard.map.remove(&oldest);
                }
            }
            guard.order.push_back(track_key.clone());
        }
        guard.map.insert(track_key, fetched.clone());
    }

    fetched
}

// ---------------------------------------------------------------------------
// Proxy locale loopback (127.0.0.1:0) per flussi Web Radio + metadati ICY live
// ---------------------------------------------------------------------------

const STREAM_USER_AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const MAX_UPSTREAM_RECONNECTS: usize = 2;
// Almeno ~48s a 128 kbps e 30s reali prima di resettare il budget (evita loop su burst/clip da ~10s)
const RECONNECT_STABLE_BYTES: usize = 768 * 1024;
const RECONNECT_STABLE_ELAPSED: Duration = Duration::from_secs(30);
const MAX_FINITE_BODY_BYTES: u64 = 40 * 1024 * 1024;
const MAX_HLS_PLAYLIST_BYTES: usize = 2 * 1024 * 1024;
const MAX_CURL_HEADER_BYTES: usize = 32 * 1024;
const CURL_STREAM_CHUNK_BYTES: usize = 16 * 1024;
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

struct ProxyServerState {
    port: u16,
    token: String,
    app: Mutex<Option<AppHandle>>,
}

static PROXY_SERVER: OnceLock<Result<ProxyServerState, String>> = OnceLock::new();

fn streaming_http_client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        // Nessun timeout totale sul body per non interrompere i flussi audio continui;
        // pool_max_idle_per_host(0) evita il riuso di socket keep-alive chiuse dai server streaming
        reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(6))
            .pool_max_idle_per_host(0)
            .redirect(reqwest::redirect::Policy::limited(10))
            .user_agent(STREAM_USER_AGENT)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new())
    })
}

fn generate_proxy_token() -> String {
    let mut bytes = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut bytes);
    let mut out = String::with_capacity(32);
    for b in bytes {
        let _ = write!(out, "{b:02x}");
    }
    out
}

fn encode_query_component(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for b in raw.bytes() {
        let unreserved = b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~');
        if unreserved {
            out.push(b as char);
        } else {
            let _ = write!(out, "%{b:02X}");
        }
    }
    out
}

fn is_blocked_proxy_target(raw_url: &str) -> bool {
    let Ok(parsed) = Url::parse(raw_url.trim()) else {
        return true;
    };
    if !matches!(parsed.scheme(), "http" | "https") {
        return true;
    }
    let Some(host) = parsed.host_str() else {
        return true;
    };
    let host_low = host.to_ascii_lowercase();
    if host_low == "localhost" || host_low.ends_with(".localhost") || host_low == "0.0.0.0" {
        return true;
    }
    if let Ok(ip) = host
        .trim_matches(|c| c == '[' || c == ']')
        .parse::<IpAddr>()
    {
        return match ip {
            IpAddr::V4(v4) => {
                v4.is_loopback() || v4.is_private() || v4.is_link_local() || v4.is_unspecified()
            }
            IpAddr::V6(v6) => v6.is_loopback() || v6.is_unspecified(),
        };
    }
    false
}

fn is_hls_content_type_or_url(content_type: &str, url: &str) -> bool {
    let ct = content_type.to_ascii_lowercase();
    let u = url.to_ascii_lowercase();
    ct.contains("mpegurl") || u.contains(".m3u8")
}

fn looks_like_hls_manifest(bytes: &[u8]) -> bool {
    let trimmed = bytes
        .iter()
        .copied()
        .skip_while(|b| b.is_ascii_whitespace())
        .take(7)
        .collect::<Vec<u8>>();
    trimmed.eq_ignore_ascii_case(b"#EXTM3U")
}

fn is_html_content_type(content_type: &str) -> bool {
    content_type.to_ascii_lowercase().contains("text/html")
}

fn normalize_stream_content_type(raw_ct: &str) -> String {
    let cleaned = if raw_ct.contains('\r') || raw_ct.contains('\n') || raw_ct.trim().is_empty() {
        "audio/mpeg"
    } else {
        raw_ct.trim()
    };
    let low = cleaned.to_ascii_lowercase();
    let params_suffix = cleaned
        .split_once(';')
        .map(|(_, p)| format!(";{p}"))
        .unwrap_or_default();
    if low.starts_with("audio/aacp") || low.starts_with("audio/x-aac") {
        return format!("audio/aac{params_suffix}");
    }
    if low.starts_with("audio/mp3")
        || low.starts_with("audio/x-mp3")
        || low.starts_with("audio/x-mpeg")
        || low.starts_with("application/octet-stream")
        || low.starts_with("binary/octet-stream")
    {
        return format!("audio/mpeg{params_suffix}");
    }
    cleaned.to_string()
}

fn sniff_audio_content_type(first_chunk: &[u8], raw_ct: &str) -> String {
    let normalized = normalize_stream_content_type(raw_ct);
    let low_norm = normalized.to_ascii_lowercase();
    let is_generic =
        raw_ct.trim().is_empty() || raw_ct.to_ascii_lowercase().contains("octet-stream");

    // Alcuni server Shoutcast/Icecast etichettano flussi ADTS AAC come audio/mpeg
    if first_chunk.len() >= 2 && first_chunk[0] == 0xFF && (first_chunk[1] & 0xF6) == 0xF0 {
        return "audio/aac".to_string();
    }
    if first_chunk.starts_with(b"OggS") {
        return "audio/ogg".to_string();
    }
    if first_chunk.starts_with(b"fLaC") {
        return "audio/flac".to_string();
    }
    if is_generic
        && (first_chunk.starts_with(b"ID3")
            || (first_chunk.len() >= 2
                && first_chunk[0] == 0xFF
                && (first_chunk[1] & 0xE0) == 0xE0
                && (first_chunk[1] & 0x06) == 0x02))
    {
        return "audio/mpeg".to_string();
    }
    if low_norm.starts_with("text/plain") && first_chunk.starts_with(b"ID3") {
        return "audio/mpeg".to_string();
    }
    normalized
}

fn should_retry_stream_status(status: reqwest::StatusCode) -> bool {
    matches!(
        status.as_u16(),
        400 | 401 | 403 | 405 | 406 | 429 | 500 | 502 | 503 | 504
    )
}

fn is_icy_legacy_error(err_msg: &str) -> bool {
    let low = err_msg.to_ascii_lowercase();
    low.contains("icy legacy")
        || low.contains("invalid http version")
        || low.contains("invalid status")
}

fn format_reqwest_stream_error(err: &reqwest::Error) -> String {
    let raw = err.to_string();
    let low = raw.to_ascii_lowercase();
    if err.is_timeout() {
        "timeout connessione server".to_string()
    } else if low.contains("invalid http version")
        || low.contains("invalid status")
        || low.contains("icy")
    {
        "risposta ICY legacy non standard HTTP".to_string()
    } else if low.contains("dns") || low.contains("resolve") || low.contains("no such host") {
        "host non risolto (DNS)".to_string()
    } else if low.contains("certificate") || low.contains("tls") || low.contains("ssl") {
        format!("errore TLS/certificato ({raw})")
    } else if err.is_connect() {
        format!("connessione rifiutata ({raw})")
    } else {
        raw
    }
}

async fn open_upstream_stream(
    client: &reqwest::Client,
    target_url: &str,
) -> Result<reqwest::Response, String> {
    // Nessun header Connection: close esplicito: pool_max_idle_per_host(0) evita già socket stantie
    // e replica il comportamento HTTP/1.1 di Chrome/Edge sui reverse proxy Icecast/nginx.
    let attempt1 = tokio::time::timeout(
        Duration::from_secs(5),
        client
            .get(target_url)
            .header("Icy-MetaData", "1")
            .header("Accept", "*/*")
            .header("Accept-Encoding", "identity")
            .send(),
    )
    .await;

    let first_err = match attempt1 {
        Ok(Ok(r)) if r.status().is_success() => return Ok(r),
        Ok(Ok(r)) if !should_retry_stream_status(r.status()) => {
            return Err(format!("HTTP {}", r.status()));
        }
        Ok(Ok(r)) => format!("HTTP {}", r.status()),
        Ok(Err(e)) => {
            let msg = format_reqwest_stream_error(&e);
            if is_icy_legacy_error(&msg) {
                return Err(msg);
            }
            msg
        }
        Err(_) => "timeout connessione server".to_string(),
    };

    // Alcuni server rifiutano Icy-MetaData: 1 o resettano la connessione: ritenta senza ICY
    let attempt2 = tokio::time::timeout(
        Duration::from_secs(4),
        client
            .get(target_url)
            .header("Accept", "audio/*,*/*;q=0.8")
            .header("Accept-Encoding", "identity")
            .send(),
    )
    .await;

    match attempt2 {
        Ok(Ok(r)) if r.status().is_success() => Ok(r),
        Ok(Ok(r)) => Err(format!("HTTP {}", r.status())),
        Ok(Err(e)) => Err(format_reqwest_stream_error(&e)),
        Err(_) => Err(first_err),
    }
}

fn resolve_system_curl_path() -> PathBuf {
    if let Some(root) = std::env::var_os("SystemRoot") {
        let candidate = PathBuf::from(root).join("System32").join("curl.exe");
        if candidate.is_file() {
            return candidate;
        }
    }
    PathBuf::from("curl.exe")
}

fn kill_shared_child(child_arc: &Arc<Mutex<Option<Child>>>) {
    if let Ok(mut guard) = child_arc.lock() {
        if let Some(mut c) = guard.take() {
            let _ = c.kill();
            let _ = c.wait();
        }
    }
}

struct CurlChildGuard(Arc<Mutex<Option<Child>>>);

impl Drop for CurlChildGuard {
    fn drop(&mut self) {
        kill_shared_child(&self.0);
    }
}

struct CurlStreamHeaders {
    status: u16,
    content_type: String,
    icy_name: Option<String>,
    metaint: Option<usize>,
    final_url: String,
}

#[derive(Debug, PartialEq)]
enum CurlHeaderParse {
    NeedMore,
    Ready {
        status: u16,
        content_type: String,
        icy_name: Option<String>,
        metaint: Option<usize>,
        final_url: String,
        body_offset: usize,
    },
    Error(String),
}

fn find_header_end(buf: &[u8]) -> Option<(usize, usize)> {
    let crlf = buf
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .map(|i| (i, 4));
    let lf = buf.windows(2).position(|w| w == b"\n\n").map(|i| (i, 2));
    match (crlf, lf) {
        (Some(a), Some(b)) => Some(if a.0 <= b.0 { a } else { b }),
        (Some(a), None) => Some(a),
        (None, Some(b)) => Some(b),
        (None, None) => None,
    }
}

fn has_http_or_icy_prefix(slice: &[u8]) -> bool {
    if slice.len() < 4 {
        return false;
    }
    slice[..4].eq_ignore_ascii_case(b"HTTP") || slice[..4].eq_ignore_ascii_case(b"ICY ")
}

fn parse_curl_response_headers(buf: &[u8], initial_url: &str) -> CurlHeaderParse {
    if buf.len() < 4 {
        return CurlHeaderParse::NeedMore;
    }
    if !has_http_or_icy_prefix(buf) {
        return CurlHeaderParse::Ready {
            status: 200,
            content_type: "audio/mpeg".to_string(),
            icy_name: None,
            metaint: None,
            final_url: initial_url.to_string(),
            body_offset: 0,
        };
    }

    let mut pos = 0usize;
    let mut current_url = initial_url.to_string();

    loop {
        if pos >= buf.len() {
            return CurlHeaderParse::NeedMore;
        }
        let remaining = &buf[pos..];
        if remaining.len() < 4 {
            return CurlHeaderParse::NeedMore;
        }
        if !has_http_or_icy_prefix(remaining) {
            // Dopo un redirect 3xx il server ha risposto con audio grezzo HTTP/0.9 senza header
            return CurlHeaderParse::Ready {
                status: 200,
                content_type: "audio/mpeg".to_string(),
                icy_name: None,
                metaint: None,
                final_url: current_url,
                body_offset: pos,
            };
        }

        let Some((end, sep_len)) = find_header_end(remaining) else {
            if buf.len() > MAX_CURL_HEADER_BYTES {
                return CurlHeaderParse::Error("header risposta troppo grande".to_string());
            }
            return CurlHeaderParse::NeedMore;
        };

        let block = String::from_utf8_lossy(&remaining[..end]);
        let mut lines = block.lines();
        let Some(status_line) = lines.next() else {
            return CurlHeaderParse::Error("risposta HTTP vuota".to_string());
        };
        let mut parts = status_line.split_whitespace();
        let proto = parts.next().unwrap_or("");
        let code_str = parts.next().unwrap_or("");
        let is_valid_proto =
            proto.to_ascii_uppercase().starts_with("HTTP/") || proto.eq_ignore_ascii_case("ICY");
        let Ok(status) = code_str.parse::<u16>() else {
            if pos > 0 && !is_valid_proto {
                return CurlHeaderParse::Ready {
                    status: 200,
                    content_type: "audio/mpeg".to_string(),
                    icy_name: None,
                    metaint: None,
                    final_url: current_url,
                    body_offset: pos,
                };
            }
            return CurlHeaderParse::Error(format!("status non valido: {}", status_line.trim()));
        };

        let mut content_type = "audio/mpeg".to_string();
        let mut icy_name: Option<String> = None;
        let mut metaint: Option<usize> = None;
        let mut location: Option<String> = None;

        for line in lines {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                continue;
            }
            if let Some((k, v)) = trimmed.split_once(':') {
                let key = k.trim();
                let val = v.trim();
                if key.eq_ignore_ascii_case("content-type") && !val.is_empty() {
                    content_type = val.to_string();
                } else if key.eq_ignore_ascii_case("icy-name") && !val.is_empty() {
                    icy_name = Some(val.to_string());
                } else if key.eq_ignore_ascii_case("icy-metaint") {
                    metaint = val.parse::<usize>().ok().filter(|&n| n > 0 && n <= 262_144);
                } else if key.eq_ignore_ascii_case("location") && !val.is_empty() {
                    location = Some(val.to_string());
                }
            }
        }

        let next_pos = pos + end + sep_len;
        if matches!(status, 100 | 102 | 103) {
            pos = next_pos;
            continue;
        }
        if (300..=399).contains(&status) {
            if let Some(loc) = location {
                let next_url = Url::parse(&current_url)
                    .and_then(|base| base.join(&loc))
                    .map(|u| u.to_string())
                    .unwrap_or(loc);
                if is_blocked_proxy_target(&next_url) {
                    return CurlHeaderParse::Error(
                        "redirect verso indirizzo non consentito".to_string(),
                    );
                }
                current_url = next_url;
                pos = next_pos;
                continue;
            }
            return CurlHeaderParse::Error(format!("HTTP {status} senza header Location"));
        }
        if (200..=299).contains(&status) {
            return CurlHeaderParse::Ready {
                status,
                content_type,
                icy_name,
                metaint,
                final_url: current_url,
                body_offset: next_pos,
            };
        }

        return CurlHeaderParse::Error(format!("HTTP {status}"));
    }
}

fn read_bounded_stderr(pipe: Option<&mut std::process::ChildStderr>) -> String {
    let Some(pipe) = pipe else {
        return String::new();
    };
    let mut buf = [0u8; 512];
    match pipe.read(&mut buf) {
        Ok(n) if n > 0 => String::from_utf8_lossy(&buf[..n])
            .lines()
            .next()
            .unwrap_or("")
            .trim()
            .to_string(),
        _ => String::new(),
    }
}

async fn open_curl_stream(
    target_url: &str,
    send_icy: bool,
) -> Result<
    (
        CurlStreamHeaders,
        Vec<u8>,
        tokio::sync::mpsc::Receiver<Vec<u8>>,
        CurlChildGuard,
    ),
    String,
> {
    let curl_bin = resolve_system_curl_path();
    let mut cmd = Command::new(curl_bin);
    cmd.args([
        "-sS",
        "-N",
        "-i",
        "-L",
        "--http0.9",
        "--proto",
        "=http,https",
        "--proto-redir",
        "=http,https",
        "--max-redirs",
        "10",
        "--connect-timeout",
        "5",
        "--speed-limit",
        "1",
        "--speed-time",
        "15",
        "-H",
        "Accept: */*",
    ]);
    if send_icy {
        cmd.args(["-H", "Icy-MetaData: 1"]);
    }
    cmd.args(["-A", STREAM_USER_AGENT, "--", target_url])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("curl.exe non disponibile: {e}"))?;

    let mut stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Impossibile aprire stdout di curl.exe".to_string())?;
    let mut stderr_opt = child.stderr.take();

    let child_arc = Arc::new(Mutex::new(Some(child)));
    let guard = CurlChildGuard(child_arc.clone());
    let (tx, mut rx) = tokio::sync::mpsc::channel::<Vec<u8>>(8);

    tokio::task::spawn_blocking(move || {
        let mut buf = vec![0u8; CURL_STREAM_CHUNK_BYTES];
        loop {
            match stdout.read(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(n) => {
                    if tx.blocking_send(buf[..n].to_vec()).is_err() {
                        break;
                    }
                }
            }
        }
        kill_shared_child(&child_arc);
    });

    let mut head_buf: Vec<u8> = Vec::with_capacity(2048);
    loop {
        let next = tokio::time::timeout(Duration::from_secs(5), rx.recv()).await;
        match next {
            Ok(Some(chunk)) => {
                head_buf.extend_from_slice(&chunk);
                match parse_curl_response_headers(&head_buf, target_url) {
                    CurlHeaderParse::NeedMore => continue,
                    CurlHeaderParse::Ready {
                        status,
                        content_type,
                        icy_name,
                        metaint,
                        final_url,
                        body_offset,
                    } => {
                        let initial_body = head_buf[body_offset..].to_vec();
                        drop(stderr_opt);
                        return Ok((
                            CurlStreamHeaders {
                                status,
                                content_type,
                                icy_name,
                                metaint,
                                final_url,
                            },
                            initial_body,
                            rx,
                            guard,
                        ));
                    }
                    CurlHeaderParse::Error(msg) => {
                        drop(guard);
                        let err_txt = read_bounded_stderr(stderr_opt.as_mut());
                        if !err_txt.is_empty() {
                            return Err(format!("{msg} ({err_txt})"));
                        }
                        return Err(msg);
                    }
                }
            }
            Ok(None) => {
                drop(guard);
                let err_txt = read_bounded_stderr(stderr_opt.as_mut());
                return Err(if err_txt.is_empty() {
                    "risposta vuota da curl.exe".to_string()
                } else {
                    err_txt
                });
            }
            Err(_) => {
                drop(guard);
                return Err("timeout curl.exe".to_string());
            }
        }
    }
}

enum UpstreamChunkReader {
    Reqwest(reqwest::Response),
    Curl {
        rx: tokio::sync::mpsc::Receiver<Vec<u8>>,
        _guard: CurlChildGuard,
    },
}

impl UpstreamChunkReader {
    async fn next_chunk(&mut self, timeout_dur: Duration) -> Option<Vec<u8>> {
        self.next_chunk_diag(timeout_dur).await.ok()
    }

    async fn next_chunk_diag(&mut self, timeout_dur: Duration) -> Result<Vec<u8>, String> {
        match self {
            Self::Reqwest(resp) => match tokio::time::timeout(timeout_dur, resp.chunk()).await {
                Ok(Ok(Some(bytes))) => Ok(bytes.to_vec()),
                Ok(Ok(None)) => Err("reqwest EOF".to_string()),
                Ok(Err(e)) => Err(format!("reqwest errore: {e}")),
                Err(_) => Err("reqwest timeout lettura".to_string()),
            },
            Self::Curl { rx, .. } => match tokio::time::timeout(timeout_dur, rx.recv()).await {
                Ok(Some(bytes)) => Ok(bytes),
                Ok(None) => Err("curl EOF".to_string()),
                Err(_) => Err("curl timeout lettura".to_string()),
            },
        }
    }
}

struct PreparedUpstreamStream {
    final_url: String,
    content_type: String,
    icy_name: Option<String>,
    metaint: Option<usize>,
    is_finite_body: bool,
    first_chunk: Vec<u8>,
    reader: UpstreamChunkReader,
}

struct StreamRelayMeta {
    target_url: String,
    station_id: String,
    station_name: String,
    icy_name: Option<String>,
    metaint: Option<usize>,
    is_finite_body: bool,
}

fn should_reset_reconnect_budget(bytes_since_reconnect: usize) -> bool {
    bytes_since_reconnect >= RECONNECT_STABLE_BYTES
}

fn should_reset_reconnect_budget_with_elapsed(
    bytes_since_reconnect: usize,
    elapsed: Duration,
) -> bool {
    should_reset_reconnect_budget(bytes_since_reconnect) && elapsed >= RECONNECT_STABLE_ELAPSED
}

async fn open_upstream_for_reconnect(
    client: &reqwest::Client,
    target_url: &str,
) -> Option<(Option<usize>, Option<String>, Vec<u8>, UpstreamChunkReader)> {
    match open_upstream_stream(client, target_url).await {
        Ok(resp) => {
            let final_url = resp.url().to_string();
            let content_type = resp
                .headers()
                .get(reqwest::header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "audio/mpeg".to_string());
            if !is_html_content_type(&content_type)
                && !is_hls_content_type_or_url(&content_type, &final_url)
            {
                let icy_name = resp
                    .headers()
                    .get("icy-name")
                    .and_then(|v| v.to_str().ok())
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty());
                let metaint_opt = resp
                    .headers()
                    .get("icy-metaint")
                    .and_then(|v| v.to_str().ok())
                    .and_then(|s| s.trim().parse::<usize>().ok())
                    .filter(|&n| n > 0 && n <= 262_144);
                let mut reader = UpstreamChunkReader::Reqwest(resp);
                if let Some(first_chunk) = reader.next_chunk(Duration::from_secs(4)).await {
                    if metaint_opt.is_some() || !looks_like_hls_manifest(&first_chunk) {
                        return Some((metaint_opt, icy_name, first_chunk, reader));
                    }
                }
            }
        }
        Err(err) => {
            if matches!(err.as_str(), "HTTP 404" | "HTTP 410") {
                return None;
            }
        }
    }

    let curl_res = match open_curl_stream(target_url, true).await {
        Ok(ok) => Ok(ok),
        Err(_) => open_curl_stream(target_url, false).await,
    };
    if let Ok((headers, initial_body, rx, guard)) = curl_res {
        if !is_html_content_type(&headers.content_type)
            && !is_hls_content_type_or_url(&headers.content_type, &headers.final_url)
        {
            let mut reader = UpstreamChunkReader::Curl { rx, _guard: guard };
            let first_opt = if !initial_body.is_empty() {
                Some(initial_body)
            } else {
                reader.next_chunk(Duration::from_secs(5)).await
            };
            if let Some(first_chunk) = first_opt {
                if headers.metaint.is_some() || !looks_like_hls_manifest(&first_chunk) {
                    return Some((headers.metaint, headers.icy_name, first_chunk, reader));
                }
            }
        }
    }

    None
}

async fn relay_audio_stream(
    socket: &mut TcpStream,
    reader: &mut UpstreamChunkReader,
    first_chunk: Vec<u8>,
    meta: StreamRelayMeta,
    client: &reqwest::Client,
    app_opt: Option<AppHandle>,
) {
    let sid_opt = if meta.station_id.is_empty() {
        None
    } else {
        Some(meta.station_id)
    };
    let mut active_metaint = meta.metaint;
    let mut active_icy_name = meta.icy_name;

    emit_now_playing(
        app_opt.as_ref(),
        &RadioNowPlayingPayload {
            station_id: sid_opt.clone(),
            stream_url: meta.target_url.clone(),
            raw_title: None,
            title: None,
            artist: None,
            album: None,
            duration_sec: None,
            supports_icy: active_metaint.is_some(),
            icy_name: active_icy_name.clone(),
        },
    );

    let mut audio_remaining = active_metaint.unwrap_or(0);
    let mut meta_bytes_remaining: Option<usize> = None;
    let mut meta_buf: Vec<u8> = Vec::new();
    let mut last_emitted_raw: Option<String> = None;
    let mut pending_first = Some(first_chunk);
    let mut wrote_initial = false;
    let mut reconnect_attempts = 0usize;
    let mut bytes_since_reconnect = 0usize;
    let mut last_reconnect_at = Instant::now();

    loop {
        let chunk = if let Some(c) = pending_first.take() {
            c
        } else {
            match reader.next_chunk_diag(Duration::from_secs(12)).await {
                Ok(c) => c,
                Err(reason) => {
                    let elapsed = last_reconnect_at.elapsed();
                    if meta.is_finite_body {
                        eprintln!(
                            "[WebRadio] Chiusura stream finito ({reason}, {} B, {:.1}s): {}",
                            bytes_since_reconnect,
                            elapsed.as_secs_f32(),
                            meta.target_url
                        );
                        break;
                    }
                    if reconnect_attempts >= MAX_UPSTREAM_RECONNECTS {
                        eprintln!(
                            "[WebRadio] Stop riconnessioni upstream ({reason}, {} tentativi, {} B, {:.1}s): {}",
                            reconnect_attempts,
                            bytes_since_reconnect,
                            elapsed.as_secs_f32(),
                            meta.target_url
                        );
                        break;
                    }
                    reconnect_attempts += 1;
                    eprintln!(
                        "[WebRadio] Riconnessione upstream {}/{} ({reason}, {} B, {:.1}s): {}",
                        reconnect_attempts,
                        MAX_UPSTREAM_RECONNECTS,
                        bytes_since_reconnect,
                        elapsed.as_secs_f32(),
                        meta.target_url
                    );
                    let delay_ms = if reconnect_attempts == 1 { 400 } else { 900 };
                    tokio::time::sleep(Duration::from_millis(delay_ms)).await;
                    let Some((next_metaint, next_icy_name, next_first, next_reader)) =
                        open_upstream_for_reconnect(client, &meta.target_url).await
                    else {
                        break;
                    };
                    active_metaint = next_metaint;
                    if next_icy_name.is_some() {
                        active_icy_name = next_icy_name;
                    }
                    audio_remaining = active_metaint.unwrap_or(0);
                    meta_bytes_remaining = None;
                    meta_buf.clear();
                    bytes_since_reconnect = 0;
                    last_reconnect_at = Instant::now();
                    *reader = next_reader;
                    pending_first = Some(next_first);
                    continue;
                }
            }
        };

        if let Some(metaint) = active_metaint {
            let mut offset = 0usize;
            while offset < chunk.len() {
                if let Some(rem_meta) = meta_bytes_remaining {
                    let take = rem_meta.min(chunk.len() - offset);
                    meta_buf.extend_from_slice(&chunk[offset..offset + take]);
                    offset += take;
                    let left = rem_meta - take;
                    if left == 0 {
                        let meta_str = decode_icy_bytes(&meta_buf);
                        meta_buf.clear();
                        meta_bytes_remaining = None;
                        audio_remaining = metaint;

                        if let Some(st_title) = extract_icy_stream_title(&meta_str) {
                            if last_emitted_raw.as_deref() != Some(st_title.as_str()) {
                                last_emitted_raw = Some(st_title.clone());
                                let (artist, title, album, duration_sec) =
                                    match parse_radio_metadata(&st_title, &meta.station_name) {
                                        Some(m) => (
                                            if m.artist.is_empty() {
                                                None
                                            } else {
                                                Some(m.artist)
                                            },
                                            Some(m.title),
                                            m.album,
                                            m.duration_sec,
                                        ),
                                        None => (None, None, None, None),
                                    };
                                emit_now_playing(
                                    app_opt.as_ref(),
                                    &RadioNowPlayingPayload {
                                        station_id: sid_opt.clone(),
                                        stream_url: meta.target_url.clone(),
                                        raw_title: Some(st_title),
                                        title,
                                        artist,
                                        album,
                                        duration_sec,
                                        supports_icy: true,
                                        icy_name: active_icy_name.clone(),
                                    },
                                );
                            }
                        }
                    } else {
                        meta_bytes_remaining = Some(left);
                    }
                } else if audio_remaining > 0 {
                    let take = audio_remaining.min(chunk.len() - offset);
                    if !write_chunked_bytes(socket, &chunk[offset..offset + take]).await {
                        return;
                    }
                    if !wrote_initial {
                        wrote_initial = true;
                        let _ = socket.flush().await;
                    }
                    audio_remaining -= take;
                    bytes_since_reconnect = bytes_since_reconnect.saturating_add(take);
                    offset += take;
                } else {
                    let length_byte = chunk[offset] as usize;
                    offset += 1;
                    let meta_len = length_byte * 16;
                    if meta_len == 0 {
                        audio_remaining = metaint;
                    } else {
                        meta_bytes_remaining = Some(meta_len);
                        meta_buf.clear();
                    }
                }
            }
        } else {
            if !write_chunked_bytes(socket, &chunk).await {
                return;
            }
            if !wrote_initial {
                wrote_initial = true;
                let _ = socket.flush().await;
            }
            bytes_since_reconnect = bytes_since_reconnect.saturating_add(chunk.len());
        }

        if reconnect_attempts > 0
            && should_reset_reconnect_budget_with_elapsed(
                bytes_since_reconnect,
                last_reconnect_at.elapsed(),
            )
        {
            reconnect_attempts = 0;
        }
    }
    write_chunked_end(socket).await;
}

fn format_chunked_frame(data: &[u8]) -> Vec<u8> {
    if data.is_empty() {
        return Vec::new();
    }
    let header = format!("{:x}\r\n", data.len());
    let mut out = Vec::with_capacity(header.len() + data.len() + 2);
    out.extend_from_slice(header.as_bytes());
    out.extend_from_slice(data);
    out.extend_from_slice(b"\r\n");
    out
}

async fn write_chunked_bytes(socket: &mut TcpStream, data: &[u8]) -> bool {
    if data.is_empty() {
        return true;
    }
    let frame = format_chunked_frame(data);
    socket.write_all(&frame).await.is_ok()
}

async fn write_chunked_end(socket: &mut TcpStream) {
    let _ = socket.write_all(b"0\r\n\r\n").await;
    let _ = socket.flush().await;
}

fn build_hls_proxy_url(port: u16, token: &str, target_url: &str) -> String {
    format!(
        "http://127.0.0.1:{port}/hls?tok={}&url={}",
        encode_query_component(token),
        encode_query_component(target_url)
    )
}

fn rewrite_hls_uri_value(raw_uri: &str, base_url: &Url, port: u16, token: &str) -> Option<String> {
    let trimmed = raw_uri.trim();
    if trimmed.is_empty() {
        return None;
    }
    let joined = base_url.join(trimmed).ok()?;
    let abs = joined.to_string();
    if is_blocked_proxy_target(&abs) {
        return None;
    }
    Some(build_hls_proxy_url(port, token, &abs))
}

fn rewrite_hls_tag_uris(line: &str, base_url: &Url, port: u16, token: &str) -> String {
    if !line.contains("URI=\"") {
        return line.to_string();
    }
    let mut out = String::with_capacity(line.len() + 32);
    let mut rest = line;
    while let Some(idx) = rest.find("URI=\"") {
        let before_end = idx + "URI=\"".len();
        out.push_str(&rest[..before_end]);
        let after = &rest[before_end..];
        if let Some(end_q) = after.find('"') {
            let orig = &after[..end_q];
            if let Some(rewritten) = rewrite_hls_uri_value(orig, base_url, port, token) {
                out.push_str(&rewritten);
            } else {
                out.push_str(orig);
            }
            out.push('"');
            rest = &after[end_q + 1..];
        } else {
            out.push_str(after);
            return out;
        }
    }
    out.push_str(rest);
    out
}

fn rewrite_hls_playlist(body: &str, base_url_str: &str, port: u16, token: &str) -> String {
    let Ok(base_url) = Url::parse(base_url_str) else {
        return body.to_string();
    };
    let mut out = String::with_capacity(body.len() + 256);
    for raw_line in body.lines() {
        let line = raw_line.trim_end_matches('\r');
        let trimmed = line.trim();
        if trimmed.is_empty() {
            out.push('\n');
            continue;
        }
        if trimmed.starts_with('#') {
            out.push_str(&rewrite_hls_tag_uris(line, &base_url, port, token));
        } else if let Some(proxied) = rewrite_hls_uri_value(trimmed, &base_url, port, token) {
            out.push_str(&proxied);
        } else {
            out.push_str(line);
        }
        out.push('\n');
    }
    out
}

fn extract_query_param(query: &str, key: &str) -> Option<String> {
    let dummy = Url::parse(&format!("http://localhost/?{query}")).ok()?;
    dummy
        .query_pairs()
        .find(|(k, _)| k == key)
        .map(|(_, v)| v.into_owned())
}

async fn write_simple_http_response(
    socket: &mut TcpStream,
    status_line: &str,
    content_type: &str,
    body: &[u8],
    extra_headers: &str,
) {
    let header = format!(
        "HTTP/1.1 {status_line}\r\n\
Content-Type: {content_type}\r\n\
Content-Length: {}\r\n\
Access-Control-Allow-Origin: *\r\n\
Access-Control-Allow-Methods: GET, HEAD, OPTIONS\r\n\
Access-Control-Allow-Headers: Range, Content-Type\r\n\
Cache-Control: no-store\r\n\
Connection: close\r\n\
{extra_headers}\r\n",
        body.len()
    );
    let _ = socket.write_all(header.as_bytes()).await;
    if !body.is_empty() {
        let _ = socket.write_all(body).await;
    }
    let _ = socket.flush().await;
}

struct ProxyHttpRequest {
    method: String,
    target: String,
    range_header: Option<String>,
}

async fn read_request_head(socket: &mut TcpStream) -> Option<ProxyHttpRequest> {
    let mut buf = [0u8; 8192];
    let mut filled = 0usize;
    let deadline = tokio::time::timeout(Duration::from_secs(4), async {
        while filled < buf.len() {
            let n = socket.read(&mut buf[filled..]).await.ok()?;
            if n == 0 {
                break;
            }
            filled += n;
            if buf[..filled].windows(4).any(|w| w == b"\r\n\r\n") {
                break;
            }
        }
        Some(())
    })
    .await;
    deadline.ok()??;
    if filled == 0 {
        return None;
    }
    let text = String::from_utf8_lossy(&buf[..filled]);
    let mut lines = text.lines();
    let first_line = lines.next()?;
    let mut parts = first_line.split_whitespace();
    let method = parts.next()?.to_ascii_uppercase();
    let target = parts.next()?.to_string();
    let mut range_header: Option<String> = None;
    for line in lines {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            break;
        }
        if let Some((k, v)) = trimmed.split_once(':') {
            if k.trim().eq_ignore_ascii_case("range") {
                let val = v.trim();
                if !val.is_empty() && !val.contains('\r') && !val.contains('\n') {
                    range_header = Some(val.to_string());
                }
            }
        }
    }
    Some(ProxyHttpRequest {
        method,
        target,
        range_header,
    })
}

fn emit_now_playing(app_opt: Option<&AppHandle>, payload: &RadioNowPlayingPayload) {
    if let Some(app) = app_opt {
        let _ = app.emit("webradio:now-playing", payload);
    }
}

async fn handle_proxy_stream(
    socket: &mut TcpStream,
    method: &str,
    query: &str,
    port: u16,
    token: &str,
    app_opt: Option<AppHandle>,
) {
    let Some(target_url) = extract_query_param(query, "url") else {
        write_simple_http_response(socket, "400 Bad Request", "text/plain", b"Missing url", "")
            .await;
        return;
    };
    if is_blocked_proxy_target(&target_url) {
        write_simple_http_response(socket, "403 Forbidden", "text/plain", b"Blocked target", "")
            .await;
        return;
    }
    let station_id = extract_query_param(query, "sid").unwrap_or_default();
    let station_name = extract_query_param(query, "name").unwrap_or_default();

    let client = streaming_http_client();
    let mut prepared: Option<PreparedUpstreamStream> = None;
    let mut reqwest_err: Option<String> = None;

    match open_upstream_stream(client, &target_url).await {
        Ok(resp) => {
            let final_url = resp.url().to_string();
            let content_type = resp
                .headers()
                .get(reqwest::header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "audio/mpeg".to_string());

            if is_html_content_type(&content_type) {
                write_simple_http_response(
                    socket,
                    "502 Bad Gateway",
                    "text/plain",
                    b"Upstream returned HTML instead of audio",
                    "",
                )
                .await;
                return;
            }

            if is_hls_content_type_or_url(&content_type, &final_url) {
                let hls_proxy_url = build_hls_proxy_url(port, token, &final_url);
                if let Some(ref app) = app_opt {
                    if !station_id.is_empty() {
                        let _ = app.emit(
                            "webradio:stream-hls",
                            &RadioStreamHlsEvent {
                                station_id,
                                raw_url: target_url,
                                final_url,
                                hls_proxy_url,
                            },
                        );
                    }
                }
                write_simple_http_response(
                    socket,
                    "415 Unsupported Media Type",
                    "text/plain",
                    b"HLS stream detected",
                    "X-Wdi-Is-Hls: 1\r\n",
                )
                .await;
                return;
            }

            let icy_name = resp
                .headers()
                .get("icy-name")
                .and_then(|v| v.to_str().ok())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            let metaint_opt = resp
                .headers()
                .get("icy-metaint")
                .and_then(|v| v.to_str().ok())
                .and_then(|s| s.trim().parse::<usize>().ok())
                .filter(|&n| n > 0 && n <= 262_144);

            if method == "HEAD" {
                let safe_ct = normalize_stream_content_type(&content_type);
                write_simple_http_response(
                    socket,
                    "200 OK",
                    &safe_ct,
                    b"",
                    "Accept-Ranges: none\r\n",
                )
                .await;
                return;
            }

            let is_finite_body = resp
                .content_length()
                .is_some_and(|n| n > 0 && n <= MAX_FINITE_BODY_BYTES);
            let mut reader = UpstreamChunkReader::Reqwest(resp);
            if let Some(first_chunk) = reader.next_chunk(Duration::from_secs(4)).await {
                prepared = Some(PreparedUpstreamStream {
                    final_url,
                    content_type,
                    icy_name,
                    metaint: metaint_opt,
                    is_finite_body,
                    first_chunk,
                    reader,
                });
            } else {
                reqwest_err = Some("flussi chiusi prima dell'audio".to_string());
            }
        }
        Err(err) => {
            reqwest_err = Some(err);
        }
    }

    // Fallback automatico tramite curl.exe nativo (Schannel TLS + --http0.9 per ICY 200 OK; prova prima con ICY metadata)
    if prepared.is_none() && !matches!(reqwest_err.as_deref(), Some("HTTP 404" | "HTTP 410")) {
        let curl_attempt = match open_curl_stream(&target_url, true).await {
            Ok(ok) => Ok(ok),
            Err(_) => open_curl_stream(&target_url, false).await,
        };
        match curl_attempt {
            Ok((headers, initial_body, rx, guard)) => {
                if is_html_content_type(&headers.content_type) {
                    write_simple_http_response(
                        socket,
                        "502 Bad Gateway",
                        "text/plain",
                        b"Upstream returned HTML instead of audio",
                        "",
                    )
                    .await;
                    return;
                }
                if is_hls_content_type_or_url(&headers.content_type, &headers.final_url) {
                    let hls_proxy_url = build_hls_proxy_url(port, token, &headers.final_url);
                    if let Some(ref app) = app_opt {
                        if !station_id.is_empty() {
                            let _ = app.emit(
                                "webradio:stream-hls",
                                &RadioStreamHlsEvent {
                                    station_id,
                                    raw_url: target_url,
                                    final_url: headers.final_url,
                                    hls_proxy_url,
                                },
                            );
                        }
                    }
                    write_simple_http_response(
                        socket,
                        "415 Unsupported Media Type",
                        "text/plain",
                        b"HLS stream detected",
                        "X-Wdi-Is-Hls: 1\r\n",
                    )
                    .await;
                    return;
                }
                if method == "HEAD" {
                    let safe_ct = normalize_stream_content_type(&headers.content_type);
                    write_simple_http_response(
                        socket,
                        "200 OK",
                        &safe_ct,
                        b"",
                        "Accept-Ranges: none\r\n",
                    )
                    .await;
                    return;
                }

                let mut reader = UpstreamChunkReader::Curl { rx, _guard: guard };
                let first_opt = if !initial_body.is_empty() {
                    Some(initial_body)
                } else {
                    reader.next_chunk(Duration::from_secs(5)).await
                };
                if let Some(first_chunk) = first_opt {
                    prepared = Some(PreparedUpstreamStream {
                        final_url: headers.final_url,
                        content_type: headers.content_type,
                        icy_name: headers.icy_name,
                        metaint: headers.metaint,
                        is_finite_body: false,
                        first_chunk,
                        reader,
                    });
                } else {
                    reqwest_err = Some(format!(
                        "{} | curl: nessun dato audio",
                        reqwest_err.as_deref().unwrap_or("errore")
                    ));
                }
            }
            Err(curl_err) => {
                reqwest_err = Some(format!(
                    "{} | curl: {curl_err}",
                    reqwest_err.as_deref().unwrap_or("errore")
                ));
            }
        }
    }

    let Some(PreparedUpstreamStream {
        final_url,
        content_type,
        icy_name,
        metaint: metaint_opt,
        is_finite_body,
        first_chunk,
        mut reader,
    }) = prepared
    else {
        let msg = format!(
            "Upstream stream error: {}",
            reqwest_err.unwrap_or_else(|| "flusso non disponibile".to_string())
        );
        write_simple_http_response(socket, "502 Bad Gateway", "text/plain", msg.as_bytes(), "")
            .await;
        return;
    };

    if metaint_opt.is_none() && looks_like_hls_manifest(&first_chunk) {
        let hls_proxy_url = build_hls_proxy_url(port, token, &final_url);
        if let Some(ref app) = app_opt {
            if !station_id.is_empty() {
                let _ = app.emit(
                    "webradio:stream-hls",
                    &RadioStreamHlsEvent {
                        station_id,
                        raw_url: target_url,
                        final_url,
                        hls_proxy_url,
                    },
                );
            }
        }
        write_simple_http_response(
            socket,
            "415 Unsupported Media Type",
            "text/plain",
            b"HLS stream detected",
            "X-Wdi-Is-Hls: 1\r\n",
        )
        .await;
        return;
    }

    let safe_ct = sniff_audio_content_type(&first_chunk, &content_type);
    let finite_header = if is_finite_body {
        "X-Wdi-Finite: 1\r\n"
    } else {
        ""
    };
    let head = format!(
        "HTTP/1.1 200 OK\r\n\
Content-Type: {safe_ct}\r\n\
Accept-Ranges: none\r\n\
{finite_header}Transfer-Encoding: chunked\r\n\
Access-Control-Allow-Origin: *\r\n\
Access-Control-Allow-Methods: GET, HEAD, OPTIONS\r\n\
Access-Control-Allow-Headers: Range, Content-Type\r\n\
Access-Control-Expose-Headers: X-Wdi-Finite, X-Wdi-Is-Hls\r\n\
Cache-Control: no-store\r\n\
Connection: close\r\n\r\n"
    );
    if socket.write_all(head.as_bytes()).await.is_err() {
        return;
    }

    relay_audio_stream(
        socket,
        &mut reader,
        first_chunk,
        StreamRelayMeta {
            target_url,
            station_id,
            station_name,
            icy_name,
            metaint: metaint_opt,
            is_finite_body,
        },
        client,
        app_opt,
    )
    .await;
}

async fn handle_proxy_hls(
    socket: &mut TcpStream,
    method: &str,
    query: &str,
    range_header: Option<&str>,
    port: u16,
    token: &str,
) {
    let Some(target_url) = extract_query_param(query, "url") else {
        write_simple_http_response(socket, "400 Bad Request", "text/plain", b"Missing url", "")
            .await;
        return;
    };
    if is_blocked_proxy_target(&target_url) {
        write_simple_http_response(socket, "403 Forbidden", "text/plain", b"Blocked target", "")
            .await;
        return;
    }

    let client = streaming_http_client();
    let mut req = client
        .get(&target_url)
        .header("Accept", "*/*")
        .header("Accept-Encoding", "identity")
        .header("Connection", "close");
    if let Some(range) = range_header {
        req = req.header(reqwest::header::RANGE, range);
    }
    let mut resp = match tokio::time::timeout(Duration::from_secs(7), req.send()).await {
        Ok(Ok(r)) => r,
        Ok(Err(e)) => {
            let msg = format!("Upstream HLS error: {}", format_reqwest_stream_error(&e));
            write_simple_http_response(socket, "502 Bad Gateway", "text/plain", msg.as_bytes(), "")
                .await;
            return;
        }
        Err(_) => {
            write_simple_http_response(
                socket,
                "502 Bad Gateway",
                "text/plain",
                b"Upstream HLS timeout",
                "",
            )
            .await;
            return;
        }
    };

    let status = resp.status();
    if !status.is_success() {
        let msg = format!("Upstream HTTP {status}");
        write_simple_http_response(socket, "502 Bad Gateway", "text/plain", msg.as_bytes(), "")
            .await;
        return;
    }

    let final_url = resp.url().to_string();
    let content_type = resp
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "application/octet-stream".to_string());

    let content_range = resp
        .headers()
        .get(reqwest::header::CONTENT_RANGE)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty() && !s.contains('\r') && !s.contains('\n'));

    let is_manifest_hint = is_hls_content_type_or_url(&content_type, &final_url);
    if is_manifest_hint {
        let mut raw_bytes = Vec::new();
        while let Ok(Ok(Some(chunk))) =
            tokio::time::timeout(Duration::from_secs(12), resp.chunk()).await
        {
            if raw_bytes.len() + chunk.len() > MAX_HLS_PLAYLIST_BYTES {
                write_simple_http_response(
                    socket,
                    "502 Bad Gateway",
                    "text/plain",
                    b"HLS playlist too large",
                    "",
                )
                .await;
                return;
            }
            raw_bytes.extend_from_slice(&chunk);
        }
        let body_text = String::from_utf8_lossy(&raw_bytes);
        let rewritten = rewrite_hls_playlist(&body_text, &final_url, port, token);
        let payload_bytes = if method == "HEAD" {
            Vec::new()
        } else {
            rewritten.into_bytes()
        };
        write_simple_http_response(
            socket,
            "200 OK",
            "application/vnd.apple.mpegurl; charset=utf-8",
            &payload_bytes,
            "",
        )
        .await;
        return;
    }

    if method == "HEAD" {
        let safe_ct = if content_type.contains('\r') || content_type.contains('\n') {
            "application/octet-stream".to_string()
        } else {
            content_type
        };
        write_simple_http_response(socket, "200 OK", &safe_ct, b"", "").await;
        return;
    }

    // Controlla se un URL senza estensione .m3u8 contiene comunque un manifest #EXTM3U
    let first_chunk = match tokio::time::timeout(Duration::from_secs(12), resp.chunk()).await {
        Ok(Ok(Some(c))) => c,
        _ => {
            write_simple_http_response(
                socket,
                "502 Bad Gateway",
                "text/plain",
                b"Empty HLS response",
                "",
            )
            .await;
            return;
        }
    };

    if looks_like_hls_manifest(&first_chunk) {
        let mut raw_bytes = Vec::with_capacity(first_chunk.len().min(MAX_HLS_PLAYLIST_BYTES));
        raw_bytes.extend_from_slice(&first_chunk);
        while let Ok(Ok(Some(chunk))) =
            tokio::time::timeout(Duration::from_secs(12), resp.chunk()).await
        {
            if raw_bytes.len() + chunk.len() > MAX_HLS_PLAYLIST_BYTES {
                write_simple_http_response(
                    socket,
                    "502 Bad Gateway",
                    "text/plain",
                    b"HLS playlist too large",
                    "",
                )
                .await;
                return;
            }
            raw_bytes.extend_from_slice(&chunk);
        }
        let body_text = String::from_utf8_lossy(&raw_bytes);
        let rewritten = rewrite_hls_playlist(&body_text, &final_url, port, token);
        write_simple_http_response(
            socket,
            "200 OK",
            "application/vnd.apple.mpegurl; charset=utf-8",
            rewritten.as_bytes(),
            "",
        )
        .await;
        return;
    }

    let safe_ct = if content_type.contains('\r') || content_type.contains('\n') {
        "application/octet-stream".to_string()
    } else {
        content_type
    };
    let status_line = if status == reqwest::StatusCode::PARTIAL_CONTENT {
        "206 Partial Content"
    } else {
        "200 OK"
    };
    let range_hdr = content_range
        .as_deref()
        .map(|r| format!("Content-Range: {r}\r\n"))
        .unwrap_or_default();
    let head = format!(
        "HTTP/1.1 {status_line}\r\n\
Content-Type: {safe_ct}\r\n\
{range_hdr}\
Transfer-Encoding: chunked\r\n\
Access-Control-Allow-Origin: *\r\n\
Access-Control-Allow-Methods: GET, HEAD, OPTIONS\r\n\
Access-Control-Allow-Headers: Range, Content-Type\r\n\
Cache-Control: no-store\r\n\
Connection: close\r\n\r\n"
    );
    if socket.write_all(head.as_bytes()).await.is_err() {
        return;
    }
    if !write_chunked_bytes(socket, &first_chunk).await {
        return;
    }
    while let Ok(Ok(Some(chunk))) =
        tokio::time::timeout(Duration::from_secs(15), resp.chunk()).await
    {
        if !write_chunked_bytes(socket, &chunk).await {
            return;
        }
    }
    write_chunked_end(socket).await;
}

async fn ensure_proxy_server(app: &AppHandle) -> Result<(u16, String), String> {
    if let Some(res) = PROXY_SERVER.get() {
        if let Ok(state) = res {
            if let Ok(mut guard) = state.app.lock() {
                if guard.is_none() {
                    *guard = Some(app.clone());
                }
            }
            return Ok((state.port, state.token.clone()));
        }
        return res
            .as_ref()
            .map(|s| (s.port, s.token.clone()))
            .map_err(Clone::clone);
    }

    let listener = TcpListener::bind(("127.0.0.1", 0))
        .await
        .map_err(|e| format!("Errore avvio proxy radio locale: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Errore porta proxy radio locale: {e}"))?
        .port();
    let token = generate_proxy_token();

    let state = PROXY_SERVER.get_or_init(|| {
        Ok(ProxyServerState {
            port,
            token: token.clone(),
            app: Mutex::new(Some(app.clone())),
        })
    });

    if let Ok(st) = state {
        // Solo il vincitore dell'inizializzazione avvia il loop accept
        if st.port == port && st.token == token {
            tauri::async_runtime::spawn(async move {
                loop {
                    let Ok((mut socket, _)) = listener.accept().await else {
                        break;
                    };
                    let _ = socket.set_nodelay(true);
                    tokio::spawn(async move {
                        let Some(req_head) = read_request_head(&mut socket).await else {
                            return;
                        };
                        if req_head.method == "OPTIONS" {
                            write_simple_http_response(
                                &mut socket,
                                "204 No Content",
                                "text/plain",
                                b"",
                                "",
                            )
                            .await;
                            return;
                        }
                        if req_head.method != "GET" && req_head.method != "HEAD" {
                            write_simple_http_response(
                                &mut socket,
                                "405 Method Not Allowed",
                                "text/plain",
                                b"",
                                "",
                            )
                            .await;
                            return;
                        }

                        let (path, query) = match req_head.target.split_once('?') {
                            Some((p, q)) => (p, q),
                            None => (req_head.target.as_str(), ""),
                        };

                        let Some(Ok(srv)) = PROXY_SERVER.get() else {
                            return;
                        };
                        let provided_tok = extract_query_param(query, "tok").unwrap_or_default();
                        if provided_tok != srv.token {
                            write_simple_http_response(
                                &mut socket,
                                "403 Forbidden",
                                "text/plain",
                                b"Bad token",
                                "",
                            )
                            .await;
                            return;
                        }
                        let app_opt = srv.app.lock().ok().and_then(|g| g.clone());

                        match path {
                            "/stream" => {
                                handle_proxy_stream(
                                    &mut socket,
                                    &req_head.method,
                                    query,
                                    srv.port,
                                    &srv.token,
                                    app_opt,
                                )
                                .await;
                            }
                            "/hls" => {
                                handle_proxy_hls(
                                    &mut socket,
                                    &req_head.method,
                                    query,
                                    req_head.range_header.as_deref(),
                                    srv.port,
                                    &srv.token,
                                )
                                .await;
                            }
                            _ => {
                                write_simple_http_response(
                                    &mut socket,
                                    "404 Not Found",
                                    "text/plain",
                                    b"Not found",
                                    "",
                                )
                                .await;
                            }
                        }
                    });
                }
            });
        }
        return Ok((st.port, st.token.clone()));
    }

    Err("Impossibile inizializzare il proxy radio locale.".to_string())
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RadioStreamProbeResult {
    pub ok: bool,
    pub status: Option<u16>,
    pub content_type: Option<String>,
    pub final_url: Option<String>,
    pub is_hls: bool,
    pub error: Option<String>,
}

#[tauri::command]
pub async fn probe_radio_stream(stream_url: String) -> RadioStreamProbeResult {
    let clean_url = stream_url.trim();
    if is_blocked_proxy_target(clean_url) {
        return RadioStreamProbeResult {
            ok: false,
            status: None,
            content_type: None,
            final_url: None,
            is_hls: false,
            error: Some("URL non valido o bloccato".to_string()),
        };
    }

    let client = streaming_http_client();
    match open_upstream_stream(client, clean_url).await {
        Ok(resp) => {
            let status = resp.status().as_u16();
            let final_url = resp.url().to_string();
            let content_type = resp
                .headers()
                .get(reqwest::header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            let ct_str = content_type.as_deref().unwrap_or("");
            let is_html = is_html_content_type(ct_str);
            let is_hls = is_hls_content_type_or_url(ct_str, &final_url);
            drop(resp);
            RadioStreamProbeResult {
                ok: !is_html,
                status: Some(status),
                content_type,
                final_url: Some(final_url),
                is_hls,
                error: if is_html {
                    Some("risposta HTML invece di audio".to_string())
                } else {
                    None
                },
            }
        }
        Err(err) => {
            if !matches!(err.as_str(), "HTTP 404" | "HTTP 410") {
                if let Ok((headers, initial_body, _rx, _guard)) =
                    open_curl_stream(clean_url, false).await
                {
                    let is_html = is_html_content_type(&headers.content_type);
                    let is_hls =
                        is_hls_content_type_or_url(&headers.content_type, &headers.final_url)
                            || (headers.metaint.is_none()
                                && looks_like_hls_manifest(&initial_body));
                    let sniffed_ct = if initial_body.is_empty() {
                        normalize_stream_content_type(&headers.content_type)
                    } else {
                        sniff_audio_content_type(&initial_body, &headers.content_type)
                    };
                    return RadioStreamProbeResult {
                        ok: !is_html,
                        status: Some(headers.status),
                        content_type: Some(sniffed_ct),
                        final_url: Some(headers.final_url),
                        is_hls,
                        error: if is_html {
                            Some("risposta HTML invece di audio".to_string())
                        } else {
                            None
                        },
                    };
                }
            }
            RadioStreamProbeResult {
                ok: false,
                status: None,
                content_type: None,
                final_url: None,
                is_hls: false,
                error: Some(err),
            }
        }
    }
}

#[tauri::command]
pub async fn get_radio_proxy_url(
    app: AppHandle,
    stream_url: String,
    station_id: String,
    station_name: String,
) -> Result<RadioProxyUrls, String> {
    let clean_url = stream_url.trim();
    if is_blocked_proxy_target(clean_url) {
        return Err("URL flusso radio non valido o non consentito.".to_string());
    }
    let (port, token) = ensure_proxy_server(&app).await?;
    let stream_proxy_url = format!(
        "http://127.0.0.1:{port}/stream?tok={}&sid={}&name={}&url={}",
        encode_query_component(&token),
        encode_query_component(&station_id),
        encode_query_component(&station_name),
        encode_query_component(clean_url)
    );
    let hls_proxy_url = build_hls_proxy_url(port, &token, clean_url);
    Ok(RadioProxyUrls {
        stream_proxy_url,
        hls_proxy_url,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn separates_legacy_playlists_from_hls_streams() {
        assert!(is_legacy_playlist_url("https://example.com/live.pls"));
        assert!(is_legacy_playlist_url("https://example.com/live.ASX"));
        assert!(!is_legacy_playlist_url("https://example.com/live.m3u8"));
        assert!(!is_legacy_playlist_url("https://example.com/radio.mp3"));

        assert!(is_hls_stream(
            &None,
            "https://example.com/live/master.m3u8?a=1"
        ));
        assert!(is_hls_stream(
            &Some(serde_json::json!(1)),
            "https://example.com/live"
        ));
        assert!(!is_hls_stream(
            &Some(serde_json::json!(0)),
            "https://example.com/radio.mp3"
        ));
    }

    #[test]
    fn extracts_icy_titles_with_apostrophes_entities_and_double_quotes() {
        assert_eq!(
            extract_icy_stream_title(
                "StreamTitle='L&apos;estate sta finendo - Righeira';StreamUrl='';"
            ),
            Some("L'estate sta finendo - Righeira".to_string())
        );
        assert_eq!(
            extract_icy_stream_title("StreamTitle=\"Blinding Lights - The Weeknd\";"),
            Some("Blinding Lights - The Weeknd".to_string())
        );
        assert_eq!(
            extract_icy_stream_title("StreamTitle='Rock &amp; Roll';"),
            Some("Rock & Roll".to_string())
        );
        assert_eq!(extract_icy_stream_title("StreamTitle='';"), None);
    }

    #[test]
    fn parses_radio_artist_and_title_and_rejects_slogans() {
        assert_eq!(
            parse_radio_artist_and_title("RADIO 105 - VASCO ROSSI - ALBACHIARA", "Radio 105"),
            Some(("Vasco Rossi".to_string(), "Albachiara".to_string()))
        );
        assert_eq!(
            parse_radio_artist_and_title("In onda: Ligabue: Certe notti", "RDS"),
            Some(("Ligabue".to_string(), "Certe notti".to_string()))
        );
        assert_eq!(
            parse_radio_artist_and_title("RDS 100% GRANDI SUCCESSI", "RDS"),
            None
        );
        assert_eq!(
            parse_radio_artist_and_title("Radio Deejay", "Radio Deejay"),
            None
        );
        assert_eq!(
            parse_radio_artist_and_title("In diretta", "RAI Radio 1"),
            None
        );
    }

    #[test]
    fn parses_unitedradio_tilde_icy_metadata_with_album_and_duration() {
        let raw = "FALL OUT BOY~ACES~ACES - SINGLE~2026~~209~2026-12-25T20:33:36~2026-12-25T20:33:36~Virgin Radio";
        let meta = parse_radio_metadata(raw, "Virgin Radio").expect("expected parsed metadata");
        assert_eq!(meta.artist, "Fall Out Boy");
        assert_eq!(meta.title, "ACES");
        assert_eq!(meta.album.as_deref(), Some("Aces - Single"));
        assert_eq!(meta.duration_sec, Some(209));

        let station_pref = "Virgin Radio~Song Title~~2026~~180~2026-12-25T10:00:00~2026-12-25T10:00:00~Virgin Radio";
        let meta2 = parse_radio_metadata(station_pref, "Virgin Radio").expect("expected title");
        assert_eq!(meta2.artist, "");
        assert_eq!(meta2.title, "Song Title");
        assert_eq!(meta2.duration_sec, Some(180));

        assert_eq!(
            parse_radio_metadata("Virgin Radio~SPOT~2026~~30", "Virgin Radio"),
            None
        );
    }

    #[test]
    fn rewrites_hls_playlist_entries_and_tag_uris() {
        let playlist = "\
#EXTM3U
#EXT-X-VERSION:3
#EXT-X-KEY:METHOD=AES-128,URI=\"keys/enc.key\"
#EXTINF:6.0,
seg_001.ts
variant/audio.m3u8?q=1
";
        let out = rewrite_hls_playlist(
            playlist,
            "https://cdn.example.com/live/master.m3u8",
            41234,
            "abc",
        );
        assert!(out.contains("http://127.0.0.1:41234/hls?tok=abc&url=https%3A%2F%2Fcdn.example.com%2Flive%2Fkeys%2Fenc.key"));
        assert!(out.contains("http://127.0.0.1:41234/hls?tok=abc&url=https%3A%2F%2Fcdn.example.com%2Flive%2Fseg_001.ts"));
        assert!(out.contains("http://127.0.0.1:41234/hls?tok=abc&url=https%3A%2F%2Fcdn.example.com%2Flive%2Fvariant%2Faudio.m3u8%3Fq%3D1"));
    }

    #[test]
    fn blocks_local_and_private_proxy_targets() {
        assert!(is_blocked_proxy_target("http://127.0.0.1:8080/a.mp3"));
        assert!(is_blocked_proxy_target("http://localhost/test.mp3"));
        assert!(is_blocked_proxy_target("http://192.168.1.5/stream"));
        assert!(is_blocked_proxy_target("file:///C:/Windows/win.ini"));
        assert!(!is_blocked_proxy_target(
            "https://icestreaming.rai.it/1.mp3"
        ));
        assert!(!is_blocked_proxy_target(
            "http://icy.unitedradio.it/Radio105.mp3"
        ));
    }

    #[test]
    fn handles_query_extraction_and_station_scoring() {
        let q = "tok=abc123&sid=rai-radio-1&url=https%3A%2F%2Ficestreaming.rai.it%2F1.mp3";
        assert_eq!(extract_query_param(q, "tok"), Some("abc123".to_string()));
        assert_eq!(
            extract_query_param(q, "url"),
            Some("https://icestreaming.rai.it/1.mp3".to_string())
        );

        let terms = expand_query_norms("Radio m20", &["m2o".to_string()]);
        assert!(terms.iter().any(|t| t == "m2o"));
        assert!(
            score_name_against_terms(&["rairadio1".to_string()], "RAI Radio 1", "RAI Radio 1")
                > 200
        );
        assert!(
            score_name_against_terms(&["rairadio1".to_string()], "RAI Radio 1", "Radio 1") < 200
        );
    }

    #[test]
    fn normalizes_stream_mime_types_and_detects_html() {
        assert_eq!(normalize_stream_content_type("audio/aacp"), "audio/aac");
        assert_eq!(
            normalize_stream_content_type("audio/aacp; charset=utf-8"),
            "audio/aac; charset=utf-8"
        );
        assert_eq!(
            normalize_stream_content_type("application/octet-stream"),
            "audio/mpeg"
        );
        assert_eq!(
            normalize_stream_content_type("audio/mpeg\r\nX: y"),
            "audio/mpeg"
        );
        assert_eq!(normalize_stream_content_type("audio/ogg"), "audio/ogg");
        assert!(is_html_content_type("text/html; charset=utf-8"));
        assert!(!is_html_content_type("audio/mpeg"));
    }

    #[test]
    fn detects_extm3u_manifest_with_leading_whitespace() {
        assert!(looks_like_hls_manifest(b"#EXTM3U\n#EXT-X-VERSION:3\n"));
        assert!(looks_like_hls_manifest(b"  \r\n#extm3u\n"));
        assert!(!looks_like_hls_manifest(b"ID3\x04\x00\x00\x00\x00"));
        assert!(!looks_like_hls_manifest(b""));
    }

    #[test]
    fn formats_http_chunked_frames_correctly() {
        assert_eq!(format_chunked_frame(b""), Vec::<u8>::new());
        assert_eq!(
            format_chunked_frame(b"0123456789abcdef"),
            b"10\r\n0123456789abcdef\r\n"
        );
    }

    #[test]
    fn normalizes_extended_audio_mime_aliases() {
        assert_eq!(normalize_stream_content_type("audio/x-aac"), "audio/aac");
        assert_eq!(normalize_stream_content_type("audio/mp3"), "audio/mpeg");
        assert_eq!(normalize_stream_content_type("audio/x-mp3"), "audio/mpeg");
        assert_eq!(normalize_stream_content_type("audio/x-mpeg"), "audio/mpeg");
        assert_eq!(
            normalize_stream_content_type("binary/octet-stream"),
            "audio/mpeg"
        );
    }

    #[test]
    fn skips_proxy_retries_only_for_permanent_not_found_statuses() {
        assert!(should_retry_stream_status(reqwest::StatusCode::FORBIDDEN));
        assert!(should_retry_stream_status(reqwest::StatusCode::BAD_REQUEST));
        assert!(should_retry_stream_status(
            reqwest::StatusCode::NOT_ACCEPTABLE
        ));
        assert!(!should_retry_stream_status(reqwest::StatusCode::NOT_FOUND));
        assert!(!should_retry_stream_status(reqwest::StatusCode::GONE));
    }

    #[test]
    fn validates_radiobrowser_catalog_cache_freshness_ttl() {
        let ttl = 48 * 3600;
        assert!(!is_catalog_cache_fresh(0, 10_000, ttl));
        assert!(is_catalog_cache_fresh(10_000, 10_000 + 3600, ttl));
        assert!(is_catalog_cache_fresh(10_000, 10_000 + ttl - 1, ttl));
        assert!(!is_catalog_cache_fresh(10_000, 10_000 + ttl, ttl));
        assert!(!is_catalog_cache_fresh(10_000, 10_000 + ttl + 500, ttl));
    }

    #[test]
    fn sanitizes_catalog_favicons_and_rejects_local_or_invalid_urls() {
        assert_eq!(
            sanitize_catalog_favicon(Some(" https://cdn.example.com/logo.png ")),
            Some("https://cdn.example.com/logo.png".to_string())
        );
        assert_eq!(
            sanitize_catalog_favicon(Some("http://127.0.0.1/a.png")),
            None
        );
        assert_eq!(sanitize_catalog_favicon(Some("javascript:alert(1)")), None);
        assert_eq!(sanitize_catalog_favicon(Some("   ")), None);
        assert_eq!(sanitize_catalog_favicon(None), None);
    }

    #[test]
    fn converts_catalog_station_and_skips_legacy_playlists() {
        let legacy = RadioBrowserStation {
            name: Some("Old PLS".to_string()),
            url_resolved: Some("https://example.com/listen.pls".to_string()),
            url: None,
            ..Default::default()
        };
        assert!(to_catalog_item(&legacy).is_none());

        let ok = RadioBrowserStation {
            name: Some("Radio Rock".to_string()),
            url_resolved: Some("https://stream.example.com/rock.mp3".to_string()),
            codec: Some("mp3".to_string()),
            bitrate: Some(128),
            countrycode: Some("it".to_string()),
            favicon: Some("https://cdn.example.com/rock.png".to_string()),
            tags: Some("rock, classic, italy, extra".to_string()),
            votes: Some(42),
            ..Default::default()
        };
        let item = to_catalog_item(&ok).unwrap();
        assert_eq!(item.name, "Radio Rock");
        assert_eq!(item.codec, "MP3");
        assert_eq!(item.bitrate, 128);
        assert_eq!(item.country_code, "IT");
        assert_eq!(item.tags, "rock · classic · italy");
        assert!(!item.is_hls);
    }

    #[test]
    fn filters_ranks_and_deduplicates_catalog_search_results() {
        let list = vec![
            RadioBrowserStation {
                name: Some("Radio Deejay".to_string()),
                url_resolved: Some("https://stream.example.com/dj.mp3".to_string()),
                codec: Some("MP3".to_string()),
                bitrate: Some(128),
                countrycode: Some("IT".to_string()),
                votes: Some(500),
                lastcheckok: Some(serde_json::json!(1)),
                ..Default::default()
            },
            RadioBrowserStation {
                name: Some("Radio Deejay Backup".to_string()),
                url_resolved: Some("https://stream.example.com/dj.mp3".to_string()), // dup URL
                codec: Some("MP3".to_string()),
                countrycode: Some("IT".to_string()),
                votes: Some(10),
                ..Default::default()
            },
            RadioBrowserStation {
                name: Some("BBC Radio 1".to_string()),
                url_resolved: Some("https://stream.example.com/bbc1.m3u8".to_string()),
                codec: Some("AAC".to_string()),
                countrycode: Some("GB".to_string()),
                votes: Some(900),
                lastcheckok: Some(serde_json::json!(1)),
                ..Default::default()
            },
        ];

        let it_only = filter_and_rank_catalog_items(&list, "", true, 10);
        assert_eq!(it_only.len(), 1);
        assert_eq!(it_only[0].name, "Radio Deejay");

        let global_search = filter_and_rank_catalog_items(&list, "bbc", false, 10);
        assert_eq!(global_search.len(), 1);
        assert_eq!(global_search[0].name, "BBC Radio 1");
        assert!(global_search[0].is_hls);
    }

    #[test]
    fn sniffs_real_audio_mime_from_magic_bytes() {
        assert_eq!(
            sniff_audio_content_type(&[0xFF, 0xF1, 0x50, 0x80], "audio/mpeg"),
            "audio/aac"
        );
        assert_eq!(
            sniff_audio_content_type(&[0xFF, 0xF9, 0x4C, 0x40], "application/octet-stream"),
            "audio/aac"
        );
        assert_eq!(
            sniff_audio_content_type(b"OggS\x00\x02", "application/octet-stream"),
            "audio/ogg"
        );
        assert_eq!(
            sniff_audio_content_type(b"fLaC\x00\x00", "application/octet-stream"),
            "audio/flac"
        );
        assert_eq!(
            sniff_audio_content_type(b"ID3\x04\x00", "application/octet-stream"),
            "audio/mpeg"
        );
        assert_eq!(
            sniff_audio_content_type(&[0xFF, 0xFB, 0x90, 0x64], "application/octet-stream"),
            "audio/mpeg"
        );
    }

    #[test]
    fn parses_curl_http_redirect_icy_and_raw_headers() {
        let icy_buf = b"ICY 200 OK\r\nicy-name:Virgin Radio\r\ncontent-type:audio/aacp\r\nicy-metaint:16000\r\n\r\n\xFF\xF1";
        match parse_curl_response_headers(icy_buf, "https://icy.unitedradio.it/um1026.mp3") {
            CurlHeaderParse::Ready {
                status,
                content_type,
                icy_name,
                metaint,
                final_url,
                body_offset,
            } => {
                assert_eq!(status, 200);
                assert_eq!(content_type, "audio/aacp");
                assert_eq!(icy_name.as_deref(), Some("Virgin Radio"));
                assert_eq!(metaint, Some(16000));
                assert_eq!(final_url, "https://icy.unitedradio.it/um1026.mp3");
                assert_eq!(&icy_buf[body_offset..], b"\xFF\xF1");
            }
            other => panic!("Expected Ready, got {other:?}"),
        }

        let redir_buf = b"HTTP/1.1 302 Found\r\nLocation: https://cdn.example.com/live.mp3\r\n\r\nHTTP/2 200\r\ncontent-type: audio/mpeg\r\n\r\nID3";
        match parse_curl_response_headers(redir_buf, "https://origin.example.com/start.mp3") {
            CurlHeaderParse::Ready {
                status,
                content_type,
                final_url,
                body_offset,
                ..
            } => {
                assert_eq!(status, 200);
                assert_eq!(content_type, "audio/mpeg");
                assert_eq!(final_url, "https://cdn.example.com/live.mp3");
                assert_eq!(&redir_buf[body_offset..], b"ID3");
            }
            other => panic!("Expected Ready, got {other:?}"),
        }

        let raw_buf = b"ID3\x04\x00\x00\x00";
        assert!(matches!(
            parse_curl_response_headers(raw_buf, "https://example.com/raw"),
            CurlHeaderParse::Ready {
                status: 200,
                body_offset: 0,
                ..
            }
        ));

        let err_buf = b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n";
        assert_eq!(
            parse_curl_response_headers(err_buf, "https://example.com/no"),
            CurlHeaderParse::Error("HTTP 403".to_string())
        );

        let partial = b"HTTP/1.1 200 OK\r\nContent-Type: audio/mpeg\r\n";
        assert_eq!(
            parse_curl_response_headers(partial, "https://example.com/p"),
            CurlHeaderParse::NeedMore
        );
    }

    #[test]
    fn recognizes_icy_legacy_reqwest_errors() {
        assert!(is_icy_legacy_error("risposta ICY legacy non standard HTTP"));
        assert!(is_icy_legacy_error("error: invalid HTTP version parsed"));
        assert!(!is_icy_legacy_error("timeout connessione server"));
    }

    #[test]
    fn collects_only_https_candidates_when_https_only_is_enabled() {
        let sample = vec![
            RadioBrowserStation {
                name: Some("Radio Test".to_string()),
                url: Some("http://legacy.example.com/live.mp3".to_string()),
                url_resolved: Some("http://legacy.example.com/resolved.mp3".to_string()),
                favicon: None,
                countrycode: Some("IT".to_string()),
                codec: Some("MP3".to_string()),
                bitrate: Some(128),
                votes: Some(100),
                clickcount: Some(200),
                lastcheckok: Some(serde_json::json!(1)),
                hls: Some(serde_json::json!(0)),
                tags: None,
            },
            RadioBrowserStation {
                name: Some("Radio Test".to_string()),
                url: Some("HTTPS://cdn.example.com/alt.mp3".to_string()),
                url_resolved: Some("https://cdn.example.com/live.mp3".to_string()),
                favicon: None,
                countrycode: Some("IT".to_string()),
                codec: Some("AAC".to_string()),
                bitrate: Some(128),
                votes: Some(50),
                clickcount: Some(100),
                lastcheckok: Some(serde_json::json!(1)),
                hls: Some(serde_json::json!(0)),
                tags: None,
            },
        ];
        let terms = expand_query_norms("Radio Test", &[]);

        let mut https_only_out = Vec::new();
        collect_candidate_urls(
            &sample,
            &terms,
            "Radio Test",
            90,
            &[],
            true,
            &mut https_only_out,
        );
        assert_eq!(https_only_out.len(), 2);
        assert!(https_only_out.iter().all(|c| is_https_stream_url(&c.url)));

        let mut all_out = Vec::new();
        collect_candidate_urls(&sample, &terms, "Radio Test", 90, &[], false, &mut all_out);
        assert_eq!(all_out.len(), 4);
    }

    #[test]
    fn deserializes_radio_stream_query_with_safe_defaults() {
        let minimal: RadioStreamQuery =
            serde_json::from_str(r#"{"id":"rds","name":"RDS"}"#).unwrap();
        assert!(!minimal.https_only);
        assert!(minimal.allow_live_search);
        assert!(minimal.aliases.is_empty());
        assert!(minimal.exclude_urls.is_empty());

        let explicit: RadioStreamQuery = serde_json::from_str(
            r#"{"id":"rds","name":"RDS","httpsOnly":true,"allowLiveSearch":false}"#,
        )
        .unwrap();
        assert!(explicit.https_only);
        assert!(!explicit.allow_live_search);
    }

    #[test]
    fn resets_upstream_reconnect_budget_only_after_stable_audio_bytes() {
        assert!(!should_reset_reconnect_budget(0));
        assert!(!should_reset_reconnect_budget(64 * 1024));
        assert!(!should_reset_reconnect_budget(RECONNECT_STABLE_BYTES - 1));
        assert!(should_reset_reconnect_budget(RECONNECT_STABLE_BYTES));
        assert!(should_reset_reconnect_budget(RECONNECT_STABLE_BYTES + 4096));
        assert!(!should_reset_reconnect_budget_with_elapsed(
            RECONNECT_STABLE_BYTES,
            Duration::from_secs(10),
        ));
        assert!(!should_reset_reconnect_budget_with_elapsed(
            RECONNECT_STABLE_BYTES - 1,
            RECONNECT_STABLE_ELAPSED,
        ));
        assert!(should_reset_reconnect_budget_with_elapsed(
            RECONNECT_STABLE_BYTES,
            RECONNECT_STABLE_ELAPSED,
        ));
    }
}
