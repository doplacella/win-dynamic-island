use chrono::{DateTime, Local, Utc};
use serde::{Deserialize, Serialize};
use std::ffi::c_void;
use std::fs;
use std::mem::size_of;
use std::path::PathBuf;
use std::sync::atomic::{AtomicIsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};
use windows::Win32::Foundation::{HANDLE, HGLOBAL, HWND};
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, GetClipboardData, GetClipboardSequenceNumber,
    IsClipboardFormatAvailable, OpenClipboard, SetClipboardData,
};
use windows::Win32::System::Memory::{
    GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP,
    VIRTUAL_KEY, VK_CONTROL, VK_V,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, GetWindowThreadProcessId, IsWindow, SetForegroundWindow,
};

const CF_UNICODETEXT: u32 = 13;
const MAX_TEXT_CHARS: usize = 32_000;

static LAST_EXTERNAL_HWND: AtomicIsize = AtomicIsize::new(0);

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardItem {
    pub id: String,
    pub text: String,
    pub preview: String,
    pub char_count: usize,
    pub is_multiline: bool,
    pub is_url: bool,
    pub pinned: bool,
    pub copied_at_unix: i64,
    pub time_label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredClipboardData {
    tracking_enabled: bool,
    max_items: usize,
    items: Vec<ClipboardItem>,
}

impl Default for StoredClipboardData {
    fn default() -> Self {
        Self {
            tracking_enabled: true,
            max_items: 20,
            items: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardStatePayload {
    pub tracking_enabled: bool,
    pub max_items: usize,
    pub items: Vec<ClipboardItem>,
}

pub struct ClipboardState {
    pub data: Arc<Mutex<StoredClipboardData>>,
    pub storage_path: PathBuf,
    pub last_written_text: Arc<Mutex<Option<String>>>,
}

fn make_preview(text: &str) -> (String, bool, bool) {
    let trimmed = text.trim();
    let is_url = trimmed.starts_with("http://") || trimmed.starts_with("https://");
    let lines: Vec<&str> = text
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .collect();
    let is_multiline = lines.len() > 1;
    let joined = if lines.is_empty() {
        text.trim().to_string()
    } else {
        lines.join(" ↵ ")
    };

    let preview: String = joined.chars().take(160).collect();
    (preview, is_multiline, is_url)
}

fn format_time_label(unix_ts: i64) -> String {
    let now_ts = Utc::now().timestamp();
    let diff = (now_ts - unix_ts).max(0);
    if diff < 60 {
        "Adesso".to_string()
    } else if diff < 3600 {
        format!("{}m fa", diff / 60)
    } else if diff < 86_400 {
        format!("{}h fa", diff / 3600)
    } else if let Some(dt) = DateTime::from_timestamp(unix_ts, 0) {
        dt.with_timezone(&Local).format("%d/%m %H:%M").to_string()
    } else {
        "Salvato".to_string()
    }
}

fn refresh_relative_labels(items: &mut [ClipboardItem]) {
    for item in items.iter_mut() {
        item.time_label = format_time_label(item.copied_at_unix);
    }
}

fn persist_clipboard_data(path: &PathBuf, data: &StoredClipboardData) {
    if let Ok(json) = serde_json::to_string_pretty(data) {
        let _ = fs::write(path, json);
    }
}

fn build_payload(data: &StoredClipboardData) -> ClipboardStatePayload {
    ClipboardStatePayload {
        tracking_enabled: data.tracking_enabled,
        max_items: data.max_items,
        items: data.items.clone(),
    }
}

unsafe fn read_clipboard_unicode_text() -> Option<String> {
    if IsClipboardFormatAvailable(CF_UNICODETEXT).is_err() {
        return None;
    }

    if OpenClipboard(None).is_err() {
        return None;
    }

    let result = match GetClipboardData(CF_UNICODETEXT) {
        Ok(handle) => {
            let hglobal = HGLOBAL(handle.0);
            let ptr = GlobalLock(hglobal) as *const u16;
            if ptr.is_null() {
                None
            } else {
                let max_u16 = GlobalSize(hglobal) / size_of::<u16>();
                let mut len = 0usize;
                while len < max_u16 && *ptr.add(len) != 0 {
                    len += 1;
                }
                let slice = std::slice::from_raw_parts(ptr, len);
                let text = String::from_utf16_lossy(slice);
                let _ = GlobalUnlock(hglobal);
                Some(text)
            }
        }
        Err(_) => None,
    };

    let _ = CloseClipboard();
    result
}

unsafe fn write_clipboard_unicode_text(text: &str) -> Result<(), String> {
    let wide: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
    let byte_len = wide.len() * size_of::<u16>();

    let hglobal = GlobalAlloc(GMEM_MOVEABLE, byte_len)
        .map_err(|e| format!("Errore allocazione memoria clipboard: {e:?}"))?;

    let ptr = GlobalLock(hglobal) as *mut u16;
    if ptr.is_null() {
        return Err("Impossibile bloccare memoria globale clipboard".to_string());
    }

    std::ptr::copy_nonoverlapping(wide.as_ptr(), ptr, wide.len());
    let _ = GlobalUnlock(hglobal);

    OpenClipboard(None).map_err(|e| format!("Clipboard occupata: {e:?}"))?;
    let _ = EmptyClipboard();
    let set_res = SetClipboardData(CF_UNICODETEXT, HANDLE(hglobal.0)));
    let _ = CloseClipboard();

    set_res.map_err(|e| format!("Errore scrittura testo negli appunti: {e:?}"))?;
    Ok(())
}

unsafe fn send_ctrl_v_to_window(target_hwnd_raw: isize) {
    if target_hwnd_raw != 0 {
        let target = HWND(target_hwnd_raw as *mut c_void);
        if IsWindow(target).as_bool() {
            let _ = SetForegroundWindow(target);
            std::thread::sleep(Duration::from_millis(45));
        }
    }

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

    let inputs = [
        make_key(VK_CONTROL, KEYBD_EVENT_FLAGS(0)),
        make_key(VK_V, KEYBD_EVENT_FLAGS(0)),
        make_key(VK_V, KEYEVENTF_KEYUP),
        make_key(VK_CONTROL, KEYEVENTF_KEYUP),
    ];

    let _ = SendInput(&inputs, size_of::<INPUT>() as i32);
}

fn trim_history_preserving_pins(items: &mut Vec<ClipboardItem>, max_items: usize) {
    if items.len() <= max_items {
        return;
    }

    let mut kept = Vec::with_capacity(items.len());
    let mut unpinned_count = 0usize;

    for item in items.drain(..) {
        if item.pinned {
            kept.push(item);
        } else if unpinned_count < max_items {
            kept.push(item);
            unpinned_count += 1;
        }
    }

    *items = kept;
}

fn record_copied_text(data: &mut StoredClipboardData, raw_text: String) -> bool {
    if !data.tracking_enabled {
        return false;
    }
    if raw_text.trim().is_empty() {
        return false;
    }

    let text: String = if raw_text.chars().count() > MAX_TEXT_CHARS {
        raw_text.chars().take(MAX_TEXT_CHARS).collect()
    } else {
        raw_text
    };

    let now_ts = Utc::now().timestamp();
    let (preview, is_multiline, is_url) = make_preview(&text);
    let char_count = text.chars().count();

    let mut was_pinned = false;
    if let Some(pos) = data.items.iter().position(|item| item.text == text) {
        was_pinned = data.items[pos].pinned;
        data.items.remove(pos);
    }

    let new_item = ClipboardItem {
        id: format!("clip-{}-{}", now_ts, rand::random::<u32>()),
        text,
        preview,
        char_count,
        is_multiline,
        is_url,
        pinned: was_pinned,
        copied_at_unix: now_ts,
        time_label: "Adesso".to_string(),
    };

    // Inserisce i fissati prima o mantiene l'ordine naturale con i fissati sempre visibili
    if was_pinned {
        data.items.insert(0, new_item);
    } else {
        let insert_idx = data
            .items
            .iter()
            .position(|item| !item.pinned)
            .unwrap_or(data.items.len());
        data.items.insert(insert_idx, new_item);
    }

    trim_history_preserving_pins(&mut data.items, data.max_items);
    refresh_relative_labels(&mut data.items);
    true
}

pub fn init_clipboard(app: &AppHandle) -> ClipboardState {
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&data_dir);
    let storage_path = data_dir.join("clipboard_history.json");

    let mut initial_data: StoredClipboardData = fs::read_to_string(&storage_path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();

    refresh_relative_labels(&mut initial_data.items);

    let data = Arc::new(Mutex::new(initial_data));
    let last_written_text: Arc<Mutex<Option<String>>> = Arc::new(Mutex::new(None));

    let app_handle = app.clone();
    let data_clone = data.clone();
    let path_clone = storage_path.clone();
    let last_written_clone = last_written_text.clone();

    std::thread::spawn(move || {
        let own_pid = std::process::id();
        let mut last_seq = unsafe { GetClipboardSequenceNumber() };

        // Cattura eventuale testo già presente negli appunti all'avvio se la cronologia è vuota
        if let Some(startup_text) = unsafe { read_clipboard_unicode_text() } {
            let mut guard = data_clone.lock().unwrap();
            if guard.items.is_empty() && record_copied_text(&mut guard, startup_text) {
                persist_clipboard_data(&path_clone, &guard);
                let _ = app_handle.emit("clipboard:update", build_payload(&guard));
            }
        }

        let mut tick: u32 = 0;

        loop {
            std::thread::sleep(Duration::from_millis(280));
            tick = tick.wrapping_add(1);

            // 1. Traccia l'ultima finestra esterna attiva (diversa dal nostro processo) per l'incolla rapido
            unsafe {
                let fg = GetForegroundWindow();
                if !fg.0.is_null() {
                    let mut fg_pid: u32 = 0;
                    GetWindowThreadProcessId(fg, Some(&mut fg_pid));
                    if fg_pid != 0 && fg_pid != own_pid {
                        LAST_EXTERNAL_HWND.store(fg.0 as isize, Ordering::SeqCst);
                    }
                }
            }

            // 2. Controlla variazioni della sequenza clipboard di Windows
            let seq = unsafe { GetClipboardSequenceNumber() };
            if seq != last_seq {
                last_seq = seq;

                if let Some(text) = unsafe { read_clipboard_unicode_text() } {
                    let is_self_write = {
                        let mut lw = last_written_clone.lock().unwrap();
                        if lw.as_deref() == Some(text.as_str()) {
                            *lw = None;
                            true
                        } else {
                            false
                        }
                    };

                    if !is_self_write {
                        let mut guard = data_clone.lock().unwrap();
                        if record_copied_text(&mut guard, text) {
                            persist_clipboard_data(&path_clone, &guard);
                            let _ = app_handle.emit("clipboard:update", build_payload(&guard));
                        }
                    }
                }
            } else if tick % 85 == 0 {
                // Aggiorna periodicamente le etichette relative ("2m fa", "1h fa")
                let mut guard = data_clone.lock().unwrap();
                if !guard.items.is_empty() {
                    let before = build_payload(&guard);
                    refresh_relative_labels(&mut guard.items);
                    let after = build_payload(&guard);
                    if before != after {
                        let _ = app_handle.emit("clipboard:update", after);
                    }
                }
            }
        }
    });

    ClipboardState {
        data,
        storage_path,
        last_written_text,
    }
}

#[tauri::command]
pub fn get_clipboard_state(state: State<'_, ClipboardState>) -> ClipboardStatePayload {
    let mut guard = state.data.lock().unwrap();
    refresh_relative_labels(&mut guard.items);
    build_payload(&guard)
}

#[tauri::command]
pub fn paste_clipboard_item(
    id: String,
    auto_paste: bool,
    app: AppHandle,
    state: State<'_, ClipboardState>,
) -> Result<ClipboardStatePayload, String> {
    let text_to_paste = {
        let mut guard = state.data.lock().unwrap();
        let pos = guard
            .items
            .iter()
            .position(|item| item.id == id)
            .ok_or_else(|| "Elemento non trovato nella cronologia".to_string())?;

        let mut item = guard.items.remove(pos);
        item.copied_at_unix = Utc::now().timestamp();
        item.time_label = "Adesso".to_string();
        let text = item.text.clone();

        if item.pinned {
            guard.items.insert(0, item);
        } else {
            let insert_idx = guard
                .items
                .iter()
                .position(|i| !i.pinned)
                .unwrap_or(guard.items.len());
            guard.items.insert(insert_idx, item);
        }

        refresh_relative_labels(&mut guard.items);
        persist_clipboard_data(&state.storage_path, &guard);
        text
    };

    *state.last_written_text.lock().unwrap() = Some(text_to_paste.clone());
    unsafe {
        write_clipboard_unicode_text(&text_to_paste)?;
    }

    let payload = {
        let guard = state.data.lock().unwrap();
        build_payload(&guard)
    };
    let _ = app.emit("clipboard:update", &payload);

    if auto_paste {
        let target_hwnd = LAST_EXTERNAL_HWND.load(Ordering::SeqCst);
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(90));
            unsafe {
                send_ctrl_v_to_window(target_hwnd);
            }
        });
    }

    Ok(payload)
}

