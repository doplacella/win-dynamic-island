use chrono::{DateTime, Local, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::ffi::c_void;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex};

static WHATSAPP_DETAILED_CONSUMERS: AtomicU32 = AtomicU32::new(0);
static WHATSAPP_LIVE_IN_ULTRA: AtomicBool = AtomicBool::new(false);

pub fn set_whatsapp_live_in_ultra(enabled: bool) {
    WHATSAPP_LIVE_IN_ULTRA.store(enabled, Ordering::SeqCst);
}
use std::time::{Duration, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};
use windows::core::{w, HSTRING};
use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetWindowTextW, IsIconic, IsWindowVisible, SetForegroundWindow, ShowWindow,
    SW_RESTORE, SW_SHOWNORMAL,
};

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WhatsAppMessageItem {
    pub id: String,
    pub sender: String,
    pub group_name: Option<String>,
    pub message: String,
    pub time_label: String,
    pub timestamp_unix: i64,
    pub unread: bool,
    pub source: String, // "desktop" | "web"
}

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct WhatsAppStatePayload {
    pub unread_count: usize,
    pub total_count: usize,
    pub whatsapp_installed: bool,
    pub is_running: bool,
    pub items: Vec<WhatsAppMessageItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct PersistedWhatsAppState {
    read_ids: Vec<String>,
    dismissed_ids: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Default)]
struct DbSignature {
    db_len: u64,
    db_mtime_nanos: u128,
    wal_len: u64,
    wal_mtime_nanos: u128,
    persisted_rev: u64,
}

pub struct WhatsAppState {
    pub payload: Arc<Mutex<WhatsAppStatePayload>>,
    persisted: Arc<Mutex<PersistedWhatsAppState>>,
    persisted_rev: Arc<std::sync::atomic::AtomicU64>,
    state_path: PathBuf,
}

fn current_wpn_signature(rev: u64) -> DbSignature {
    let Ok(local_app_data) = std::env::var("LOCALAPPDATA") else {
        return DbSignature {
            persisted_rev: rev,
            ..Default::default()
        };
    };
    let notif_dir = Path::new(&local_app_data)
        .join("Microsoft")
        .join("Windows")
        .join("Notifications");

    let file_sig = |p: PathBuf| -> (u64, u128) {
        fs::metadata(p)
            .ok()
            .map(|m| {
                let nanos = m
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_nanos())
                    .unwrap_or(0);
                (m.len(), nanos)
            })
            .unwrap_or((0, 0))
    };

    let (db_len, db_mtime_nanos) = file_sig(notif_dir.join("wpndatabase.db"));
    let (wal_len, wal_mtime_nanos) = file_sig(notif_dir.join("wpndatabase.db-wal"));

    DbSignature {
        db_len,
        db_mtime_nanos,
        wal_len,
        wal_mtime_nanos,
        persisted_rev: rev,
    }
}

fn save_persisted(path: &Path, data: &PersistedWhatsAppState) {
    if let Ok(json) = serde_json::to_string_pretty(data) {
        let _ = fs::write(path, json);
    }
}

fn trim_id_history(ids: &mut Vec<String>, max_len: usize) {
    if ids.len() > max_len {
        let drain_count = ids.len() - max_len;
        ids.drain(0..drain_count);
    }
}

