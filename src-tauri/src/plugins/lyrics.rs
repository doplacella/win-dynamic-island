use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};
use tokio::sync::Notify;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LyricWord {
    pub time_ms: u64,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LyricLine {
    pub time_ms: u64,
    pub end_time_ms: u64,
    pub text: String,
    pub words: Vec<LyricWord>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LyricsPayload {
    pub track_key: String,
    pub status: String, // "idle" | "loading" | "synced" | "plain" | "not_found"
    pub instrumental: bool,
    pub source_title: Option<String>,
    pub source_artist: Option<String>,
    pub lines: Vec<LyricLine>,
}

impl Default for LyricsPayload {
    fn default() -> Self {
        Self {
            track_key: String::new(),
            status: "idle".to_string(),
            instrumental: false,
            source_title: None,
            source_artist: None,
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
    force_refresh: bool,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct LrcLibRecord {
    track_name: Option<String>,
    artist_name: Option<String>,
    duration: Option<f64>,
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
            let client = crate::http_client::shared_http_client().clone();

            const MAX_LYRICS_CACHE: usize = 50;
            let mut cache: HashMap<String, LyricsPayload> = HashMap::new();
            let mut cache_order: VecDeque<String> = VecDeque::new();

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

                    if query.force_refresh {
                        cache.remove(&query.track_key);
                        cache_order.retain(|k| k != &query.track_key);
                    } else if let Some(cached) = cache.get(&query.track_key) {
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
                        source_title: None,
                        source_artist: None,
                        lines: Vec::new(),
                    };
                    {
                        let mut guard = current.lock().unwrap();
                        *guard = loading.clone();
                        let _ = app.emit("smtc:lyrics", &loading);
                    }

                    let (fetched, cacheable) = fetch_lyrics_for_track(&client, &query).await;
                    if cacheable {
                        if !cache.contains_key(&query.track_key) {
                            if cache_order.len() >= MAX_LYRICS_CACHE {
                                if let Some(oldest) = cache_order.pop_front() {
                                    cache.remove(&oldest);
                                }
                            }
                            cache_order.push_back(query.track_key.clone());
                        }
                        cache.insert(query.track_key.clone(), fetched.clone());
                    }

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
            force_refresh: false,
        });
        self.notify.notify_one();
    }

    pub fn retry_track(
        &self,
        track_key: &str,
        title: &str,
        artist: &str,
        album: &str,
        duration_sec: u64,
    ) {
        if track_key.is_empty() {
            return;
        }
        *self.pending.lock().unwrap() = Some(LyricsQuery {
            track_key: track_key.to_string(),
            title: title.to_string(),
            artist: artist.to_string(),
            album: album.to_string(),
            duration_sec,
            force_refresh: true,
        });
        self.notify.notify_one();
    }
}

fn strip_bracketed_noise(input: &str) -> String {
    let noise_keywords = [
        "official",
        "video",
        "audio",
        "lyric",
        "lyrics",
        "visualizer",
        "remaster",
        "remastered",
        "radio edit",
        "album version",
        "explicit",
        "clean",
        "hd",
        "4k",
        "hq",
        "mv",
        "live",
        "feat.",
        "ft.",
        "featuring",
        "prod.",
    ];

    let mut out = String::with_capacity(input.len());
    let mut chars = input.chars().peekable();

    while let Some(ch) = chars.next() {
        if ch == '(' || ch == '[' {
            let close_ch = if ch == '(' { ')' } else { ']' };
            let mut inner = String::new();
            let mut closed = false;
            for c in chars.by_ref() {
                if c == close_ch {
                    closed = true;
                    break;
                }
                inner.push(c);
            }
            if closed {
                let low = inner.trim().to_ascii_lowercase();
                let is_noise = noise_keywords.iter().any(|kw| low.contains(kw));
                if !is_noise {
                    out.push(ch);
                    out.push_str(&inner);
                    out.push(close_ch);
                }
            } else {
                out.push(ch);
                out.push_str(&inner);
            }
        } else {
            out.push(ch);
        }
    }

    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn clean_metadata_text(raw: &str) -> String {
    let mut s = raw.trim().to_string();

    // Rimuove suffissi canali YouTube Music (" - Topic" o "VEVO")
    if let Some(stripped) = s.strip_suffix(" - Topic") {
        s = stripped.trim().to_string();
    }
    if s.ends_with("VEVO") && s.len() > 4 {
        s = s[..s.len() - 4].trim().to_string();
    }

    // Taglia eventuali suffissi dopo separatori pipe ("Titolo | Official Video")
    if let Some((before_pipe, _)) = s.split_once(" | ") {
        s = before_pipe.trim().to_string();
    }

    s = strip_bracketed_noise(&s);

    // Rimuove eventuali "feat. ..." o "ft. ..." inline non tra parentesi
    for feat_marker in [" feat. ", " ft. ", " featuring ", " Feat. ", " Ft. "] {
        if let Some(idx) = s.find(feat_marker) {
            s = s[..idx].trim().to_string();
        }
    }

    s.trim_matches('-').trim().to_string()
}

fn split_combined_title_artist(title: &str, artist: &str) -> (String, String) {
    let clean_title = clean_metadata_text(title);
    let clean_artist = clean_metadata_text(artist);

    // Se il titolo contiene "Artista - Brano" (tipico di YouTube/browser), estrae entrambi
    if let Some((left, right)) = clean_title.split_once(" - ") {
        let l = left.trim();
        let r = right.trim();
        if !l.is_empty() && !r.is_empty() {
            let artist_is_generic = clean_artist.is_empty()
                || clean_artist.eq_ignore_ascii_case("youtube")
                || clean_artist.eq_ignore_ascii_case("google chrome")
                || clean_artist.eq_ignore_ascii_case("microsoft edge")
                || clean_artist.eq_ignore_ascii_case("mozilla firefox")
                || clean_artist.eq_ignore_ascii_case("brave");

            if artist_is_generic || l.eq_ignore_ascii_case(&clean_artist) {
                return (r.to_string(), l.to_string());
            }
            if r.eq_ignore_ascii_case(&clean_artist) {
                return (l.to_string(), r.to_string());
            }
            return (r.to_string(), l.to_string());
        }
    }

    (clean_title, clean_artist)
}

fn score_lrclib_candidate(
    rec: &LrcLibRecord,
    norm_title: &str,
    norm_artist: &str,
    duration_sec: u64,
) -> i32 {
    let mut score: i32 = 0;

    let has_synced = rec
        .synced_lyrics
        .as_deref()
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    let has_plain = rec
        .plain_lyrics
        .as_deref()
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);

    if has_synced {
        score += 120;
    } else if has_plain {
        score += 40;
    } else if !rec.instrumental.unwrap_or(false) {
        return -1000;
    }

    if let Some(rec_dur) = rec.duration {
        if duration_sec > 0 && rec_dur > 0.0 {
            let diff = (rec_dur - (duration_sec as f64)).abs();
            if diff <= 2.5 {
                score += 75;
            } else if diff <= 6.0 {
                score += 45;
            } else if diff <= 12.0 {
                score += 15;
            } else if diff > 25.0 {
                score -= 55;
            }
        }
    }

    let calc_pair_score = |t: &str, a: &str| -> i32 {
        let mut s = 0i32;
        let target_t = t.to_lowercase();
        let target_a = a.to_lowercase();

        if let Some(ref rt) = rec.track_name {
            let rtl = rt.trim().to_lowercase();
            if !target_t.is_empty() {
                if rtl == target_t {
                    s += 45;
                } else if rtl.contains(&target_t) || target_t.contains(&rtl) {
                    s += 20;
                }
            }
        }

        if let Some(ref ra) = rec.artist_name {
            let ral = ra.trim().to_lowercase();
            if !target_a.is_empty() {
                if ral == target_a {
                    s += 40;
                } else if ral.contains(&target_a) || target_a.contains(&ral) {
                    s += 20;
                }
            }
        }
        s
    };

    let direct_score = calc_pair_score(norm_title, norm_artist);
    let swapped_score = if !norm_title.is_empty() && !norm_artist.is_empty() {
        calc_pair_score(norm_artist, norm_title).saturating_sub(4)
    } else {
        0
    };

    score + direct_score.max(swapped_score)
}

async fn fetch_lyrics_for_track(
    client: &reqwest::Client,
    query: &LyricsQuery,
) -> (LyricsPayload, bool) {
    let (norm_title, norm_artist) = split_combined_title_artist(&query.title, &query.artist);
    let clean_album = clean_metadata_text(&query.album);

    // 1. Ricerca precisa su LRCLIB (/api/get), provando anche l'ordine invertito per le radio ICY
    let mut get_attempts: Vec<(String, String)> = vec![(norm_title.clone(), norm_artist.clone())];
    if query.duration_sec == 0
        && !norm_title.is_empty()
        && !norm_artist.is_empty()
        && norm_title != norm_artist
    {
        get_attempts.push((norm_artist.clone(), norm_title.clone()));
    }

    for (try_title, try_artist) in get_attempts {
        let mut params: Vec<(&str, String)> =
            vec![("track_name", try_title), ("artist_name", try_artist)];
        if !clean_album.is_empty() {
            params.push(("album_name", clean_album.clone()));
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
                    if let Some(payload) =
                        record_to_payload(&query.track_key, rec, query.duration_sec)
                    {
                        return (payload, true);
                    }
                }
            }
        }
    }

    // 2. Ricerca testuale con ranking dei candidati migliori su LRCLIB (/api/search)
    let search_q = if norm_artist.is_empty() {
        norm_title.clone()
    } else {
        format!("{norm_artist} {norm_title}")
    };

    let mut search_definitive = false;
    if let Ok(resp) = client
        .get("https://lrclib.net/api/search")
        .query(&[("q", search_q)])
        .send()
        .await
    {
        let status = resp.status();
        if status.is_success() {
            if let Ok(mut records) = resp.json::<Vec<LrcLibRecord>>().await {
                search_definitive = true;
                records.sort_by_key(|r| {
                    std::cmp::Reverse(score_lrclib_candidate(
                        r,
                        &norm_title,
                        &norm_artist,
                        query.duration_sec,
                    ))
                });
                for rec in records {
                    if let Some(payload) =
                        record_to_payload(&query.track_key, rec, query.duration_sec)
                    {
                        return (payload, true);
                    }
                }
            }
        } else if status == reqwest::StatusCode::NOT_FOUND {
            search_definitive = true;
        }
    }

    (
        LyricsPayload {
            track_key: query.track_key.clone(),
            status: "not_found".to_string(),
            instrumental: false,
            source_title: None,
            source_artist: None,
            lines: Vec::new(),
        },
        search_definitive,
    )
}

