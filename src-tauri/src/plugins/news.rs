use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use url::Url;

const MAX_FEED_BODY_BYTES: usize = 2 * 1024 * 1024;
const MAX_FEEDS_PER_REQUEST: usize = 12;
const MAX_AUDIO_SOURCES_PER_REQUEST: usize = 12;
const MAX_ARTICLES_PER_FEED: usize = 24;
const MAX_TOTAL_ARTICLES: usize = 80;
const FETCH_TIMEOUT_SECS: u64 = 10;
const CACHE_TTL: Duration = Duration::from_secs(600);
const NEWS_USER_AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewsFeedSourceInput {
    pub id: String,
    pub name: String,
    pub url: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewsAudioSourceInput {
    pub id: String,
    pub name: String,
    pub kind: String, // "podcast" | "live"
    pub url: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NewsArticleItem {
    pub id: String,
    pub source_id: String,
    pub source_name: String,
    pub title: String,
    pub link: String,
    pub summary: String,
    pub published_unix: i64,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NewsAudioEpisode {
    pub source_id: String,
    pub source_name: String,
    pub title: String,
    pub audio_url: String,
    pub duration_secs: Option<u32>,
    pub published_unix: i64,
    pub mime_type: String,
    pub image_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct NewsBundlePayload {
    pub articles: Vec<NewsArticleItem>,
    pub episodes: HashMap<String, NewsAudioEpisode>,
    pub errors: HashMap<String, String>,
    pub fetched_at_unix: i64,
}

fn default_true() -> bool {
    true
}

struct CachedBundle {
    sig: String,
    stored_at: Instant,
    payload: NewsBundlePayload,
}

static NEWS_CACHE: OnceLock<Mutex<Option<CachedBundle>>> = OnceLock::new();

fn news_cache() -> &'static Mutex<Option<CachedBundle>> {
    NEWS_CACHE.get_or_init(|| Mutex::new(None))
}

fn is_blocked_news_url(raw_url: &str) -> bool {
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
    if let Ok(ip) = host.trim_matches(|c| c == '[' || c == ']').parse::<IpAddr>() {
        return match ip {
            IpAddr::V4(v4) => {
                v4.is_loopback() || v4.is_private() || v4.is_link_local() || v4.is_unspecified()
            }
            IpAddr::V6(v6) => v6.is_loopback() || v6.is_unspecified(),
        };
    }
    false
}

fn make_stable_id(prefix: &str, key: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(prefix.as_bytes());
    hasher.update(b"|");
    hasher.update(key.as_bytes());
    let digest = hasher.finalize();
    format!("{prefix}-{}", &format!("{digest:x}")[..14])
}

fn decode_xml_entities(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut rest = input;

    while let Some(amp_idx) = rest.find('&') {
        out.push_str(&rest[..amp_idx]);
        let after_amp = &rest[amp_idx + 1..];
        if let Some(semi_idx) = after_amp.find(';') {
            let entity = &after_amp[..semi_idx];
            if entity.len() <= 12 {
                let replaced: Option<String> = match entity {
                    "amp" => Some("&".to_string()),
                    "lt" => Some("<".to_string()),
                    "gt" => Some(">".to_string()),
                    "quot" => Some("\"".to_string()),
                    "apos" => Some("'".to_string()),
                    "nbsp" => Some(" ".to_string()),
                    "agrave" => Some("à".to_string()),
                    "egrave" => Some("è".to_string()),
                    "eacute" => Some("é".to_string()),
                    "igrave" => Some("ì".to_string()),
                    "ograve" => Some("ò".to_string()),
                    "ugrave" => Some("ù".to_string()),
                    "Agrave" => Some("À".to_string()),
                    "Egrave" => Some("È".to_string()),
                    "Eacute" => Some("É".to_string()),
                    "rsquo" | "lsquo" => Some("'".to_string()),
                    "rdquo" | "ldquo" => Some("\"".to_string()),
                    "ndash" => Some("–".to_string()),
                    "mdash" => Some("—".to_string()),
                    "hellip" => Some("…".to_string()),
                    _ if entity.starts_with("#x") || entity.starts_with("#X") => {
                        u32::from_str_radix(&entity[2..], 16)
                            .ok()
                            .and_then(char::from_u32)
                            .map(|c| c.to_string())
                    }
                    _ if entity.starts_with('#') => entity[1..]
                        .parse::<u32>()
                        .ok()
                        .and_then(char::from_u32)
                        .map(|c| c.to_string()),
                    _ => None,
                };
                if let Some(ch_str) = replaced {
                    out.push_str(&ch_str);
                    rest = &after_amp[semi_idx + 1..];
                    continue;
                }
            }
        }
        out.push('&');
        rest = after_amp;
    }

    out.push_str(rest);
    out
}

fn unwrap_cdata(raw: &str) -> String {
    let trimmed = raw.trim();
    if let Some(inner) = trimmed
        .strip_prefix("<![CDATA[")
        .and_then(|s| s.strip_suffix("]]>"))
    {
        return inner.to_string();
    }
    trimmed.to_string()
}

fn strip_html_tags(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut in_tag = false;
    for ch in input.chars() {
        match ch {
            '<' => {
                in_tag = true;
            }
            '>' => {
                if in_tag {
                    in_tag = false;
                    out.push(' ');
                }
            }
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn clean_feed_text(raw: &str, max_chars: usize) -> String {
    let unwrapped = unwrap_cdata(raw);
    let decoded_once = decode_xml_entities(&unwrapped);
    let stripped = strip_html_tags(&decoded_once);
    let clean = decode_xml_entities(&stripped)
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    if clean.chars().count() <= max_chars {
        return clean;
    }
    let mut truncated: String = clean.chars().take(max_chars.saturating_sub(1)).collect();
    truncated.push('…');
    truncated
}

fn extract_blocks(xml: &str, tag_name: &str, max_count: usize) -> Vec<String> {
    let low = xml.to_ascii_lowercase();
    let open_pat = format!("<{}", tag_name.to_ascii_lowercase());
    let close_pat = format!("</{}>", tag_name.to_ascii_lowercase());
    let mut out = Vec::new();
    let mut offset = 0usize;

    while out.len() < max_count && offset < low.len() {
        let Some(rel_open) = low[offset..].find(&open_pat) else {
            break;
        };
        let open_idx = offset + rel_open;
        let after_name = open_idx + open_pat.len();
        let next_byte = low.as_bytes().get(after_name).copied().unwrap_or(0);
        if !matches!(next_byte, b'>' | b' ' | b'\t' | b'\r' | b'\n' | b'/') {
            offset = after_name;
            continue;
        }
        let Some(rel_gt) = low[open_idx..].find('>') else {
            break;
        };
        let tag_end = open_idx + rel_gt;
        if low[open_idx..tag_end].trim_end().ends_with('/') {
            offset = tag_end + 1;
            continue;
        }
        let body_start = tag_end + 1;
        let Some(rel_close) = low[body_start..].find(&close_pat) else {
            break;
        };
        let body_end = body_start + rel_close;
        out.push(xml[body_start..body_end].to_string());
        offset = body_end + close_pat.len();
    }

    out
}

fn extract_first_tag_inner(block: &str, tag_name: &str) -> Option<String> {
    let low = block.to_ascii_lowercase();
    let open_pat = format!("<{}", tag_name.to_ascii_lowercase());
    let close_pat = format!("</{}>", tag_name.to_ascii_lowercase());
    let mut offset = 0usize;

    while offset < low.len() {
        let rel_open = low[offset..].find(&open_pat)?;
        let open_idx = offset + rel_open;
        let after_name = open_idx + open_pat.len();
        let next_byte = low.as_bytes().get(after_name).copied().unwrap_or(0);
        if !matches!(next_byte, b'>' | b' ' | b'\t' | b'\r' | b'\n' | b'/') {
            offset = after_name;
            continue;
        }
        let rel_gt = low[open_idx..].find('>')?;
        let tag_end = open_idx + rel_gt;
        if low[open_idx..tag_end].trim_end().ends_with('/') {
            offset = tag_end + 1;
            continue;
        }
        let body_start = tag_end + 1;
        let rel_close = low[body_start..].find(&close_pat)?;
        return Some(block[body_start..body_start + rel_close].to_string());
    }
    None
}

fn extract_attr_value(tag_header: &str, attr_name: &str) -> Option<String> {
    let low = tag_header.to_ascii_lowercase();
    let attr_low = attr_name.to_ascii_lowercase();
    let mut offset = 0usize;

    while offset < low.len() {
        let rel = low[offset..].find(&attr_low)?;
        let start = offset + rel;
        let prev_ok = start == 0
            || matches!(
                low.as_bytes()[start - 1],
                b' ' | b'\t' | b'\r' | b'\n' | b'<'
            );
        let after_name = start + attr_low.len();
        if !prev_ok {
            offset = after_name;
            continue;
        }
        let rest = &tag_header[after_name..];
        let trimmed_eq = rest.trim_start();
        let Some(after_eq) = trimmed_eq.strip_prefix('=') else {
            offset = after_name;
            continue;
        };
        let val_part = after_eq.trim_start();
        let quote = val_part.chars().next()?;
        if quote != '"' && quote != '\'' {
            offset = after_name;
            continue;
        }
        let inner = &val_part[1..];
        let end = inner.find(quote)?;
        return Some(decode_xml_entities(&inner[..end]).trim().to_string());
    }
    None
}

fn extract_tag_header(block: &str, tag_name: &str) -> Option<String> {
    let low = block.to_ascii_lowercase();
    let open_pat = format!("<{}", tag_name.to_ascii_lowercase());
    let mut offset = 0usize;
    while offset < low.len() {
        let rel = low[offset..].find(&open_pat)?;
        let open_idx = offset + rel;
        let after_name = open_idx + open_pat.len();
        let next_byte = low.as_bytes().get(after_name).copied().unwrap_or(0);
        if !matches!(next_byte, b'>' | b' ' | b'\t' | b'\r' | b'\n' | b'/') {
            offset = after_name;
            continue;
        }
        let rel_gt = low[open_idx..].find('>')?;
        return Some(block[open_idx..open_idx + rel_gt + 1].to_string());
    }
    None
}

fn extract_atom_link(block: &str) -> Option<String> {
    let header = extract_tag_header(block, "link")?;
    extract_attr_value(&header, "href")
}

fn parse_feed_timestamp(raw: &str) -> i64 {
    let trimmed = unwrap_cdata(raw).trim().to_string();
    if trimmed.is_empty() {
        return 0;
    }
    if let Ok(dt) = DateTime::parse_from_rfc2822(&trimmed) {
        return dt.timestamp();
    }
    if let Ok(dt) = DateTime::parse_from_rfc3339(&trimmed) {
        return dt.timestamp();
    }
    0
}

fn parse_itunes_duration(raw: &str) -> Option<u32> {
    let clean = unwrap_cdata(raw);
    let trimmed = clean.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Ok(secs) = trimmed.parse::<u32>() {
        return Some(secs);
    }
    let parts: Vec<u32> = trimmed
        .split(':')
        .map(|p| p.trim().parse::<u32>().ok())
        .collect::<Option<Vec<_>>>()?;
    match parts.as_slice() {
        [m, s] => Some(m.saturating_mul(60).saturating_add(*s)),
        [h, m, s] => Some(
            h.saturating_mul(3600)
                .saturating_add(m.saturating_mul(60))
                .saturating_add(*s),
        ),
        _ => None,
    }
}

fn parse_rss_articles(
    xml: &str,
    source_id: &str,
    source_name: &str,
    max_items: usize,
) -> Vec<NewsArticleItem> {
    let mut blocks = extract_blocks(xml, "item", max_items);
    let is_atom = blocks.is_empty();
    if is_atom {
        blocks = extract_blocks(xml, "entry", max_items);
    }

    let mut items = Vec::with_capacity(blocks.len());
    for block in blocks {
        let title_raw = extract_first_tag_inner(&block, "title").unwrap_or_default();
        let title = clean_feed_text(&title_raw, 160);
        if title.is_empty() {
            continue;
        }

        let raw_link = if is_atom {
            extract_atom_link(&block)
        } else {
            extract_first_tag_inner(&block, "link")
                .map(|s| decode_xml_entities(&unwrap_cdata(&s)).trim().to_string())
                .filter(|s| !s.is_empty())
                .or_else(|| extract_atom_link(&block))
        };
        let Some(link) = raw_link else {
            continue;
        };
        if is_blocked_news_url(&link) {
            continue;
        }

        let summary_raw = extract_first_tag_inner(&block, "description")
            .or_else(|| extract_first_tag_inner(&block, "summary"))
            .or_else(|| extract_first_tag_inner(&block, "content"))
            .unwrap_or_default();
        let summary = clean_feed_text(&summary_raw, 220);

        let date_raw = extract_first_tag_inner(&block, "pubDate")
            .or_else(|| extract_first_tag_inner(&block, "published"))
            .or_else(|| extract_first_tag_inner(&block, "updated"))
            .unwrap_or_default();
        let published_unix = parse_feed_timestamp(&date_raw);

        items.push(NewsArticleItem {
            id: make_stable_id(source_id, &link),
            source_id: source_id.to_string(),
            source_name: source_name.to_string(),
            title,
            link,
            summary,
            published_unix,
        });
    }
    items
}

fn channel_header_before_items(xml: &str) -> &str {
    let low = xml.to_ascii_lowercase();
    let bytes = low.as_bytes();
    let mut offset = 0usize;
    while let Some(rel) = low[offset..].find("<item") {
        let idx = offset + rel;
        let after = idx + "<item".len();
        let next_byte = bytes.get(after).copied().unwrap_or(0);
        if matches!(next_byte, b'>' | b' ' | b'\t' | b'\r' | b'\n' | b'/') {
            return &xml[..idx];
        }
        offset = after;
    }
    xml
}

fn extract_channel_image_url(xml: &str) -> Option<String> {
    let header = channel_header_before_items(xml);
    let itunes_url = extract_tag_header(header, "itunes:image")
        .and_then(|hdr| extract_attr_value(&hdr, "href"))
        .filter(|u| !u.is_empty() && !is_blocked_news_url(u));
    if itunes_url.is_some() {
        return itunes_url;
    }
    extract_first_tag_inner(header, "image")
        .and_then(|img_block| extract_first_tag_inner(&img_block, "url"))
        .map(|raw| decode_xml_entities(&unwrap_cdata(&raw)).trim().to_string())
        .filter(|u| !u.is_empty() && !is_blocked_news_url(u))
}

fn parse_latest_podcast_episode(
    xml: &str,
    source_id: &str,
    source_name: &str,
) -> Option<NewsAudioEpisode> {
    let channel_image_url = extract_channel_image_url(xml);
    let items = extract_blocks(xml, "item", 6);
    for block in items {
        let Some(enclosure_hdr) = extract_tag_header(&block, "enclosure") else {
            continue;
        };
        let Some(audio_url) = extract_attr_value(&enclosure_hdr, "url") else {
            continue;
        };
        if is_blocked_news_url(&audio_url) {
            continue;
        }
        let mime_type = extract_attr_value(&enclosure_hdr, "type")
            .unwrap_or_else(|| "audio/mpeg".to_string());
        let mime_low = mime_type.to_ascii_lowercase();
        if !mime_low.starts_with("audio/") && !audio_url.to_ascii_lowercase().contains(".mp3") {
            continue;
        }

        let title_raw = extract_first_tag_inner(&block, "title").unwrap_or_default();
        let title = {
            let cleaned = clean_feed_text(&title_raw, 120);
            if cleaned.is_empty() {
                source_name.to_string()
            } else {
                cleaned
            }
        };

        let duration_secs = extract_first_tag_inner(&block, "itunes:duration")
            .and_then(|d| parse_itunes_duration(&d));
        let date_raw = extract_first_tag_inner(&block, "pubDate").unwrap_or_default();
        let published_unix = parse_feed_timestamp(&date_raw);

        return Some(NewsAudioEpisode {
            source_id: source_id.to_string(),
            source_name: source_name.to_string(),
            title,
            audio_url,
            duration_secs,
            published_unix,
            mime_type,
            image_url: channel_image_url,
        });
    }
    None
}

async fn fetch_feed_xml(client: &reqwest::Client, url: &str) -> Result<String, String> {
    if is_blocked_news_url(url) {
        return Err("URL feed non valido o bloccato.".to_string());
    }
    let req = client
        .get(url.trim())
        .header("User-Agent", NEWS_USER_AGENT)
        .header(
            "Accept",
            "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
        );

    let resp = tokio::time::timeout(Duration::from_secs(FETCH_TIMEOUT_SECS), req.send())
        .await
        .map_err(|_| "Timeout lettura feed".to_string())?
        .map_err(|e| format!("Errore rete: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status().as_u16()));
    }

    let bytes = tokio::time::timeout(Duration::from_secs(FETCH_TIMEOUT_SECS), resp.bytes())
        .await
        .map_err(|_| "Timeout download feed".to_string())?
        .map_err(|e| format!("Errore lettura risposta: {e}"))?;

    let slice = if bytes.len() > MAX_FEED_BODY_BYTES {
        &bytes[..MAX_FEED_BODY_BYTES]
    } else {
        &bytes[..]
    };
    Ok(String::from_utf8_lossy(slice).into_owned())
}

fn build_request_signature(
    feeds: &[NewsFeedSourceInput],
    audio_sources: &[NewsAudioSourceInput],
    max_per_feed: usize,
) -> String {
    let mut hasher = Sha256::new();
    hasher.update(max_per_feed.to_le_bytes());
    for f in feeds {
        hasher.update(f.id.as_bytes());
        hasher.update(b"=");
        hasher.update(f.url.as_bytes());
        hasher.update(if f.enabled { b":1;" } else { b":0;" });
    }
    for a in audio_sources {
        hasher.update(a.id.as_bytes());
        hasher.update(b"=");
        hasher.update(a.url.as_bytes());
        hasher.update(if a.enabled { b":1;" } else { b":0;" });
    }
    format!("{:x}", hasher.finalize())
}

#[tauri::command]
pub async fn fetch_news_bundle(
    feeds: Vec<NewsFeedSourceInput>,
    audio_sources: Vec<NewsAudioSourceInput>,
    max_items_per_feed: Option<usize>,
    force_refresh: Option<bool>,
) -> Result<NewsBundlePayload, String> {
    let max_per_feed = max_items_per_feed
        .unwrap_or(6)
        .clamp(1, MAX_ARTICLES_PER_FEED);
    let force = force_refresh.unwrap_or(false);

    let active_feeds: Vec<NewsFeedSourceInput> = feeds
        .into_iter()
        .filter(|f| f.enabled && !f.url.trim().is_empty())
        .take(MAX_FEEDS_PER_REQUEST)
        .collect();
    let active_podcasts: Vec<NewsAudioSourceInput> = audio_sources
        .into_iter()
        .filter(|a| {
            a.enabled
                && a.kind.eq_ignore_ascii_case("podcast")
                && !a.url.trim().is_empty()
        })
        .take(MAX_AUDIO_SOURCES_PER_REQUEST)
        .collect();

    let sig = build_request_signature(&active_feeds, &active_podcasts, max_per_feed);
    if !force {
        if let Ok(guard) = news_cache().lock() {
            if let Some(entry) = guard.as_ref() {
                if entry.sig == sig && entry.stored_at.elapsed() < CACHE_TTL {
                    return Ok(entry.payload.clone());
                }
            }
        }
    }

    let client = crate::http_client::shared_http_client().clone();

    let mut feed_handles = Vec::with_capacity(active_feeds.len());
    for feed in active_feeds {
        let cli = client.clone();
        feed_handles.push(tokio::spawn(async move {
            let res = fetch_feed_xml(&cli, &feed.url)
                .await
                .map(|xml| parse_rss_articles(&xml, &feed.id, &feed.name, max_per_feed));
            (feed.id, res)
        }));
    }

    let mut pod_handles = Vec::with_capacity(active_podcasts.len());
    for pod in active_podcasts {
        let cli = client.clone();
        pod_handles.push(tokio::spawn(async move {
            let res = fetch_feed_xml(&cli, &pod.url).await.and_then(|xml| {
                parse_latest_podcast_episode(&xml, &pod.id, &pod.name)
                    .ok_or_else(|| "Nessun episodio audio trovato nel feed.".to_string())
            });
            (pod.id, res)
        }));
    }

    let mut articles = Vec::new();
    let mut episodes = HashMap::new();
    let mut errors = HashMap::new();

    for handle in feed_handles {
        if let Ok((fid, res)) = handle.await {
            match res {
                Ok(mut items) => articles.append(&mut items),
                Err(err) => {
                    errors.insert(fid, err);
                }
            }
        }
    }

    for handle in pod_handles {
        if let Ok((pid, res)) = handle.await {
            match res {
                Ok(ep) => {
                    episodes.insert(pid, ep);
                }
                Err(err) => {
                    errors.insert(pid, err);
                }
            }
        }
    }

    articles.sort_by_key(|a| std::cmp::Reverse(a.published_unix));
    articles.truncate(MAX_TOTAL_ARTICLES);

    let payload = NewsBundlePayload {
        articles,
        episodes,
        errors,
        fetched_at_unix: Utc::now().timestamp(),
    };

    if let Ok(mut guard) = news_cache().lock() {
        *guard = Some(CachedBundle {
            sig,
            stored_at: Instant::now(),
            payload: payload.clone(),
        });
    }

    Ok(payload)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_local_private_and_non_http_news_urls() {
        assert!(is_blocked_news_url("file:///C:/Windows/win.ini"));
        assert!(is_blocked_news_url("javascript:alert(1)"));
        assert!(is_blocked_news_url("http://127.0.0.1:8080/rss.xml"));
        assert!(is_blocked_news_url("http://localhost/feed"));
        assert!(is_blocked_news_url("http://192.168.1.10/feed.xml"));
        assert!(!is_blocked_news_url("https://www.ansa.it/sito/ansait_rss.xml"));
        assert!(!is_blocked_news_url("http://icestreaming.rai.it/1.mp3"));
    }

    #[test]
    fn decodes_xml_entities_cdata_and_strips_html_tags() {
        let raw = "<![CDATA[<p>Novit&agrave; &amp; <b>aggiornamenti</b> &#8212; &quot;OK&quot;</p>]]>";
        assert_eq!(clean_feed_text(raw, 100), "Novità & aggiornamenti — \"OK\"");
        let truncated = clean_feed_text("Uno due tre quattro cinque sei", 12);
        assert!(truncated.ends_with('…'));
        assert!(truncated.chars().count() <= 12);
    }

    #[test]
    fn parses_itunes_duration_formats_safely() {
        assert_eq!(parse_itunes_duration("135"), Some(135));
        assert_eq!(parse_itunes_duration("02:15"), Some(135));
        assert_eq!(parse_itunes_duration("01:02:03"), Some(3723));
        assert_eq!(parse_itunes_duration("  "), None);
        assert_eq!(parse_itunes_duration("invalid"), None);
    }

    #[test]
    fn parses_rss2_articles_with_cdata_and_filters_unsafe_links() {
        let xml = r#"<rss><channel>
          <item>
            <title><![CDATA[Prima notizia &amp; titolo]]></title>
            <link>https://www.ansa.it/notizia-1.html</link>
            <description><![CDATA[<p>Sintesi <em>breve</em> dell'articolo.</p>]]></description>
            <pubDate>Thu, 24 Dec 2026 18:00:00 +0000</pubDate>
          </item>
          <item>
            <title>Link pericoloso</title>
            <link>javascript:alert(1)</link>
            <description>Scartata</description>
          </item>
        </channel></rss>"#;

        let items = parse_rss_articles(xml, "ansa", "ANSA", 5);
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].title, "Prima notizia & titolo");
        assert_eq!(items[0].link, "https://www.ansa.it/notizia-1.html");
        assert_eq!(items[0].summary, "Sintesi breve dell'articolo.");
        assert!(items[0].published_unix > 0);
    }

    #[test]
    fn parses_atom_entries_as_fallback() {
        let atom = r#"<feed xmlns="http://www.w3.org/2005/Atom">
          <entry>
            <title>Notizia Atom</title>
            <link rel="alternate" href="https://example.org/atom-1" />
            <summary>Riepilogo feed Atom</summary>
            <updated>2026-12-24T20:15:00Z</updated>
          </entry>
        </feed>"#;
        let items = parse_rss_articles(atom, "test", "Test", 5);
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].link, "https://example.org/atom-1");
        assert_eq!(items[0].summary, "Riepilogo feed Atom");
        assert!(items[0].published_unix > 0);
    }

    #[test]
    fn parses_latest_podcast_episode_enclosure_and_duration() {
        let xml = r#"<rss><channel>
          <item>
            <title>Senza audio</title>
            <link>https://example.org/text</link>
          </item>
          <item>
            <title><![CDATA[Le news di Sky Tg 24 - 24 Dicembre]]></title>
            <enclosure url='https://dts.podtrac.com/redirect.mp3/api.spreaker.com/download/episode/77237130/tg24.mp3' type='audio/mpeg' length='1900000' />
            <itunes:duration>02:08</itunes:duration>
            <pubDate>Thu, 24 Dec 2026 20:13:33 +0000</pubDate>
          </item>
        </channel></rss>"#;

        let ep = parse_latest_podcast_episode(xml, "gr-sky-tg24", "Sky TG24")
            .expect("expected podcast episode");
        assert_eq!(ep.title, "Le news di Sky Tg 24 - 24 Dicembre");
        assert!(ep.audio_url.ends_with("/tg24.mp3"));
        assert_eq!(ep.duration_secs, Some(128));
        assert_eq!(ep.mime_type, "audio/mpeg");
        assert!(ep.published_unix > 0);
        assert!(ep.image_url.is_none());
    }

    #[test]
    fn extracts_channel_podcast_cover_from_itunes_and_rss_image_ignoring_item_art() {
        let itunes_xml = r#"<rss><channel>
          <title>ANSA Daily</title>
          <itunes:image href="https://d3wo5wojvuv7l.cloudfront.net/t_rss_itunes_square_1400/images.spreaker.com/original/cover.jpg" />
          <item>
            <title>Puntata</title>
            <itunes:image href="https://example.org/episode-only.jpg" />
          </item>
        </channel></rss>"#;
        assert_eq!(
            extract_channel_image_url(itunes_xml).as_deref(),
            Some("https://d3wo5wojvuv7l.cloudfront.net/t_rss_itunes_square_1400/images.spreaker.com/original/cover.jpg")
        );

        let rss_img_xml = r#"<rss><channel>
          <title>GR Test</title>
          <image><url>https://www.raiplaysound.it/dl/img/gr1.jpg</url></image>
          <item><title>Ep</title></item>
        </channel></rss>"#;
        assert_eq!(
            extract_channel_image_url(rss_img_xml).as_deref(),
            Some("https://www.raiplaysound.it/dl/img/gr1.jpg")
        );

        let unsafe_xml = r#"<rss><channel>
          <itunes:image href="http://127.0.0.1/local.jpg" />
          <item><itunes:image href="https://example.org/item-after-open.jpg" /></item>
        </channel></rss>"#;
        assert!(extract_channel_image_url(unsafe_xml).is_none());

        let itemtype_xml = r#"<rss><channel>
          <itemprop>ignored</itemprop>
          <itunes:image href='https://example.org/ok.png' />
          <item><title>Ep</title></item>
        </channel></rss>"#;
        assert_eq!(
            extract_channel_image_url(itemtype_xml).as_deref(),
            Some("https://example.org/ok.png")
        );
    }
}
