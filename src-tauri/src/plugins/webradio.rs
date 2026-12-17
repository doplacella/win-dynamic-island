use super::lyrics::{fetch_lyrics_once, LyricsPayload};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::fs;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Manager};

const TVITALIA_REPO: &str = "maginetweb-arch/TVITALIA";
const CACHE_FILENAME: &str = "tvitalia_icons_cache.json";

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

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RadioStreamQuery {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RadioStreamMatch {
    pub station_id: String,
    pub name: String,
    pub url_resolved: String,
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

#[derive(Deserialize)]
struct RadioBrowserStation {
    name: Option<String>,
    url_resolved: Option<String>,
    url: Option<String>,
    codec: Option<String>,
    bitrate: Option<u32>,
    hls: Option<serde_json::Value>,
    votes: Option<i64>,
}

fn cache_file_path(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&dir);
    dir.join(CACHE_FILENAME)
}

fn percent_encode_path(path: &str) -> String {
    path.split('/')
        .map(|seg| {
            let mut out = String::with_capacity(seg.len());
            for b in seg.bytes() {
                let unreserved = b.is_ascii_alphanumeric()
                    || matches!(b, b'-' | b'_' | b'.' | b'~');
                if unreserved {
                    out.push(b as char);
                } else {
                    out.push_str(&format!("%{b:02X}"));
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

fn build_http_client(timeout_secs: u64) -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(timeout_secs))
<<<<<<< HEAD
        .user_agent("WinDynamicIsland/0.47.1 (https://github.com/doplacella/win-dynamic-island)")
=======
        .user_agent("WinDynamicIsland/0.47.0 (https://github.com/doplacella/win-dynamic-island)")
>>>>>>> e67eb95594d59bc8805c5418bd1a988175a05440
        .build()
        .unwrap_or_else(|_| reqwest::Client::new())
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
    let tree_url = format!(
        "https://api.github.com/repos/{TVITALIA_REPO}/git/trees/{branch}?recursive=1"
    );
    let resp = client
        .get(&tree_url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Impossibile contattare GitHub per {TVITALIA_REPO}: {e}"))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let err_msg = if status.as_u16() == 403 || status.as_u16() == 429 {
            "Limite richieste GitHub API raggiunto temporaneamente. Riprova tra qualche minuto.".to_string()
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
            let file_name = n
                .path
                .rsplit('/')
                .next()
                .unwrap_or(&n.path)
                .to_string();
            let encoded = percent_encode_path(&n.path);
            let raw_url = format!(
                "https://raw.githubusercontent.com/{TVITALIA_REPO}/{branch}/{encoded}"
            );
            TvItaliaIconEntry {
                name: file_name,
                path: n.path,
                url: raw_url,
            }
        })
        .collect();

    icons.sort_by(|a, b| a.path.to_lowercase().cmp(&b.path.to_lowercase()));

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

fn is_hls_flag(hls: &Option<serde_json::Value>, url: &str) -> bool {
    let low_url = url.to_ascii_lowercase();
    if low_url.contains(".m3u8") || low_url.contains(".pls") || low_url.ends_with(".asx") {
        return true;
    }
    match hls {
        Some(serde_json::Value::Number(n)) => n.as_u64() == Some(1),
        Some(serde_json::Value::String(s)) => s.trim() == "1",
        Some(serde_json::Value::Bool(b)) => *b,
        _ => false,
    }
}

fn score_radio_match(target_norm: &str, target_raw: &str, candidate: &RadioBrowserStation) -> i32 {
    let Some(raw_name) = candidate.name.as_deref() else {
        return -1000;
    };
    let stream = candidate
        .url_resolved
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .or(candidate.url.as_deref())
        .unwrap_or("")
        .trim();
    if !stream.starts_with("http://") && !stream.starts_with("https://") {
        return -1000;
    }
    if is_hls_flag(&candidate.hls, stream) {
        return -1000;
    }

    let cand_norm = normalize_match_token(raw_name);
    if cand_norm.is_empty() {
        return -1000;
    }

    let mut score: i32 = 0;
    if cand_norm == target_norm {
        score += 300;
    } else if cand_norm.starts_with(target_norm) {
        let extra = (cand_norm.len().saturating_sub(target_norm.len()) as i32).min(40);
        score += 190 - extra * 2;
    } else if cand_norm.contains(target_norm) {
        let extra = (cand_norm.len().saturating_sub(target_norm.len()) as i32).min(50);
        score += 130 - extra;
    } else {
        // Confronto token base senza "radio"
        let t_no_radio = target_norm.replace("radio", "");
        let c_no_radio = cand_norm.replace("radio", "");
        if t_no_radio.len() >= 3 && c_no_radio == t_no_radio {
            score += 220;
        } else if t_no_radio.len() >= 3 && c_no_radio.contains(&t_no_radio) {
            score += 90;
        } else {
            return -1000;
        }
    }

    // Evita di confondere "RAI 1" TV o "Radio 1" esteri quando si cerca "RAI Radio 1"
    let t_low = target_raw.to_ascii_lowercase();
    let c_low = raw_name.to_ascii_lowercase();
    if t_low.contains("rai") && !c_low.contains("rai") {
        score -= 120;
    }

    // Preferisci flussi HTTPS e codec MP3/AAC ampiamente supportati da Chromium/WebView2
    if stream.starts_with("https://") {
        score += 20;
    }
    let codec = candidate
        .codec
        .as_deref()
        .unwrap_or("")
        .to_ascii_uppercase();
    if codec.contains("MP3") {
        score += 25;
    } else if codec.contains("AAC") {
        score += 20;
    } else if codec.contains("OGG") {
        score += 10;
    }

    let votes = candidate.votes.unwrap_or(0).clamp(0, 500) as i32;
    score += (votes / 10).min(35);

    score
}

#[tauri::command]
pub async fn lookup_italian_radio_streams(
    stations: Vec<RadioStreamQuery>,
) -> Result<Vec<RadioStreamMatch>, String> {
    if stations.is_empty() {
        return Ok(Vec::new());
    }

    let client = build_http_client(12);
    let mirrors = [
        "https://de1.api.radio-browser.info",
        "https://nl1.api.radio-browser.info",
        "https://at1.api.radio-browser.info",
    ];

    let mut catalog: Option<Vec<RadioBrowserStation>> = None;
    let mut last_err = String::new();

    for mirror in mirrors {
        let url = format!(
            "{mirror}/json/stations/search?countrycode=IT&hidebroken=true&order=votes&reverse=true&limit=300"
        );
        match client.get(&url).send().await {
            Ok(resp) if resp.status().is_success() => {
                match resp.json::<Vec<RadioBrowserStation>>().await {
                    Ok(list) if !list.is_empty() => {
                        catalog = Some(list);
                        break;
                    }
                    Ok(_) => last_err = "Elenco vuoto ricevuto da Radio Browser.".to_string(),
                    Err(e) => last_err = format!("Errore parsing Radio Browser: {e}"),
                }
            }
            Ok(resp) => last_err = format!("HTTP {} da {mirror}", resp.status()),
            Err(e) => last_err = format!("Errore connessione a {mirror}: {e}"),
        }
    }

    let list = catalog.ok_or_else(|| {
        format!("Impossibile recuperare i flussi radio italiani ({last_err})")
    })?;

    let mut matches: Vec<RadioStreamMatch> = Vec::new();
    for query in stations {
        let norm = normalize_match_token(&query.name);
        if norm.is_empty() {
            continue;
        }

        let mut best: Option<(i32, &RadioBrowserStation)> = None;
        for cand in &list {
            let s = score_radio_match(&norm, &query.name, cand);
            if s >= 90 && best.map(|(bs, _)| s > bs).unwrap_or(true) {
                best = Some((s, cand));
            }
        }

        if let Some((_, win)) = best {
            let resolved = win
                .url_resolved
                .as_deref()
                .filter(|u| !u.trim().is_empty())
                .or(win.url.as_deref())
                .unwrap_or("")
                .trim()
                .to_string();
            if !resolved.is_empty() {
                matches.push(RadioStreamMatch {
                    station_id: query.id,
                    name: win.name.clone().unwrap_or(query.name),
                    url_resolved: resolved,
                    codec: win.codec.clone().unwrap_or_default(),
                    bitrate: win.bitrate.unwrap_or(0),
                });
            }
        }
    }

    Ok(matches)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RadioNowPlayingPayload {
    pub stream_url: String,
    pub raw_title: Option<String>,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub supports_icy: bool,
    pub icy_name: Option<String>,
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
    let needle = "streamtitle='";
    let start_idx = lower.find(needle)?;
    let rest = &meta_block[start_idx + needle.len()..];

    // Cerca il terminatore "';" per non troncare apostrofi italiani/inglesi interni (es. L'estate, I'm)
    let end_idx = rest.find("';").or_else(|| rest.rfind('\''))?;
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
    ];
    if slogan_markers.iter().any(|m| low.contains(m)) {
        return true;
    }

    false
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
                    "DJ" | "RMC" | "RDS" | "RTL" | "RAI" | "TV" | "FM" | "UK" | "USA" | "II" | "III" | "IV" | "OK" | "AC" | "DC" | "VIP"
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

fn parse_radio_artist_and_title(raw: &str, station_name: &str) -> Option<(String, String)> {
    let normalized = raw
        .replace(" – ", " - ")
        .replace(" — ", " - ")
        .replace(" | ", " - ");
    let trimmed = normalized.trim().trim_matches('-').trim();
    if is_non_song_slogan(trimmed, station_name) {
        return None;
    }

    if let Some((left, right)) = trimmed.split_once(" - ") {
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
        let nice_t = maybe_soft_title_case(&t);
        let nice_a = maybe_soft_title_case(&a);
        return Some((nice_a, nice_t));
    }

    // Nessun separatore: se è solo una frase generica troppo lunga/corta evita falsi positivi
    if trimmed.len() >= 3 {
        Some((String::new(), maybe_soft_title_case(trimmed)))
    } else {
        None
    }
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

    let client = build_http_client(5);
    let mut resp = client
        .get(&url)
        .header("Icy-MetaData", "1")
        .header("Accept", "*/*")
        .header("Connection", "close")
        .send()
        .await
        .map_err(|e| format!("Errore lettura metadati stream: {e}"))?;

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
            stream_url: url,
            raw_title: None,
            title: None,
            artist: None,
            supports_icy: false,
            icy_name,
        });
    };

    // Parser streaming leggero: legge solo fino a 3 blocchi metadati (max 320 KB) e chiude subito la socket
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
                        if blocks_checked >= 3 {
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
                        if blocks_checked >= 3 {
                            return;
                        }
                    } else {
                        meta_bytes_remaining = Some(meta_len);
                        meta_buf.clear();
                    }
                }
            }

            if total_read >= 320 * 1024 {
                return;
            }
        }
    };

    let _ = tokio::time::timeout(Duration::from_secs(4), read_future).await;
    drop(resp);

    let (artist, title) = match found_raw.as_deref() {
        Some(raw) => match parse_radio_artist_and_title(raw, &station_name) {
            Some((a, t)) => (
                if a.is_empty() { None } else { Some(a) },
                Some(t),
            ),
            None => (None, None),
        },
        None => (None, None),
    };

    Ok(RadioNowPlayingPayload {
        stream_url: url,
        raw_title: found_raw,
        title,
        artist,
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
) -> LyricsPayload {
    const MAX_RADIO_LYRICS_CACHE: usize = 30;
    let clean_title = title.trim().to_string();
    let clean_artist = artist.trim().to_string();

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
    let fetched = fetch_lyrics_once(&client, &track_key, &clean_title, &clean_artist, "", 0).await;

    {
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