fn decode_xml_entities(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut rest = input;

    while let Some(amp_idx) = rest.find('&') {
        out.push_str(&rest[..amp_idx]);
        let after_amp = &rest[amp_idx + 1..];
        if let Some(semi_idx) = after_amp.find(';') {
            let entity = &after_amp[..semi_idx];
            let replaced = match entity {
                "amp" => Some("&".to_string()),
                "lt" => Some("<".to_string()),
                "gt" => Some(">".to_string()),
                "quot" => Some("\"".to_string()),
                "apos" => Some("'".to_string()),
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
        out.push('&');
        rest = after_amp;
    }

    out.push_str(rest);
    out
}

fn extract_xml_attr(tag_header: &str, attr_name: &str) -> Option<String> {
    for quote in ['"', '\''] {
        let needle = format!("{attr_name}={quote}");
        if let Some(start) = tag_header.find(&needle) {
            let val_start = start + needle.len();
            if let Some(end) = tag_header[val_start..].find(quote) {
                return Some(decode_xml_entities(&tag_header[val_start..val_start + end]));
            }
        }
    }
    None
}

fn extract_text_elements(toast_xml: &str) -> Vec<String> {
    let mut results = Vec::new();
    let mut cursor = toast_xml;

    while let Some(open_idx) = cursor.find("<text") {
        let after_open = &cursor[open_idx..];
        let Some(tag_end) = after_open.find('>') else {
            break;
        };
        if after_open[..tag_end].ends_with('/') {
            cursor = &after_open[tag_end + 1..];
            continue;
        }
        let body_start = tag_end + 1;
        let Some(close_idx) = after_open[body_start..].find("</text>") else {
            break;
        };
        let raw_text = &after_open[body_start..body_start + close_idx];
        let decoded = decode_xml_entities(raw_text).trim().to_string();
        if !decoded.is_empty() {
            results.push(decoded);
        }
        cursor = &after_open[body_start + close_idx + 7..];
    }

    results
}

fn format_message_time(unix_ts: i64) -> String {
    let now_local = Local::now();
    let now_ts = Utc::now().timestamp();
    let diff = (now_ts - unix_ts).max(0);

    if diff < 60 {
        "Adesso".to_string()
    } else if diff < 3600 {
        format!("{}m", diff / 60)
    } else if let Some(dt) = DateTime::from_timestamp(unix_ts, 0) {
        let local_dt = dt.with_timezone(&Local);
        if local_dt.date_naive() == now_local.date_naive() {
            local_dt.format("%H:%M").to_string()
        } else {
            local_dt.format("%d/%m %H:%M").to_string()
        }
    } else {
        "Recente".to_string()
    }
}

fn compute_stable_id(sender: &str, group_name: Option<&str>, message: &str, ts: i64) -> String {
    let mut hasher = Sha256::new();
    hasher.update(sender.as_bytes());
    hasher.update(b"|");
    hasher.update(group_name.unwrap_or("").as_bytes());
    hasher.update(b"|");
    hasher.update(message.as_bytes());
    hasher.update(b"|");
    // Raggruppa per finestra di 5 secondi se displayTimestamp manca
    hasher.update((ts / 5).to_le_bytes());
    let digest = hasher.finalize();
    format!("{:x}", digest)[..20].to_string()
}

fn parse_whatsapp_toast_xml(
    toast_xml: &str,
    fallback_ts: i64,
) -> Option<(String, Option<String>, String, i64, String)> {
    let header_end = toast_xml.find('>')?;
    let header = &toast_xml[..header_end];
    let lower_xml = toast_xml.to_lowercase();

    let launch_attr = extract_xml_attr(header, "launch").unwrap_or_default();
    let launch_lower = launch_attr.to_lowercase();

    let is_whatsapp_desktop = launch_lower.contains("whatsapp")
        || launch_lower.contains("jid=")
        || launch_lower.contains("chat_jid")
        || launch_lower.contains("wa_")
        || lower_xml.contains("5319275a.whatsappdesktop");

    let is_whatsapp_web = !is_whatsapp_desktop
        && (lower_xml.contains("web.whatsapp.com") || lower_xml.contains(">whatsapp<"));

    if !is_whatsapp_desktop && !is_whatsapp_web {
        return None;
    }

    let source = if is_whatsapp_desktop {
        "desktop".to_string()
    } else {
        "web".to_string()
    };

    let mut texts = extract_text_elements(toast_xml);
    // Rimuove eventuali etichette di dominio del browser ("web.whatsapp.com", "WhatsApp")
    texts.retain(|t| {
        let tl = t.trim().to_lowercase();
        tl != "web.whatsapp.com" && tl != "whatsapp" && tl != "whatsapp web"
    });

    if texts.is_empty() {
        return None;
    }

    let (sender, group_name, message) = if texts.len() >= 3 {
        // Formato tipico gruppi: [Nome Gruppo, Mittente, Messaggio] oppure [Mittente @ Gruppo, Messaggio, Extra]
        if let Some((s_part, g_part)) = texts[0].split_once(" @ ") {
            (
                s_part.trim().to_string(),
                Some(g_part.trim().to_string()),
                texts[1..].join(" · "),
            )
        } else {
            (
                texts[1].clone(),
                Some(texts[0].clone()),
                texts[2..].join(" · "),
            )
        }
    } else if texts.len() == 2 {
        let title = &texts[0];
        let body = &texts[1];

        if let Some((s_part, g_part)) = title.split_once(" @ ") {
            (
                s_part.trim().to_string(),
                Some(g_part.trim().to_string()),
                body.clone(),
            )
        } else if let Some((member, msg_body)) = body.split_once(": ") {
            // Nei gruppi WhatsApp Desktop spesso title = "Nome Gruppo" e body = "Mario: Ciao"
            if !member.is_empty() && member.len() <= 42 && !member.contains('\n') {
                (
                    member.trim().to_string(),
                    Some(title.clone()),
                    msg_body.trim().to_string(),
                )
            } else {
                (title.clone(), None, body.clone())
            }
        } else {
            (title.clone(), None, body.clone())
        }
    } else {
        ("WhatsApp".to_string(), None, texts[0].clone())
    };

    if message.trim().is_empty() {
        return None;
    }

    let timestamp_unix = extract_xml_attr(header, "displayTimestamp")
        .and_then(|ts_str| DateTime::parse_from_rfc3339(&ts_str).ok())
        .map(|dt| dt.timestamp())
        .unwrap_or(fallback_ts);

    Some((sender, group_name, message, timestamp_unix, source))
}

fn scan_wpndatabase_toasts(persisted: &PersistedWhatsAppState) -> Vec<WhatsAppMessageItem> {
    let Ok(local_app_data) = std::env::var("LOCALAPPDATA") else {
        return Vec::new();
    };

    let notif_dir = Path::new(&local_app_data)
        .join("Microsoft")
        .join("Windows")
        .join("Notifications");

    let db_files = [
        notif_dir.join("wpndatabase.db"),
        notif_dir.join("wpndatabase.db-wal"),
    ];

    let read_set: HashSet<&str> = persisted.read_ids.iter().map(String::as_str).collect();
    let dismissed_set: HashSet<&str> = persisted.dismissed_ids.iter().map(String::as_str).collect();

    let mut by_id: HashMap<String, WhatsAppMessageItem> = HashMap::new();

    for path in &db_files {
        let Ok(meta) = fs::metadata(path) else {
            continue;
        };
        // Limite prudenziale di 12 MB per evitare picchi di RAM nella lettura del DB notifiche
        if meta.len() > 12 * 1024 * 1024 {
            continue;
        }
        let file_mtime_unix = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs() as i64)
            .unwrap_or_else(|| Utc::now().timestamp());
        let Ok(bytes) = fs::read(path) else {
            continue;
        };

        // Scansiona tutti i blocchi <toast ...>...</toast> UTF-8 presenti nelle pagine SQLite / WAL
        let mut idx = 0usize;
        while idx + 14 < bytes.len() {
            let Some(rel_start) = bytes[idx..].windows(6).position(|w| w == b"<toast") else {
                break;
            };
            let start = idx + rel_start;
            let search_end = (start + 16_384).min(bytes.len());

            let Some(rel_close) = bytes[start..search_end]
                .windows(8)
                .position(|w| w == b"</toast>")
            else {
                idx = start + 6;
                continue;
            };
            let end = start + rel_close + 8;
            idx = end;

            let xml_str = String::from_utf8_lossy(&bytes[start..end]);
            let Some((sender, group_name, message, ts_unix, source)) =
                parse_whatsapp_toast_xml(&xml_str, file_mtime_unix)
            else {
                continue;
            };

            let id = compute_stable_id(&sender, group_name.as_deref(), &message, ts_unix);
            if dismissed_set.contains(id.as_str()) {
                continue;
            }

            let unread = !read_set.contains(id.as_str());
            let item = WhatsAppMessageItem {
                id: id.clone(),
                sender,
                group_name,
                message,
                time_label: format_message_time(ts_unix),
                timestamp_unix: ts_unix,
                unread,
                source,
            };

            by_id
                .entry(id)
                .and_modify(|existing| {
                    if item.timestamp_unix >= existing.timestamp_unix {
                        *existing = item.clone();
                    }
                })
                .or_insert(item);
        }
    }

    let mut list: Vec<WhatsAppMessageItem> = by_id.into_values().collect();
    list.sort_by_key(|a| std::cmp::Reverse(a.timestamp_unix));
    list.truncate(25);
    list
}

fn is_whatsapp_installed_on_pc() -> bool {
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let packages_dir = Path::new(&local_app_data).join("Packages");
        if let Ok(entries) = fs::read_dir(packages_dir) {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_lowercase();
                if name.starts_with("5319275a.whatsappdesktop") {
                    return true;
                }
            }
        }
        let exe_path = Path::new(&local_app_data)
            .join("WhatsApp")
            .join("WhatsApp.exe");
        if exe_path.exists() {
            return true;
        }
    }
    false
}