pub async fn fetch_lyrics_once_checked(
    client: &reqwest::Client,
    track_key: &str,
    title: &str,
    artist: &str,
    album: &str,
    duration_sec: u64,
) -> (LyricsPayload, bool) {
    let query = LyricsQuery {
        track_key: track_key.to_string(),
        title: title.to_string(),
        artist: artist.to_string(),
        album: album.to_string(),
        duration_sec,
        force_refresh: false,
    };
    fetch_lyrics_for_track(client, &query).await
}

#[allow(dead_code)]
pub async fn fetch_lyrics_once(
    client: &reqwest::Client,
    track_key: &str,
    title: &str,
    artist: &str,
    album: &str,
    duration_sec: u64,
) -> LyricsPayload {
    fetch_lyrics_once_checked(client, track_key, title, artist, album, duration_sec)
        .await
        .0
}

fn finalize_line_end_times(lines: &mut [LyricLine], duration_sec: u64) {
    let track_end_ms = if duration_sec > 0 {
        duration_sec * 1000
    } else {
        lines.last().map(|l| l.time_ms + 5000).unwrap_or(0)
    };

    for i in 0..lines.len() {
        let start = lines[i].time_ms;
        let next_start = if i + 1 < lines.len() {
            lines[i + 1].time_ms
        } else {
            track_end_ms.max(start + 3500)
        };

        // Limita la durata visiva di riempimento della singola strofa a max 8.5s prima di eventuali pause strumentali
        let raw_span = next_start.saturating_sub(start);
        let effective_span = raw_span.clamp(900, 8500);
        lines[i].end_time_ms = start + effective_span;
    }
}

