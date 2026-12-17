use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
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
        .user_agent("WinDynamicIsland/0.43.0 (https://github.com/doplacella/win-dynamic-island)")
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