#[tauri::command]
pub fn toggle_pin_clipboard_item(
    id: String,
    app: AppHandle,
    state: State<'_, ClipboardState>,
) -> ClipboardStatePayload {
    let mut guard = state.data.lock().unwrap();
    if let Some(pos) = guard.items.iter().position(|item| item.id == id) {
        let mut item = guard.items.remove(pos);
        item.pinned = !item.pinned;

        if item.pinned {
            guard.items.insert(0, item);
        } else {
            let insert_idx = guard
                .items
                .iter()
                .position(|i| !i.pinned)
                .unwrap_or(guard.items.len());
            guard.items.insert(insert_idx, item);
        }
        
        let max_items = guard.max_items;
        trim_history_preserving_pins(&mut guard.items, guard.max_items);
        persist_clipboard_data(&state.storage_path, &guard);
    }

    let payload = build_payload(&guard);
    let _ = app.emit("clipboard:update", &payload);
    payload
}

#[tauri::command]
pub fn delete_clipboard_item(
    id: String,
    app: AppHandle,
    state: State<'_, ClipboardState>,
) -> ClipboardStatePayload {
    let mut guard = state.data.lock().unwrap();
    guard.items.retain(|item| item.id != id);
    persist_clipboard_data(&state.storage_path, &guard);

    let payload = build_payload(&guard);
    let _ = app.emit("clipboard:update", &payload);
    payload
}