fn record_to_payload(
    track_key: &str,
    rec: LrcLibRecord,
    duration_sec: u64,
) -> Option<LyricsPayload> {
    let source_title = rec.track_name.clone();
    let source_artist = rec.artist_name.clone();
    let eff_duration_sec = if duration_sec > 0 {
        duration_sec
    } else {
        rec.duration.unwrap_or(0.0).round().max(0.0) as u64
    };

    if rec.instrumental.unwrap_or(false) {
        return Some(LyricsPayload {
            track_key: track_key.to_string(),
            status: "synced".to_string(),
            instrumental: true,
            source_title,
            source_artist,
            lines: vec![LyricLine {
                time_ms: 0,
                end_time_ms: eff_duration_sec.max(1) * 1000,
                text: "♪ Brano strumentale ♪".to_string(),
                words: Vec::new(),
            }],
        });
    }

    if let Some(ref synced) = rec.synced_lyrics {
        let mut lines = parse_lrc_lines(synced);
        if !lines.is_empty() {
            finalize_line_end_times(&mut lines, eff_duration_sec);
            return Some(LyricsPayload {
                track_key: track_key.to_string(),
                status: "synced".to_string(),
                instrumental: false,
                source_title,
                source_artist,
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
            let total_ms = if eff_duration_sec > 0 {
                eff_duration_sec * 1000
            } else {
                (raw_lines.len() as u64) * 3500
            };
            let step_ms = (total_ms / (raw_lines.len() as u64)).max(1500);
            let mut lines: Vec<LyricLine> = raw_lines
                .into_iter()
                .enumerate()
                .map(|(idx, text)| {
                    let start = (idx as u64) * step_ms;
                    LyricLine {
                        time_ms: start,
                        end_time_ms: start + step_ms,
                        text,
                        words: Vec::new(),
                    }
                })
                .collect();
            finalize_line_end_times(&mut lines, eff_duration_sec);

            return Some(LyricsPayload {
                track_key: track_key.to_string(),
                status: "plain".to_string(),
                instrumental: false,
                source_title,
                source_artist,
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

/// Estrae eventuali timestamp parola-per-parola `<mm:ss.xx>` (Enhanced LRC) e restituisce
/// sia il testo pulito sia il vettore `Vec<LyricWord>`.
fn parse_enhanced_lrc_words(raw_text: &str, line_start_ms: u64) -> (String, Vec<LyricWord>) {
    if !raw_text.contains('<') {
        return (raw_text.trim().to_string(), Vec::new());
    }

    let mut clean_text = String::with_capacity(raw_text.len());
    let mut words: Vec<LyricWord> = Vec::new();
    let mut current_ts = line_start_ms;
    let mut current_chunk = String::new();
    let mut rest = raw_text;
    let mut has_word_timestamps = false;

    while let Some(open_idx) = rest.find('<') {
        let before = &rest[..open_idx];
        if !before.is_empty() {
            clean_text.push_str(before);
            current_chunk.push_str(before);
        }

        let after_open = &rest[open_idx + 1..];
        if let Some(close_idx) = after_open.find('>') {
            let tag = &after_open[..close_idx];
            if let Some(ts) = parse_lrc_timestamp(tag) {
                has_word_timestamps = true;
                let trimmed_chunk = current_chunk.trim();
                if !trimmed_chunk.is_empty() {
                    words.push(LyricWord {
                        time_ms: current_ts,
                        text: trimmed_chunk.to_string(),
                    });
                }
                current_chunk.clear();
                current_ts = ts;
                rest = &after_open[close_idx + 1..];
                continue;
            }
        }

        // Non era un timestamp valido: mantiene il carattere '<'
        clean_text.push('<');
        current_chunk.push('<');
        rest = after_open;
    }

    if !rest.is_empty() {
        clean_text.push_str(rest);
        current_chunk.push_str(rest);
    }

    let final_chunk = current_chunk.trim();
    if has_word_timestamps && !final_chunk.is_empty() {
        words.push(LyricWord {
            time_ms: current_ts,
            text: final_chunk.to_string(),
        });
    }

    let normalized_clean = clean_text.split_whitespace().collect::<Vec<_>>().join(" ");

    (normalized_clean, words)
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

        let raw_lyric = rest.trim();
        if raw_lyric.is_empty() {
            continue;
        }

        for ts in timestamps {
            let (clean_text, words) = parse_enhanced_lrc_words(raw_lyric, ts);
            if clean_text.is_empty() {
                continue;
            }
            parsed.push(LyricLine {
                time_ms: ts,
                end_time_ms: ts + 3500,
                text: clean_text,
                words,
            });
        }
    }

    parsed.sort_by_key(|line| line.time_ms);
    parsed
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_lrc_timestamps_with_optional_fractions() {
        assert_eq!(parse_lrc_timestamp("00:05"), Some(5_000));
        assert_eq!(parse_lrc_timestamp("01:02.3"), Some(62_300));
        assert_eq!(parse_lrc_timestamp("01:02.34"), Some(62_340));
        assert_eq!(parse_lrc_timestamp("01:02.345"), Some(62_345));
        assert_eq!(parse_lrc_timestamp("ar:Artista"), None);
    }

    #[test]
    fn parses_enhanced_lrc_words_and_preserves_invalid_brackets() {
        let (clean, words) = parse_enhanced_lrc_words("Ciao <00:01.20>mondo <00:02.00>ok", 1_000);
        assert_eq!(clean, "Ciao mondo ok");
        assert_eq!(words.len(), 3);
        assert_eq!(words[0].time_ms, 1_000);
        assert_eq!(words[0].text, "Ciao");
        assert_eq!(words[1].time_ms, 1_200);
        assert_eq!(words[1].text, "mondo");
        assert_eq!(words[2].time_ms, 2_000);
        assert_eq!(words[2].text, "ok");

        let (plain_angle, empty_words) = parse_enhanced_lrc_words("a < b", 0);
        assert_eq!(plain_angle, "a < b");
        assert!(empty_words.is_empty());
    }

    #[test]
    fn parses_and_sorts_multi_timestamp_lrc_lines() {
        let sample =
            "[ar:Test]\n[00:10.00][00:02.50]Ritornello\n[00:05.00]   \n[00:04.00]Prima riga";
        let lines = parse_lrc_lines(sample);
        assert_eq!(lines.len(), 3);
        assert_eq!(lines[0].time_ms, 2_500);
        assert_eq!(lines[0].text, "Ritornello");
        assert_eq!(lines[1].time_ms, 4_000);
        assert_eq!(lines[1].text, "Prima riga");
        assert_eq!(lines[2].time_ms, 10_000);
        assert_eq!(lines[2].text, "Ritornello");
    }
}