unsafe extern "system" fn find_whatsapp_window_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
    if lparam.0 == 0 {
        return BOOL(0);
    }
    let out_ptr = lparam.0 as *mut Option<isize>;
    if !IsWindowVisible(hwnd).as_bool() {
        return BOOL(1);
    }

    let mut buf = [0u16; 256];
    let len = GetWindowTextW(hwnd, &mut buf) as usize;
    if len == 0 {
        return BOOL(1);
    }

    let title = String::from_utf16_lossy(&buf[..len]);
    let trimmed = title.trim();
    // WhatsApp Desktop ha titolo "WhatsApp" oppure "(3) WhatsApp"
    let is_wa =
        trimmed == "WhatsApp" || (trimmed.starts_with('(') && trimmed.ends_with(") WhatsApp"));

    if is_wa {
        *out_ptr = Some(hwnd.0 as isize);
        return BOOL(0);
    }

    BOOL(1)
}

fn find_whatsapp_window_hwnd() -> Option<isize> {
    let mut found: Option<isize> = None;
    let ptr = &mut found as *mut Option<isize> as isize;
    unsafe {
        let _ = EnumWindows(Some(find_whatsapp_window_proc), LPARAM(ptr));
    }
    found
}

fn build_whatsapp_payload(persisted: &PersistedWhatsAppState) -> WhatsAppStatePayload {
    let items = scan_wpndatabase_toasts(persisted);
    let unread_count = items.iter().filter(|m| m.unread).count();
    let total_count = items.len();
    let is_running = find_whatsapp_window_hwnd().is_some();
    let whatsapp_installed = is_running || is_whatsapp_installed_on_pc() || total_count > 0;

    WhatsAppStatePayload {
        unread_count,
        total_count,
        whatsapp_installed,
        is_running,
        items,
    }
}

