use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::Notify;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LyricLine {
    pub time_ms: u64,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LyricsPayload {
    pub track_key: String,
    pub status: String, // "idle" | "loading" | "synced" | "plain" | "not_found"
    pub instrumental: bool,
    pub lines: Vec<LyricLine>,
}

impl Default for LyricsPayload {
    fn default() -> Self {
        Self {
            track_key: String::new(),
            status: "idle".to_string(),
            instrumental: false,
            lines: Vec::new(),
        }
    }
}

#[derive(Clone, Debug, PartialEq)]
struct LyricsQuery {
    track_key: String,
    title: String,
    artist: String,
    album: String,
    duration_sec: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LrcLibRecord {
    synced_lyrics: Option<String>,
    plain_lyrics: Option<String>,
    instrumental: Option<bool>,
}

pub struct LyricsCoordinator {
    pub current: Arc<Mutex<LyricsPayload>>,
    pending: Arc<Mutex<Option<LyricsQuery>>>,
    notify: Arc<Notify>,
}

impl LyricsCoordinator {
    pub fn new(app: AppHandle) -> Arc<Self> {
        let current = Arc::new(Mutex::new(LyricsPayload::default()));
        let pending: Arc<Mutex<Option<LyricsQuery>>> = Arc::new(Mutex::new(None));
        let notify = Arc::new(Notify::new());

        let coord = Arc::new(Self {
            current: current.clone(),
            pending: pending.clone(),
            notify: notify.clone(),
        });

        tauri::async_runtime::spawn(async move {
            let client = reqwest::Client::builder()
                .timeout(Duration::from_secs(8))
                .user_agent("WinDynamicIsland/0.16.0 (https://github.com/win-dynamic-island)")
                .build()
                .unwrap_or_else(|_| reqwest::Client::new());

            let mut cache: HashMap<String, LyricsPayload> = HashMap::new();

            loop {
                notify.notified().await;

                loop {
                    let next_query = pending.lock().unwrap().take();
                    let Some(query) = next_query else {
                        break;
                    };

                    if query.track_key.is_empty() {
                        let idle = LyricsPayload::default();
                        let mut guard = current.lock().unwrap();
                        if *guard != idle {
                            *guard = idle.clone();
                            let _ = app.emit("smtc:lyrics", &idle);
                        }
                        continue;
                    }

                    if let Some(cached) = cache.get(&query.track_key) {
                        let mut guard = current.lock().unwrap();
                        if *guard != *cached {
                            *guard = cached.clone();
                            let _ = app.emit("smtc:lyrics", cached);
                        }
                        continue;
                    }

                    let loading = LyricsPayload {
                        track_key: query.track_key.clone(),
                        status: "loading".to_string(),
                        instrumental: false,
                        lines: Vec::new(),
                    };
                    {
                        let mut guard = current.lock().unwrap();
                        *guard = loading.clone();
                        let _ = app.emit("smtc:lyrics", &loading);
                    }

                    let fetched = fetch_lyrics_for_track(&client, &query).await;
                    cache.insert(query.track_key.clone(), fetched.clone());

                    let mut guard = current.lock().unwrap();
                    if guard.track_key == query.track_key {
                        *guard = fetched.clone();
                        let _ = app.emit("smtc:lyrics", &fetched);
                    }
                }
            }
        });

        coord
    }

    pub fn request_track(
        &self,
        track_key: &str,
        title: &str,
        artist: &str,
        album: &str,
        duration_sec: u64,
        app: &AppHandle,
    ) {
        if track_key.is_empty() {
            let mut guard = self.current.lock().unwrap();
            if guard.status != "idle" {
                *guard = LyricsPayload::default();
                let _ = app.emit("smtc:lyrics", &*guard);
            }
            return;
        }

        {
            let guard = self.current.lock().unwrap();
            if guard.track_key == track_key && guard.status != "idle" {
                return;
            }
        }

        *self.pending.lock().unwrap() = Some(LyricsQuery {
            track_key: track_key.to_string(),
            title: title.to_string(),
            artist: artist.to_string(),
            album: album.to_string(),
            duration_sec,
        });
        self.notify.notify_one();
    }
}

fn clean_metadata_text(raw: &str) -> String {
    let mut s = raw.trim().to_string();
    for marker in [
        "(Official Video)",
        "(Official Music Video)",
        "(Official Audio)",
        "(Official Lyric Video)",
        "(Lyric Video)",
        "(Lyrics)",
        "[Official Video]",
        "[Official Audio]",
        "[Lyrics]",
        "(Audio)",
        "(Remastered)",
    ] {
        if let Some(idx) = s.to_lowercase().find(&marker.to_lowercase()) {
            s = s[..idx].trim().to_string();
        }
    }
    s
}

fn split_combined_title_artist(title: &str, artist: &str) -> (String, String) {
    let clean_title = clean_metadata_text(title);
    let clean_artist = clean_metadata_text(artist);

    if let Some((left, right)) = clean_title.split_once(" - ") {
        let l = left.trim();
        let r = right.trim();
        if !l.is_empty() && !r.is_empty() {
            return (r.to_string(), l.to_string());
        }
    }

    (clean_title, clean_artist)
}

async fn fetch_lyrics_for_track(client: &reqwest::Client, query: &LyricsQuery) -> LyricsPayload {
    let (norm_title, norm_artist) = split_combined_title_artist(&query.title, &query.artist);
    let clean_album = clean_metadata_text(&query.album);

    // 1. Ricerca precisa su LRCLIB (/api/get)
    let mut params: Vec<(&str, String)> = vec![
        ("track_name", norm_title.clone()),
        ("artist_name", norm_artist.clone()),
    ];
    if !clean_album.is_empty() {
        params.push(("album_name", clean_album));
    }
    if query.duration_sec > 0 {
        params.push(("duration", query.duration_sec.to_string()));
    }

    if let Ok(resp) = client
        .get("https://lrclib.net/api/get")
        .query(&params)
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(rec) = resp.json::<LrcLibRecord>().await {
                if let Some(payload) = record_to_payload(&query.track_key, rec, query.duration_sec) {
                    return payload;
                }
            }
        }
    }

    // 2. Fallback ricerca testuale su LRCLIB (/api/search)
    let search_q = if norm_artist.is_empty() {
        norm_title.clone()
    } else {
        format!("{norm_artist} {norm_title}")
    };

    if let Ok(resp) = client
        .get("https://lrclib.net/api/search")
        .query(&[("q", search_q)])
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(records) = resp.json::<Vec<LrcLibRecord>>().await {
                for rec in records {
                    if let Some(payload) =
                        record_to_payload(&query.track_key, rec, query.duration_sec)
                    {
                        return payload;
                    }
                }
            }
        }
    }

    LyricsPayload {
        track_key: query.track_key.clone(),
        status: "not_found".to_string(),
        instrumental: false,
        lines: Vec::new(),
    }
}