#[tauri::command]
pub fn clear_clipboard_history(
    include_pinned: bool,
    app: AppHandle,
    state: State<'_, ClipboardState>,
) -> ClipboardStatePayload {
    let mut guard = state.data.lock().unwrap();
    if include_pinned {
        guard.items.clear();
    } else {
        guard.items.retain(|item| item.pinned);
    }
    persist_clipboard_data(&state.storage_path, &guard);

    let payload = build_payload(&guard);
    let _ = app.emit("clipboard:update", &payload);
    payload
}

#[tauri::command]
pub fn set_clipboard_tracking(
    enabled: bool,
    app: AppHandle,
    state: State<'_, ClipboardState>,
) -> ClipboardStatePayload {
    let mut guard = state.data.lock().unwrap();
    guard.tracking_enabled = enabled;
    persist_clipboard_data(&state.storage_path, &guard);

    let payload = build_payload(&guard);
    let _ = app.emit("clipboard:update", &payload);
    payload
}

#[tauri::command]
pub fn set_clipboard_max_items(
    max_items: usize,
    app: AppHandle,
    state: State<'_, ClipboardState>,
) -> ClipboardStatePayload {
    let clamped = max_items.clamp(5, 100);
    let mut guard = state.data.lock().unwrap();
    guard.max_items = clamped;
    trim_history_preserving_pins(&mut guard.items, clamped);
    persist_clipboard_data(&state.storage_path, &guard);

    let payload = build_payload(&guard);
    let _ = app.emit("clipboard:update", &payload);
    payload
}