pub fn init_whatsapp(app: AppHandle) -> WhatsAppState {
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&data_dir);
    let state_path = data_dir.join("whatsapp_state.json");

    let initial_persisted: PersistedWhatsAppState = fs::read_to_string(&state_path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();

    let initial_payload = build_whatsapp_payload(&initial_persisted);
    let payload = Arc::new(Mutex::new(initial_payload));
    let persisted = Arc::new(Mutex::new(initial_persisted));
    let persisted_rev = Arc::new(std::sync::atomic::AtomicU64::new(1));

    let payload_clone = payload.clone();
    let persisted_clone = persisted.clone();
    let rev_clone = persisted_rev.clone();

    std::thread::spawn(move || {
        let mut last_sig = current_wpn_signature(1);
        let mut last_rev: u64 = 1;
        let mut last_db_scan = std::time::Instant::now();
        loop {
            let detailed = WHATSAPP_DETAILED_CONSUMERS.load(Ordering::SeqCst) > 0;
            std::thread::sleep(Duration::from_secs(if detailed { 4 } else { 12 }));
            if crate::is_widgets_paused() && !WHATSAPP_LIVE_IN_ULTRA.load(Ordering::SeqCst) {
                continue;
            }

            let rev_now = rev_clone.load(Ordering::SeqCst);
            let rev_changed = rev_now != last_rev;
            let sig_now = current_wpn_signature(rev_now);
            if sig_now == last_sig {
                continue;
            }
            let min_db_interval = if detailed {
                Duration::from_secs(10)
            } else {
                Duration::from_secs(30)
            };
            if !rev_changed && last_db_scan.elapsed() < min_db_interval {
                continue;
            }
            last_rev = rev_now;
            last_sig = sig_now;
            last_db_scan = std::time::Instant::now();

            let next = {
                let p_guard = persisted_clone.lock().unwrap();
                build_whatsapp_payload(&p_guard)
            };

            let mut guard = payload_clone.lock().unwrap();
            if *guard != next {
                *guard = next.clone();
                let _ = app.emit("whatsapp:update", &next);
            }
        }
    });

    WhatsAppState {
        payload,
        persisted,
        persisted_rev,
        state_path,
    }
}