fn record_to_payload(
    track_key: &str,
    rec: LrcLibRecord,
    duration_sec: u64,
) -> Option<LyricsPayload> {
    if rec.instrumental.unwrap_or(false) {
        return Some(LyricsPayload {
            track_key: track_key.to_string(),
            status: "synced".to_string(),
            instrumental: true,
            lines: vec![LyricLine {
                time_ms: 0,
                text: "♪ Brano strumentale ♪".to_string(),
            }],
        });
    }

    if let Some(ref synced) = rec.synced_lyrics {
        let lines = parse_lrc_lines(synced);
        if !lines.is_empty() {
            return Some(LyricsPayload {
                track_key: track_key.to_string(),
                status: "synced".to_string(),
                instrumental: false,
                lines,
            });
        }
    }

    if let Some(ref plain) = rec.plain_lyrics {
        let raw_lines: Vec<String> = plain
            .lines()
            .map(str::trim)
            .filter(|l| !l.is_empty())
            .map(ToString::to_string)
            .collect();

        if !raw_lines.is_empty() {
            let total_ms = if duration_sec > 0 {
                duration_sec * 1000
            } else {
                (raw_lines.len() as u64) * 3500
            };
            let step_ms = (total_ms / (raw_lines.len() as u64)).max(1500);
            let lines = raw_lines
                .into_iter()
                .enumerate()
                .map(|(idx, text)| LyricLine {
                    time_ms: (idx as u64) * step_ms,
                    text,
                })
                .collect();

            return Some(LyricsPayload {
                track_key: track_key.to_string(),
                status: "plain".to_string(),
                instrumental: false,
                lines,
            });
        }
    }

    None
}

fn parse_lrc_timestamp(tag: &str) -> Option<u64> {
    let (mins_str, sec_part) = tag.split_once(':')?;
    let mins: u64 = mins_str.trim().parse().ok()?;

    let (secs_str, frac_ms) = if let Some((s, frac)) = sec_part.split_once('.') {
        let f_trim = frac.trim();
        let ms = match f_trim.len() {
            0 => 0,
            1 => f_trim.parse::<u64>().ok()? * 100,
            2 => f_trim.parse::<u64>().ok()? * 10,
            _ => f_trim[..3].parse::<u64>().ok()?,
        };
        (s, ms)
    } else {
        (sec_part, 0)
    };

    let secs: u64 = secs_str.trim().parse().ok()?;
    Some(mins * 60_000 + secs * 1000 + frac_ms)
}

fn parse_lrc_lines(lrc: &str) -> Vec<LyricLine> {
    let mut parsed: Vec<LyricLine> = Vec::new();

    for raw_line in lrc.lines() {
        let mut rest = raw_line.trim();
        let mut timestamps: Vec<u64> = Vec::new();

        while rest.starts_with('[') {
            let Some(close_idx) = rest.find(']') else {
                break;
            };
            let tag = &rest[1..close_idx];
            if let Some(ms) = parse_lrc_timestamp(tag) {
                timestamps.push(ms);
                rest = rest[(close_idx + 1)..].trim_start();
            } else {
                break;
            }
        }

        if timestamps.is_empty() {
            continue;
        }

        let lyric_text = rest.trim();
        if lyric_text.is_empty() {
            continue;
        }

        for ts in timestamps {
            parsed.push(LyricLine {
                time_ms: ts,
                text: lyric_text.to_string(),
            });
        }
    }

    parsed.sort_by_key(|line| line.time_ms);
    parsed
}
