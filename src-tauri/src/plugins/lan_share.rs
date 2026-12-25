use super::dropshelf::{append_paths_internal, DropShelfItem, DropShelfState};
use chrono::Utc;
use rand::RngCore;
use serde::Serialize;
use std::fmt::Write as _;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::net::{IpAddr, Ipv4Addr, UdpSocket};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::oneshot;
use url::Url;

const MAX_REQUEST_HEAD_BYTES: usize = 16 * 1024;
const MAX_UPLOAD_BYTES: u64 = 250 * 1024 * 1024; // 250 MB
const STREAM_CHUNK_BYTES: usize = 64 * 1024;
const DEFAULT_SESSION_MINUTES: u32 = 10;

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct LanShareStatusPayload {
    pub active: bool,
    pub url: Option<String>,
    pub local_ip: Option<String>,
    pub port: Option<u16>,
    pub token_preview: Option<String>,
    pub expires_at_unix: Option<i64>,
    pub received_count: u32,
    pub sent_count: u32,
    pub shared_file_count: usize,
    pub last_event: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LanShareReceivedEvent {
    file_name: String,
    file_path: String,
    size_bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SharedFileEntry {
    id: String,
    name: String,
    extension: String,
    size_bytes: u64,
    size_label: String,
}

struct ActiveLanShareSession {
    token: String,
    local_ip: String,
    port: u16,
    url: String,
    expires_at_unix: i64,
    received_count: u32,
    sent_count: u32,
    last_event: Option<String>,
    shutdown_tx: Option<oneshot::Sender<()>>,
}

pub struct LanShareState {
    session: Arc<Mutex<Option<ActiveLanShareSession>>>,
}

pub fn init_lan_share() -> LanShareState {
    LanShareState {
        session: Arc::new(Mutex::new(None)),
    }
}

#[derive(Debug, PartialEq)]
enum LanRoute<'a> {
    Index,
    Files,
    Upload,
    Download(&'a str),
}

fn generate_session_token() -> String {
    let mut bytes = [0u8; 8]; // 16 hex chars (64-bit random LAN ephemeral token)
    rand::thread_rng().fill_bytes(&mut bytes);
    let mut out = String::with_capacity(16);
    for b in bytes {
        let _ = write!(out, "{b:02x}");
    }
    out
}

fn tokens_equal(expected: &str, provided: &str) -> bool {
    let a = expected.as_bytes();
    let b = provided.as_bytes();
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn is_valid_lan_ipv4(ip: Ipv4Addr) -> bool {
    !ip.is_loopback()
        && !ip.is_unspecified()
        && !ip.is_link_local()
        && !ip.is_multicast()
        && !ip.is_broadcast()
}

fn detect_lan_ipv4() -> Option<Ipv4Addr> {
    for probe in [
        "8.8.8.8:80",
        "1.1.1.1:80",
        "192.168.1.1:80",
        "192.168.0.1:80",
        "10.0.0.1:80",
    ] {
        if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
            if sock.connect(probe).is_ok() {
                if let Ok(addr) = sock.local_addr() {
                    if let IpAddr::V4(v4) = addr.ip() {
                        if is_valid_lan_ipv4(v4) {
                            return Some(v4);
                        }
                    }
                }
            }
        }
    }
    None
}

fn percent_encode_utf8(raw: &str) -> String {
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

fn ascii_safe_header_filename(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| {
            if c.is_ascii() && !c.is_ascii_control() && c != '"' && c != '\\' && c != ';' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim();
    if trimmed.is_empty() {
        "file".to_string()
    } else {
        trimmed.to_string()
    }
}

fn is_windows_reserved_stem(stem: &str) -> bool {
    let up = stem.to_ascii_uppercase();
    matches!(
        up.as_str(),
        "CON"
            | "PRN"
            | "AUX"
            | "NUL"
            | "COM1"
            | "COM2"
            | "COM3"
            | "COM4"
            | "COM5"
            | "COM6"
            | "COM7"
            | "COM8"
            | "COM9"
            | "LPT1"
            | "LPT2"
            | "LPT3"
            | "LPT4"
            | "LPT5"
            | "LPT6"
            | "LPT7"
            | "LPT8"
            | "LPT9"
    )
}

fn truncate_utf8_chars(s: &str, max_chars: usize) -> String {
    s.chars().take(max_chars).collect()
}

fn sanitize_upload_filename(raw: &str) -> String {
    let last_segment = raw.trim().rsplit(['/', '\\']).next().unwrap_or("").trim();

    let replaced: String = last_segment
        .chars()
        .map(|c| {
            if c.is_control() || matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') {
                '_'
            } else {
                c
            }
        })
        .collect();

    let trimmed = replaced
        .trim()
        .trim_end_matches([' ', '.'])
        .trim_start_matches('.');
    let base = if trimmed.is_empty() || trimmed == ".." {
        "file_ricevuto".to_string()
    } else {
        trimmed.to_string()
    };

    let (stem_raw, ext_raw) = match base.rsplit_once('.') {
        Some((s, e)) if !s.is_empty() && e.len() <= 16 => (s, Some(e)),
        _ => (base.as_str(), None),
    };

    let safe_stem_untrimmed = if is_windows_reserved_stem(stem_raw) {
        format!("_{stem_raw}")
    } else {
        stem_raw.to_string()
    };

    let final_stem = truncate_utf8_chars(safe_stem_untrimmed.trim_end_matches([' ', '.']), 100);
    let stem = if final_stem.is_empty() {
        "file_ricevuto".to_string()
    } else {
        final_stem
    };

    match ext_raw {
        Some(ext) if !ext.is_empty() => format!("{stem}.{ext}"),
        _ => stem,
    }
}

fn make_unique_dest_path(dir: &Path, filename: &str) -> PathBuf {
    let candidate = dir.join(filename);
    if !candidate.exists() {
        return candidate;
    }

    let (stem, ext) = match filename.rsplit_once('.') {
        Some((s, e)) if !s.is_empty() => (s, Some(e)),
        _ => (filename, None),
    };

    for i in 1..10_000u32 {
        let name = match ext {
            Some(e) => format!("{stem}_{i}.{e}"),
            None => format!("{stem}_{i}"),
        };
        let next = dir.join(name);
        if !next.exists() {
            return next;
        }
    }

    let stamp = Utc::now().timestamp();
    match ext {
        Some(e) => dir.join(format!("{stem}_{stamp}.{e}")),
        None => dir.join(format!("{stem}_{stamp}")),
    }
}

fn resolve_receive_dir(app: &AppHandle) -> PathBuf {
    if let Ok(profile) = std::env::var("USERPROFILE") {
        let dl = PathBuf::from(profile)
            .join("Downloads")
            .join("DynamicIsland");
        if fs::create_dir_all(&dl).is_ok() {
            return dl;
        }
    }
    let fallback = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir())
        .join("lan_received");
    let _ = fs::create_dir_all(&fallback);
    fallback
}

fn extract_query_param(query: &str, key: &str) -> Option<String> {
    let dummy = Url::parse(&format!("http://localhost/?{query}")).ok()?;
    dummy
        .query_pairs()
        .find(|(k, _)| k == key)
        .map(|(_, v)| v.into_owned())
}

fn parse_lan_route(path: &str) -> Option<(&str, LanRoute<'_>)> {
    let rest = path.strip_prefix("/s/")?;
    let (tok, tail) = match rest.split_once('/') {
        Some((t, r)) => (t, r),
        None => (rest, ""),
    };
    if tok.is_empty() {
        return None;
    }

    match tail {
        "" => Some((tok, LanRoute::Index)),
        "files" => Some((tok, LanRoute::Files)),
        "upload" => Some((tok, LanRoute::Upload)),
        other => {
            let id = other.strip_prefix("dl/")?;
            if id.is_empty() || id.contains('/') || id.contains("..") {
                return None;
            }
            Some((tok, LanRoute::Download(id)))
        }
    }
}

fn build_status_snapshot(
    session_opt: Option<&ActiveLanShareSession>,
    shared_file_count: usize,
) -> LanShareStatusPayload {
    match session_opt {
        Some(s) => LanShareStatusPayload {
            active: true,
            url: Some(s.url.clone()),
            local_ip: Some(s.local_ip.clone()),
            port: Some(s.port),
            token_preview: Some(truncate_utf8_chars(&s.token, 6)),
            expires_at_unix: Some(s.expires_at_unix),
            received_count: s.received_count,
            sent_count: s.sent_count,
            shared_file_count,
            last_event: s.last_event.clone(),
        },
        None => LanShareStatusPayload {
            shared_file_count,
            ..Default::default()
        },
    }
}

fn collect_shared_files(app: &AppHandle) -> Vec<DropShelfItem> {
    let state = app.state::<DropShelfState>();
    let guard = state.items.lock().unwrap_or_else(|e| e.into_inner());
    guard
        .iter()
        .filter(|it| !it.is_dir && Path::new(&it.file_path).is_file())
        .cloned()
        .collect()
}

fn emit_status_update(app: &AppHandle, session_arc: &Arc<Mutex<Option<ActiveLanShareSession>>>) {
    let shared_count = collect_shared_files(app).len();
    let payload = {
        let guard = session_arc.lock().unwrap_or_else(|e| e.into_inner());
        build_status_snapshot(guard.as_ref(), shared_count)
    };
    let _ = app.emit("lan-share:update", &payload);
}

struct ParsedHttpHead {
    method: String,
    target: String,
    content_length: Option<u64>,
    body_prefix: Vec<u8>,
}

async fn read_http_request_head(socket: &mut TcpStream) -> Option<ParsedHttpHead> {
    let mut buf = vec![0u8; MAX_REQUEST_HEAD_BYTES];
    let mut filled = 0usize;
    let mut header_end: Option<usize> = None;

    let read_res = tokio::time::timeout(Duration::from_secs(8), async {
        while filled < buf.len() {
            let n = socket.read(&mut buf[filled..]).await.ok()?;
            if n == 0 {
                break;
            }
            filled += n;
            if let Some(pos) = buf[..filled].windows(4).position(|w| w == b"\r\n\r\n") {
                header_end = Some(pos + 4);
                break;
            }
        }
        Some(())
    })
    .await;

    read_res.ok()??;
    let end_idx = header_end?;
    let head_text = String::from_utf8_lossy(&buf[..end_idx]);
    let mut lines = head_text.lines();
    let first_line = lines.next()?;
    let mut parts = first_line.split_whitespace();
    let method = parts.next()?.to_ascii_uppercase();
    let target = parts.next()?.to_string();

    let mut content_length: Option<u64> = None;
    for line in lines {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            break;
        }
        if let Some((k, v)) = trimmed.split_once(':') {
            if k.trim().eq_ignore_ascii_case("content-length") {
                content_length = v.trim().parse::<u64>().ok();
            }
        }
    }

    let body_prefix = buf[end_idx..filled].to_vec();
    Some(ParsedHttpHead {
        method,
        target,
        content_length,
        body_prefix,
    })
}

async fn write_response(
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
Cache-Control: no-store\r\n\
X-Content-Type-Options: nosniff\r\n\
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

fn build_mobile_page_html(token: &str) -> String {
    format!(
        r##"<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
<title>Dynamic Island · Wi-Fi Share</title>
<style>
  :root {{
    color-scheme: light dark;
    --bg: #f4f6f9;
    --card: #ffffff;
    --border: rgba(15,23,42,.10);
    --text: #0f172a;
    --muted: #64748b;
    --accent: #0ea5e9;
    --accent-fg: #ffffff;
    --soft: rgba(14,165,233,.11);
    --ok: #10b981;
    --err: #e11d48;
  }}
  @media (prefers-color-scheme: dark) {{
    :root {{
      --bg: #0b0d12;
      --card: #141822;
      --border: rgba(255,255,255,.11);
      --text: #f8fafc;
      --muted: #94a3b8;
      --soft: rgba(56,189,248,.16);
    }}
  }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0; padding: 18px 14px 36px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background: var(--bg); color: var(--text);
  }}
  .wrap {{ max-width: 520px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }}
  header {{ display: flex; align-items: center; justify-content: space-between; padding: 2px 2px 4px; }}
  h1 {{ font-size: 18px; margin: 0; letter-spacing: -0.02em; }}
  .badge {{ font-size: 11px; font-weight: 700; padding: 4px 9px; border-radius: 999px; background: rgba(16,185,129,.16); color: #059669; }}
  @media (prefers-color-scheme: dark) {{ .badge {{ color: #6ee7b7; }} }}
  .card {{
    background: var(--card); border: 1px solid var(--border);
    border-radius: 18px; padding: 16px;
    box-shadow: 0 4px 20px rgba(0,0,0,.05);
  }}
  .card-h {{ display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }}
  .card h2 {{ font-size: 13px; text-transform: uppercase; letter-spacing: .05em; margin: 0; color: var(--muted); }}
  .pick {{
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
    border: 2px dashed rgba(14,165,233,.45); background: var(--soft);
    border-radius: 14px; padding: 22px 14px; text-align: center; cursor: pointer;
    font-weight: 700; font-size: 14px; color: var(--accent);
  }}
  .pick span.sub {{ font-weight: 500; font-size: 12px; color: var(--muted); }}
  input[type=file] {{ display: none; }}
  .prog-wrap {{ margin-top: 12px; display: none; }}
  .prog-bar {{ height: 8px; border-radius: 999px; background: rgba(128,128,128,.2); overflow: hidden; }}
  .prog-fill {{ height: 100%; width: 0%; background: var(--accent); transition: width .12s; }}
  .status {{ font-size: 12px; margin-top: 8px; color: var(--muted); word-break: break-word; }}
  .status.ok {{ color: var(--ok); font-weight: 600; }}
  .status.err {{ color: var(--err); font-weight: 600; }}
  .list {{ display: flex; flex-direction: column; gap: 8px; }}
  .row {{
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 10px 12px; border: 1px solid var(--border); border-radius: 12px;
  }}
  .meta {{ min-width: 0; flex: 1; }}
  .name {{ font-size: 13.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }}
  .sz {{ font-size: 11px; color: var(--muted); margin-top: 2px; }}
  .btn {{
    text-decoration: none; border: none; border-radius: 10px;
    background: var(--accent); color: var(--accent-fg);
    padding: 8px 12px; font-size: 12px; font-weight: 700; cursor: pointer; flex-shrink: 0;
  }}
  .btn-ghost {{
    background: transparent; color: var(--accent); border: 1px solid var(--border);
    padding: 5px 10px; font-size: 11px; border-radius: 8px; cursor: pointer; font-weight: 600;
  }}
  .empty {{ font-size: 12.5px; color: var(--muted); text-align: center; padding: 14px 6px; }}
  .foot {{ font-size: 11px; color: var(--muted); text-align: center; padding-top: 4px; }}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>Dynamic Island</h1>
    <span class="badge">Wi-Fi locale</span>
  </header>

  <section class="card">
    <div class="card-h"><h2>Invia al PC</h2></div>
    <label class="pick" for="fileInput">
      <span>Scegli foto o file da inviare</span>
      <span class="sub">Fino a 250 MB per file · finisce nell'Area di Appoggio</span>
    </label>
    <input id="fileInput" type="file" multiple />
    <div id="progWrap" class="prog-wrap">
      <div class="prog-bar"><div id="progFill" class="prog-fill"></div></div>
    </div>
    <div id="status" class="status"></div>
  </section>

  <section class="card">
    <div class="card-h">
      <h2>File dal PC</h2>
      <button id="refreshBtn" class="btn-ghost" type="button">Aggiorna</button>
    </div>
    <div id="fileList" class="list"><div class="empty">Caricamento...</div></div>
  </section>

  <div class="foot">Sessione locale temporanea protetta da token · nessun cloud esterno.</div>
</div>
<script>
const BASE = "/s/{token}";
const input = document.getElementById("fileInput");
const progWrap = document.getElementById("progWrap");
const progFill = document.getElementById("progFill");
const statusEl = document.getElementById("status");
const listEl = document.getElementById("fileList");
const refreshBtn = document.getElementById("refreshBtn");

function setStatus(msg, cls) {{
  statusEl.textContent = msg;
  statusEl.className = "status" + (cls ? " " + cls : "");
}}

function uploadOne(file, idx, total) {{
  return new Promise((resolve, reject) => {{
    const xhr = new XMLHttpRequest();
    xhr.open("POST", BASE + "/upload?name=" + encodeURIComponent(file.name), true);
    xhr.upload.onprogress = (ev) => {{
      if (ev.lengthComputable) {{
        const pct = Math.round((ev.loaded / ev.total) * 100);
        progFill.style.width = pct + "%";
        setStatus("Invio " + idx + "/" + total + ": " + file.name + " (" + pct + "%)", "");
      }}
    }};
    xhr.onload = () => {{
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(xhr.responseText || ("HTTP " + xhr.status)));
    }};
    xhr.onerror = () => reject(new Error("Errore di rete durante l'invio."));
    xhr.send(file);
  }});
}}

input.addEventListener("change", async () => {{
  const files = Array.from(input.files || []);
  if (!files.length) return;
  progWrap.style.display = "block";
  progFill.style.width = "0%";
  try {{
    for (let i = 0; i < files.length; i++) {{
      await uploadOne(files[i], i + 1, files.length);
    }}
    progFill.style.width = "100%";
    setStatus(files.length === 1 ? "File inviato al PC!" : files.length + " file inviati al PC!", "ok");
    loadFiles();
  }} catch (err) {{
    setStatus("Errore: " + (err && err.message ? err.message : err), "err");
  }} finally {{
    input.value = "";
  }}
}});

async function loadFiles() {{
  try {{
    const res = await fetch(BASE + "/files", {{ cache: "no-store" }});
    if (!res.ok) throw new Error("HTTP " + res.status);
    const items = await res.json();
    listEl.innerHTML = "";
    if (!items.length) {{
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "Nessun file condiviso nell'Area di Appoggio.";
      listEl.appendChild(empty);
      return;
    }}
    for (const item of items) {{
      const row = document.createElement("div");
      row.className = "row";
      const meta = document.createElement("div");
      meta.className = "meta";
      const name = document.createElement("div");
      name.className = "name";
      name.textContent = item.name;
      const sz = document.createElement("div");
      sz.className = "sz";
      sz.textContent = item.sizeLabel + (item.extension ? " · " + item.extension.toUpperCase() : "");
      meta.appendChild(name);
      meta.appendChild(sz);
      const link = document.createElement("a");
      link.className = "btn";
      link.href = BASE + "/dl/" + encodeURIComponent(item.id);
      link.textContent = "Scarica";
      row.appendChild(meta);
      row.appendChild(link);
      listEl.appendChild(row);
    }}
  }} catch (err) {{
    listEl.innerHTML = "";
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "Sessione scaduta o non raggiungibile.";
    listEl.appendChild(empty);
  }}
}}

refreshBtn.addEventListener("click", loadFiles);
loadFiles();
</script>
</body>
</html>"##
    )
}

async fn handle_download(
    socket: &mut TcpStream,
    method: &str,
    item_id: &str,
    app: &AppHandle,
    session_arc: &Arc<Mutex<Option<ActiveLanShareSession>>>,
) {
    let target = collect_shared_files(app)
        .into_iter()
        .find(|it| it.id == item_id);

    let Some(item) = target else {
        write_response(
            socket,
            "404 Not Found",
            "text/plain; charset=utf-8",
            b"File non trovato",
            "",
        )
        .await;
        return;
    };

    let Ok(mut file) = File::open(&item.file_path) else {
        write_response(
            socket,
            "404 Not Found",
            "text/plain; charset=utf-8",
            b"File non leggibile",
            "",
        )
        .await;
        return;
    };

    let file_len = file.metadata().map(|m| m.len()).unwrap_or(0);
    let ascii_name = ascii_safe_header_filename(&item.name);
    let utf8_name = percent_encode_utf8(&item.name);
    let head = format!(
        "HTTP/1.1 200 OK\r\n\
Content-Type: application/octet-stream\r\n\
Content-Length: {file_len}\r\n\
Content-Disposition: attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{utf8_name}\r\n\
Cache-Control: no-store\r\n\
X-Content-Type-Options: nosniff\r\n\
Connection: close\r\n\r\n"
    );

    if socket.write_all(head.as_bytes()).await.is_err() {
        return;
    }
    if method == "HEAD" {
        let _ = socket.flush().await;
        return;
    }

    let mut buf = vec![0u8; STREAM_CHUNK_BYTES];
    loop {
        let read_n = match file.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => n,
            Err(_) => return,
        };
        if socket.write_all(&buf[..read_n]).await.is_err() {
            return;
        }
    }
    let _ = socket.flush().await;

    {
        let mut guard = session_arc.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(ref mut s) = *guard {
            s.sent_count = s.sent_count.saturating_add(1);
            s.last_event = Some(format!("Inviato: {}", item.name));
        }
    }
    emit_status_update(app, session_arc);
}

async fn handle_upload(
    socket: &mut TcpStream,
    query: &str,
    req_head: ParsedHttpHead,
    app: &AppHandle,
    session_arc: &Arc<Mutex<Option<ActiveLanShareSession>>>,
) {
    let Some(content_length) = req_head.content_length else {
        write_response(
            socket,
            "411 Length Required",
            "text/plain; charset=utf-8",
            b"Content-Length richiesto",
            "",
        )
        .await;
        return;
    };

    if content_length > MAX_UPLOAD_BYTES {
        write_response(
            socket,
            "413 Payload Too Large",
            "text/plain; charset=utf-8",
            b"File troppo grande (limite 250 MB)",
            "",
        )
        .await;
        return;
    }

    let raw_name =
        extract_query_param(query, "name").unwrap_or_else(|| "file_ricevuto".to_string());
    let safe_name = sanitize_upload_filename(&raw_name);
    let dest_dir = resolve_receive_dir(app);
    let dest_path = make_unique_dest_path(&dest_dir, &safe_name);

    let mut out_file = match File::create(&dest_path) {
        Ok(f) => f,
        Err(e) => {
            let msg = format!("Impossibile creare il file: {e}");
            write_response(
                socket,
                "500 Internal Server Error",
                "text/plain; charset=utf-8",
                msg.as_bytes(),
                "",
            )
            .await;
            return;
        }
    };

    let mut remaining = content_length;
    if !req_head.body_prefix.is_empty() && remaining > 0 {
        let take = (req_head.body_prefix.len() as u64).min(remaining) as usize;
        if out_file.write_all(&req_head.body_prefix[..take]).is_err() {
            drop(out_file);
            let _ = fs::remove_file(&dest_path);
            write_response(
                socket,
                "500 Internal Server Error",
                "text/plain; charset=utf-8",
                b"Errore scrittura file",
                "",
            )
            .await;
            return;
        }
        remaining -= take as u64;
    }

    let mut buf = vec![0u8; STREAM_CHUNK_BYTES];
    while remaining > 0 {
        let want = (buf.len() as u64).min(remaining) as usize;
        let read_res =
            tokio::time::timeout(Duration::from_secs(60), socket.read(&mut buf[..want])).await;
        let n = match read_res {
            Ok(Ok(n)) if n > 0 => n,
            _ => {
                drop(out_file);
                let _ = fs::remove_file(&dest_path);
                write_response(
                    socket,
                    "400 Bad Request",
                    "text/plain; charset=utf-8",
                    b"Trasferimento interrotto",
                    "",
                )
                .await;
                return;
            }
        };
        if out_file.write_all(&buf[..n]).is_err() {
            drop(out_file);
            let _ = fs::remove_file(&dest_path);
            write_response(
                socket,
                "500 Internal Server Error",
                "text/plain; charset=utf-8",
                b"Errore salvataggio disco",
                "",
            )
            .await;
            return;
        }
        remaining -= n as u64;
    }

    if out_file.flush().is_err() {
        drop(out_file);
        let _ = fs::remove_file(&dest_path);
        write_response(
            socket,
            "500 Internal Server Error",
            "text/plain; charset=utf-8",
            b"Errore finalizzazione file",
            "",
        )
        .await;
        return;
    }
    drop(out_file);

    let final_name = dest_path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or(safe_name);
    let final_path_str = dest_path.to_string_lossy().to_string();

    let _ = append_paths_internal(app, &[dest_path]);
    {
        let mut guard = session_arc.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(ref mut s) = *guard {
            s.received_count = s.received_count.saturating_add(1);
            s.last_event = Some(format!("Ricevuto: {final_name}"));
        }
    }
    emit_status_update(app, session_arc);
    let _ = app.emit(
        "lan-share:file-received",
        &LanShareReceivedEvent {
            file_name: final_name.clone(),
            file_path: final_path_str,
            size_bytes: content_length,
        },
    );

    let ok_json = serde_json::json!({ "ok": true, "fileName": final_name }).to_string();
    write_response(
        socket,
        "200 OK",
        "application/json; charset=utf-8",
        ok_json.as_bytes(),
        "",
    )
    .await;
}

async fn handle_client(
    mut socket: TcpStream,
    expected_token: String,
    app: AppHandle,
    session_arc: Arc<Mutex<Option<ActiveLanShareSession>>>,
) {
    let Some(req_head) = read_http_request_head(&mut socket).await else {
        return;
    };
    if req_head.method == "OPTIONS" {
        write_response(&mut socket, "204 No Content", "text/plain", b"", "").await;
        return;
    }

    let (path, query) = match req_head.target.split_once('?') {
        Some((p, q)) => (p, q),
        None => (req_head.target.as_str(), ""),
    };

    let Some((provided_tok, route)) = parse_lan_route(path) else {
        write_response(
            &mut socket,
            "404 Not Found",
            "text/plain; charset=utf-8",
            b"Percorso non trovato",
            "",
        )
        .await;
        return;
    };

    if !tokens_equal(&expected_token, provided_tok) {
        write_response(
            &mut socket,
            "403 Forbidden",
            "text/plain; charset=utf-8",
            b"Token non valido",
            "",
        )
        .await;
        return;
    }

    match (req_head.method.as_str(), route) {
        ("GET", LanRoute::Index) => {
            let html = build_mobile_page_html(&expected_token);
            write_response(
                &mut socket,
                "200 OK",
                "text/html; charset=utf-8",
                html.as_bytes(),
                "",
            )
            .await;
        }
        ("HEAD", LanRoute::Index) => {
            write_response(&mut socket, "200 OK", "text/html; charset=utf-8", b"", "").await;
        }
        ("GET", LanRoute::Files) => {
            let entries: Vec<SharedFileEntry> = collect_shared_files(&app)
                .into_iter()
                .map(|it| SharedFileEntry {
                    id: it.id,
                    name: it.name,
                    extension: it.extension,
                    size_bytes: it.size_bytes,
                    size_label: it.size_label,
                })
                .collect();
            let body = serde_json::to_vec(&entries).unwrap_or_else(|_| b"[]".to_vec());
            write_response(
                &mut socket,
                "200 OK",
                "application/json; charset=utf-8",
                &body,
                "",
            )
            .await;
        }
        ("GET", LanRoute::Download(id)) | ("HEAD", LanRoute::Download(id)) => {
            let id_owned = id.to_string();
            handle_download(&mut socket, &req_head.method, &id_owned, &app, &session_arc).await;
        }
        ("POST", LanRoute::Upload) => {
            let query_owned = query.to_string();
            handle_upload(&mut socket, &query_owned, req_head, &app, &session_arc).await;
        }
        _ => {
            write_response(
                &mut socket,
                "405 Method Not Allowed",
                "text/plain; charset=utf-8",
                b"Metodo non consentito",
                "",
            )
            .await;
        }
    }
}

fn stop_active_session(session_arc: &Arc<Mutex<Option<ActiveLanShareSession>>>) {
    let tx_opt = {
        let mut guard = session_arc.lock().unwrap_or_else(|e| e.into_inner());
        guard.take().and_then(|mut s| s.shutdown_tx.take())
    };
    if let Some(tx) = tx_opt {
        let _ = tx.send(());
    }
}

pub fn shutdown_lan_share_on_exit(app: &AppHandle) {
    if let Some(state) = app.try_state::<LanShareState>() {
        stop_active_session(&state.session);
    }
}

#[tauri::command]
pub fn get_lan_share_status(
    app: AppHandle,
    state: State<'_, LanShareState>,
) -> LanShareStatusPayload {
    let shared_count = collect_shared_files(&app).len();
    let guard = state.session.lock().unwrap_or_else(|e| e.into_inner());
    build_status_snapshot(guard.as_ref(), shared_count)
}

#[tauri::command]
pub async fn start_lan_share_session(
    duration_minutes: Option<u32>,
    app: AppHandle,
    state: State<'_, LanShareState>,
) -> Result<LanShareStatusPayload, String> {
    let mins = duration_minutes
        .unwrap_or(DEFAULT_SESSION_MINUTES)
        .clamp(1, 60);
    let lan_ip =
        detect_lan_ipv4().ok_or_else(|| "Nessuna rete Wi-Fi/LAN attiva rilevata.".to_string())?;

    // Chiude un'eventuale sessione precedente prima di aprirne una nuova
    stop_active_session(&state.session);

    let listener = TcpListener::bind(("0.0.0.0", 0))
        .await
        .map_err(|e| format!("Impossibile avviare il server locale: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Impossibile leggere la porta locale: {e}"))?
        .port();

    let token = generate_session_token();
    let ip_str = lan_ip.to_string();
    let url = format!("http://{ip_str}:{port}/s/{token}");
    let expires_at_unix = Utc::now().timestamp() + (mins as i64) * 60;
    let (shutdown_tx, mut shutdown_rx) = oneshot::channel::<()>();

    let session_arc = state.session.clone();
    {
        let mut guard = session_arc.lock().unwrap_or_else(|e| e.into_inner());
        *guard = Some(ActiveLanShareSession {
            token: token.clone(),
            local_ip: ip_str,
            port,
            url,
            expires_at_unix,
            received_count: 0,
            sent_count: 0,
            last_event: None,
            shutdown_tx: Some(shutdown_tx),
        });
    }

    let shared_count = collect_shared_files(&app).len();
    let initial_payload = {
        let guard = session_arc.lock().unwrap_or_else(|e| e.into_inner());
        build_status_snapshot(guard.as_ref(), shared_count)
    };
    let _ = app.emit("lan-share:update", &initial_payload);

    let app_loop = app.clone();
    let session_loop = session_arc.clone();
    let token_loop = token.clone();
    let ttl = Duration::from_secs((mins as u64) * 60);

    tauri::async_runtime::spawn(async move {
        let expiry = tokio::time::sleep(ttl);
        tokio::pin!(expiry);

        loop {
            tokio::select! {
                _ = &mut shutdown_rx => {
                    break;
                }
                _ = &mut expiry => {
                    let should_emit = {
                        let mut guard = session_loop.lock().unwrap_or_else(|e| e.into_inner());
                        if guard.as_ref().map(|s| s.token.as_str()) == Some(token_loop.as_str()) {
                            *guard = None;
                            true
                        } else {
                            false
                        }
                    };
                    if should_emit {
                        emit_status_update(&app_loop, &session_loop);
                    }
                    break;
                }
                accept_res = listener.accept() => {
                    let Ok((socket, _)) = accept_res else {
                        break;
                    };
                    let app_c = app_loop.clone();
                    let sess_c = session_loop.clone();
                    let tok_c = token_loop.clone();
                    tokio::spawn(async move {
                        handle_client(socket, tok_c, app_c, sess_c).await;
                    });
                }
            }
        }
    });

    Ok(initial_payload)
}

#[tauri::command]
pub fn stop_lan_share_session(
    app: AppHandle,
    state: State<'_, LanShareState>,
) -> LanShareStatusPayload {
    stop_active_session(&state.session);
    let shared_count = collect_shared_files(&app).len();
    let payload = build_status_snapshot(None, shared_count);
    let _ = app.emit("lan-share:update", &payload);
    payload
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_session_tokens_accurately() {
        assert!(tokens_equal("0123456789abcdef", "0123456789abcdef"));
        assert!(!tokens_equal("0123456789abcdef", "0123456789abcdee"));
        assert!(!tokens_equal("0123456789abcdef", "short"));
    }

    #[test]
    fn validates_lan_ipv4_addresses() {
        assert!(is_valid_lan_ipv4(Ipv4Addr::new(192, 168, 1, 42)));
        assert!(is_valid_lan_ipv4(Ipv4Addr::new(10, 0, 0, 15)));
        assert!(is_valid_lan_ipv4(Ipv4Addr::new(172, 16, 4, 8)));
        assert!(!is_valid_lan_ipv4(Ipv4Addr::LOCALHOST));
        assert!(!is_valid_lan_ipv4(Ipv4Addr::UNSPECIFIED));
        assert!(!is_valid_lan_ipv4(Ipv4Addr::new(169, 254, 10, 5)));
        assert!(!is_valid_lan_ipv4(Ipv4Addr::BROADCAST));
    }

    #[test]
    fn sanitizes_upload_filenames_against_traversal_and_reserved_names() {
        assert_eq!(sanitize_upload_filename("../../evil.exe"), "evil.exe");
        assert_eq!(
            sanitize_upload_filename(r"C:\tmp\foto:1?.jpg "),
            "foto_1_.jpg"
        );
        assert_eq!(sanitize_upload_filename("CON.txt"), "_CON.txt");
        assert_eq!(sanitize_upload_filename("   ...  "), "file_ricevuto");
        assert_eq!(
            sanitize_upload_filename("cafè_estate.png"),
            "cafè_estate.png"
        );
    }

    #[test]
    fn parses_lan_routes_strictly() {
        assert_eq!(
            parse_lan_route("/s/abc123"),
            Some(("abc123", LanRoute::Index))
        );
        assert_eq!(
            parse_lan_route("/s/abc123/"),
            Some(("abc123", LanRoute::Index))
        );
        assert_eq!(
            parse_lan_route("/s/abc123/files"),
            Some(("abc123", LanRoute::Files))
        );
        assert_eq!(
            parse_lan_route("/s/abc123/upload"),
            Some(("abc123", LanRoute::Upload))
        );
        assert_eq!(
            parse_lan_route("/s/abc123/dl/item99"),
            Some(("abc123", LanRoute::Download("item99")))
        );
        assert_eq!(parse_lan_route("/s/abc123/dl/../etc"), None);
        assert_eq!(parse_lan_route("/s//files"), None);
        assert_eq!(parse_lan_route("/other"), None);
    }

    #[test]
    fn decodes_query_params_and_encodes_utf8_headers() {
        assert_eq!(
            extract_query_param("name=foto%20caf%C3%A8.jpg", "name"),
            Some("foto cafè.jpg".to_string())
        );
        assert_eq!(
            extract_query_param("name=a%2Bb.txt", "name"),
            Some("a+b.txt".to_string())
        );
        assert_eq!(percent_encode_utf8("a b.txt"), "a%20b.txt");
        assert_eq!(ascii_safe_header_filename("cafè\"1.jpg"), "caf__1.jpg");
    }

    #[test]
    fn creates_unique_destination_path_on_collision() {
        let tmp = std::env::temp_dir().join(format!("wdi_lan_share_test_{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        fs::create_dir_all(&tmp).unwrap();
        fs::write(tmp.join("foto.jpg"), b"x").unwrap();
        let next = make_unique_dest_path(&tmp, "foto.jpg");
        assert_eq!(next.file_name().unwrap(), "foto_1.jpg");
        let _ = fs::remove_dir_all(&tmp);
    }
}