#[tauri::command]
pub fn set_whatsapp_detailed_active(active: bool) {
    if active {
        WHATSAPP_DETAILED_CONSUMERS.fetch_add(1, Ordering::SeqCst);
    } else {
        let mut cur = WHATSAPP_DETAILED_CONSUMERS.load(Ordering::SeqCst);
        while cur > 0 {
            match WHATSAPP_DETAILED_CONSUMERS.compare_exchange_weak(
                cur,
                cur - 1,
                Ordering::SeqCst,
                Ordering::SeqCst,
            ) {
                Ok(_) => break,
                Err(next) => cur = next,
            }
        }
    }
}

#[tauri::command]
pub fn get_whatsapp_state(state: State<'_, WhatsAppState>) -> WhatsAppStatePayload {
    state.payload.lock().unwrap().clone()
}

#[tauri::command]
pub fn refresh_whatsapp(app: AppHandle, state: State<'_, WhatsAppState>) -> WhatsAppStatePayload {
    let next = {
        let p_guard = state.persisted.lock().unwrap();
        build_whatsapp_payload(&p_guard)
    };
    *state.payload.lock().unwrap() = next.clone();
    let _ = app.emit("whatsapp:update", &next);
    next
}

#[tauri::command]
pub fn whatsapp_mark_read(
    id: String,
    app: AppHandle,
    state: State<'_, WhatsAppState>,
) -> WhatsAppStatePayload {
    let next = {
        let mut p_guard = state.persisted.lock().unwrap();
        if !p_guard.read_ids.iter().any(|existing| existing == &id) {
            p_guard.read_ids.push(id);
            trim_id_history(&mut p_guard.read_ids, 250);
            save_persisted(&state.state_path, &p_guard);
            state
                .persisted_rev
                .fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        }
        build_whatsapp_payload(&p_guard)
    };
    *state.payload.lock().unwrap() = next.clone();
    let _ = app.emit("whatsapp:update", &next);
    next
}

#[tauri::command]
pub fn whatsapp_mark_all_read(
    app: AppHandle,
    state: State<'_, WhatsAppState>,
) -> WhatsAppStatePayload {
    let current_ids: Vec<String> = state
        .payload
        .lock()
        .unwrap()
        .items
        .iter()
        .map(|i| i.id.clone())
        .collect();

    let next = {
        let mut p_guard = state.persisted.lock().unwrap();
        for id in current_ids {
            if !p_guard.read_ids.iter().any(|existing| existing == &id) {
                p_guard.read_ids.push(id);
            }
        }
        trim_id_history(&mut p_guard.read_ids, 250);
        save_persisted(&state.state_path, &p_guard);
        state
            .persisted_rev
            .fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        build_whatsapp_payload(&p_guard)
    };
    *state.payload.lock().unwrap() = next.clone();
    let _ = app.emit("whatsapp:update", &next);
    next
}

#[tauri::command]
pub fn whatsapp_clear_all(app: AppHandle, state: State<'_, WhatsAppState>) -> WhatsAppStatePayload {
    let current_ids: Vec<String> = state
        .payload
        .lock()
        .unwrap()
        .items
        .iter()
        .map(|i| i.id.clone())
        .collect();

    let next = {
        let mut p_guard = state.persisted.lock().unwrap();
        for id in current_ids {
            if !p_guard.dismissed_ids.iter().any(|existing| existing == &id) {
                p_guard.dismissed_ids.push(id);
            }
        }
        trim_id_history(&mut p_guard.dismissed_ids, 250);
        save_persisted(&state.state_path, &p_guard);
        state
            .persisted_rev
            .fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        build_whatsapp_payload(&p_guard)
    };
    *state.payload.lock().unwrap() = next.clone();
    let _ = app.emit("whatsapp:update", &next);
    next
}

#[tauri::command]
pub fn open_whatsapp_app(
    message_id: Option<String>,
    app: AppHandle,
    state: State<'_, WhatsAppState>,
) {
    if let Some(id) = message_id {
        let _ = whatsapp_mark_read(id, app, state);
    }

    if let Some(hwnd_raw) = find_whatsapp_window_hwnd() {
        let hwnd = HWND(hwnd_raw as *mut c_void);
        unsafe {
            if IsIconic(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_RESTORE);
            }
            let _ = SetForegroundWindow(hwnd);
        }
        return;
    }

    let wide_uri = HSTRING::from("whatsapp:");
    unsafe {
        ShellExecuteW(None, w!("open"), &wide_uri, None, None, SW_SHOWNORMAL);
    }
}

#[tauri::command]
pub fn open_contact_action(scheme: String, value: String) {
    let trimmed = value.trim();
    match scheme.as_str() {
        "whatsapp" => {
            let mut digits: String = trimmed.chars().filter(|c| c.is_ascii_digit()).collect();
            if let Some(rest) = digits.strip_prefix("00") {
                digits = rest.to_string();
            }
            // Se è un cellulare italiano salvato senza prefisso internazionale (10 cifre che iniziano con 3)
            if digits.len() == 10 && digits.starts_with('3') && !trimmed.starts_with('+') {
                digits = format!("39{digits}");
            }

            if digits.is_empty() {
                let wide = HSTRING::from("whatsapp:");
                unsafe {
                    ShellExecuteW(None, w!("open"), &wide, None, None, SW_SHOWNORMAL);
                }
                return;
            }

            let uri = HSTRING::from(format!("whatsapp://send?phone={digits}"));
            let res = unsafe { ShellExecuteW(None, w!("open"), &uri, None, None, SW_SHOWNORMAL) };
            if (res.0 as isize) <= 32 {
                let fallback = HSTRING::from(format!("https://wa.me/{digits}"));
                unsafe {
                    ShellExecuteW(None, w!("open"), &fallback, None, None, SW_SHOWNORMAL);
                }
            }
        }
        "mailto" => {
            if !trimmed.contains('@')
                || trimmed
                    .chars()
                    .any(|c| c.is_whitespace() || c == '\r' || c == '\n')
            {
                return;
            }
            let uri = HSTRING::from(format!("mailto:{trimmed}"));
            unsafe {
                ShellExecuteW(None, w!("open"), &uri, None, None, SW_SHOWNORMAL);
            }
        }
        "tel" => {
            let has_plus = trimmed.starts_with('+');
            let digits: String = trimmed.chars().filter(|c| c.is_ascii_digit()).collect();
            if digits.is_empty() {
                return;
            }
            let tel_target = if has_plus {
                format!("tel:+{digits}")
            } else {
                format!("tel:{digits}")
            };
            let uri = HSTRING::from(tel_target);
            unsafe {
                ShellExecuteW(None, w!("open"), &uri, None, None, SW_SHOWNORMAL);
            }
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trims_id_history_keeping_newest_entries() {
        let mut ids = vec![
            "a".to_string(),
            "b".to_string(),
            "c".to_string(),
            "d".to_string(),
        ];
        trim_id_history(&mut ids, 2);
        assert_eq!(ids, vec!["c".to_string(), "d".to_string()]);
        trim_id_history(&mut ids, 5);
        assert_eq!(ids.len(), 2);
    }

    #[test]
    fn decodes_xml_entities_and_extracts_attributes_and_texts() {
        assert_eq!(
            decode_xml_entities("A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos; &#65; &#x42;"),
            "A & B <C> \"D\" 'E' A B"
        );
        assert_eq!(decode_xml_entities("raw &unknown; &"), "raw &unknown; &");

        let header = r#"<toast launch="whatsapp://chat?a=1&amp;b=2" displayTimestamp='2026-12-24T10:30:00Z'>"#;
        assert_eq!(
            extract_xml_attr(header, "launch").as_deref(),
            Some("whatsapp://chat?a=1&b=2")
        );
        assert_eq!(
            extract_xml_attr(header, "displayTimestamp").as_deref(),
            Some("2026-12-24T10:30:00Z")
        );
        assert_eq!(extract_xml_attr(header, "missing"), None);

        let xml = r#"<binding><text id="1">  Ciao &amp; benvenuto </text><text/><text>   </text><text>Seconda</text></binding>"#;
        assert_eq!(
            extract_text_elements(xml),
            vec!["Ciao & benvenuto".to_string(), "Seconda".to_string()]
        );
    }

    #[test]
    fn computes_stable_id_bucketed_in_five_second_windows() {
        let id1 = compute_stable_id("Mario", Some("Team"), "Ciao", 1_700_000_001);
        let id2 = compute_stable_id("Mario", Some("Team"), "Ciao", 1_700_000_004);
        let id3 = compute_stable_id("Mario", Some("Team"), "Ciao", 1_700_000_010);
        assert_eq!(id1.len(), 20);
        assert_eq!(id1, id2);
        assert_ne!(id1, id3);
    }

    #[test]
    fn parses_direct_group_web_and_non_whatsapp_toast_xml() {
        let direct_xml = r#"<toast launch="whatsapp://send?jid=123"><visual><binding><text>Mario Rossi</text><text>Ci vediamo alle 10</text></binding></visual></toast>"#;
        let (sender, group, msg, ts, src) =
            parse_whatsapp_toast_xml(direct_xml, 1_700_000_000).expect("direct toast");
        assert_eq!(sender, "Mario Rossi");
        assert_eq!(group, None);
        assert_eq!(msg, "Ci vediamo alle 10");
        assert_eq!(ts, 1_700_000_000);
        assert_eq!(src, "desktop");

        let group_xml = r#"<toast launch="chat_jid=abc" displayTimestamp="2026-12-24T10:30:00Z"><visual><binding><text>Progetto X</text><text>Luca: Tutto pronto &amp; inviato</text></binding></visual></toast>"#;
        let expected_ts = DateTime::parse_from_rfc3339("2026-12-24T10:30:00Z")
            .unwrap()
            .timestamp();
        let (g_sender, g_group, g_msg, g_ts, g_src) =
            parse_whatsapp_toast_xml(group_xml, 0).expect("group toast");
        assert_eq!(g_sender, "Luca");
        assert_eq!(g_group.as_deref(), Some("Progetto X"));
        assert_eq!(g_msg, "Tutto pronto & inviato");
        assert_eq!(g_ts, expected_ts);
        assert_eq!(g_src, "desktop");

        let web_xml = r#"<toast><visual><binding><text>web.whatsapp.com</text><text>Anna @ Team</text><text>Ciao a tutti</text><text>Link allegato</text></binding></visual></toast>"#;
        let (w_sender, w_group, w_msg, w_ts, w_src) =
            parse_whatsapp_toast_xml(web_xml, 42).expect("web toast");
        assert_eq!(w_sender, "Anna");
        assert_eq!(w_group.as_deref(), Some("Team"));
        assert_eq!(w_msg, "Ciao a tutti · Link allegato");
        assert_eq!(w_ts, 42);
        assert_eq!(w_src, "web");

        let other_xml = r#"<toast launch="outlook"><visual><binding><text>Mail</text><text>Oggetto</text></binding></visual></toast>"#;
        assert!(parse_whatsapp_toast_xml(other_xml, 42).is_none());
    }
}
