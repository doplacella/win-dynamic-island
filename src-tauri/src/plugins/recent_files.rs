use chrono::{DateTime, Local, Utc};
use serde::Serialize;
use std::collections::HashSet;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex};

static RECENT_FILES_DETAILED_CONSUMERS: AtomicU32 = AtomicU32::new(0);
use std::time::{Duration, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, State};
use windows::core::{w, HSTRING};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RecentLocalFileItem {
    pub id: String,
    pub name: String,
    pub file_path: String,
    pub folder_name: String,
    pub extension: String,
    pub file_type: String, // "doc" | "sheet" | "slide" | "pdf" | "image" | "video" | "audio" | "archive" | "code" | "file"
    pub modified_label: String,
    pub accessed_at_unix: i64,
}

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct RecentFilesStatePayload {
    pub folder_path: String,
    pub items: Vec<RecentLocalFileItem>,
}

pub struct RecentFilesState {
    pub payload: Arc<Mutex<RecentFilesStatePayload>>,
}

fn resolve_windows_recent_dir() -> PathBuf {
    if let Ok(appdata) = std::env::var("APPDATA") {
        let p = Path::new(&appdata)
            .join("Microsoft")
            .join("Windows")
            .join("Recent");
        if p.exists() && p.is_dir() {
            return p;
        }
    }
    if let Ok(userprofile) = std::env::var("USERPROFILE") {
        let p = Path::new(&userprofile)
            .join("AppData")
            .join("Roaming")
            .join("Microsoft")
            .join("Windows")
            .join("Recent");
        if p.exists() && p.is_dir() {
            return p;
        }
    }
    std::env::temp_dir()
}

fn read_u16_le(buf: &[u8], offset: usize) -> Option<u16> {
    let bytes = buf.get(offset..offset + 2)?;
    Some(u16::from_le_bytes([bytes[0], bytes[1]]))
}

fn read_u32_le(buf: &[u8], offset: usize) -> Option<u32> {
    let bytes = buf.get(offset..offset + 4)?;
    Some(u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]))
}

fn read_null_terminated_utf16(buf: &[u8], start: usize) -> Option<String> {
    if start >= buf.len() {
        return None;
    }
    let mut units = Vec::new();
    let mut pos = start;
    while pos + 1 < buf.len() {
        let u = u16::from_le_bytes([buf[pos], buf[pos + 1]]);
        if u == 0 {
            break;
        }
        units.push(u);
        pos += 2;
        if units.len() > 2048 {
            break;
        }
    }
    if units.is_empty() {
        None
    } else {
        Some(String::from_utf16_lossy(&units))
    }
}

fn read_null_terminated_ansi(buf: &[u8], start: usize) -> Option<String> {
    if start >= buf.len() {
        return None;
    }
    let slice = &buf[start..];
    let end = slice.iter().position(|&b| b == 0).unwrap_or(slice.len());
    if end == 0 {
        return None;
    }
    let raw = &slice[..end];
    if let Ok(s) = std::str::from_utf8(raw) {
        Some(s.to_string())
    } else {
        Some(raw.iter().map(|&b| b as char).collect())
    }
}

fn normalize_path_lexical(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for comp in path.components() {
        match comp {
            Component::ParentDir => {
                out.pop();
            }
            Component::CurDir => {}
            other => out.push(other.as_os_str()),
        }
    }
    out
}

/// Risolve il percorso di destinazione di un collegamento Windows `.lnk` (formato binario MS-SHLLINK)
fn resolve_lnk_target(lnk_path: &Path) -> Option<PathBuf> {
    let data = fs::read(lnk_path).ok()?;
    if data.len() < 0x4C {
        return None;
    }
    let header_size = read_u32_le(&data, 0)?;
    if header_size != 0x4C {
        return None;
    }

    let link_flags = read_u32_le(&data, 0x14)?;
    let has_id_list = (link_flags & 0x01) != 0;
    let has_link_info = (link_flags & 0x02) != 0;
    let has_name = (link_flags & 0x04) != 0;
    let has_relative_path = (link_flags & 0x08) != 0;
    let is_unicode = (link_flags & 0x80) != 0;

    let mut pos = 0x4Cusize;

    if has_id_list {
        let id_list_size = read_u16_le(&data, pos)? as usize;
        pos = pos.checked_add(2 + id_list_size)?;
    }

    if has_link_info && pos + 0x1C <= data.len() {
        let link_info_size = read_u32_le(&data, pos)? as usize;
        let link_info_header_size = read_u32_le(&data, pos + 4)? as usize;
        let link_info_flags = read_u32_le(&data, pos + 8)?;

        if link_info_size >= 0x1C && pos + link_info_size <= data.len() {
            let has_local_base = (link_info_flags & 0x01) != 0;
            if has_local_base {
                // Controlla prima gli offset Unicode (header >= 0x24)
                if link_info_header_size >= 0x24 {
                    if let Some(local_uni_off) = read_u32_le(&data, pos + 0x1C) {
                        let off = local_uni_off as usize;
                        if off > 0 && off < link_info_size {
                            if let Some(mut base_path) =
                                read_null_terminated_utf16(&data, pos + off)
                            {
                                if let Some(suffix_uni_off) = read_u32_le(&data, pos + 0x20) {
                                    let s_off = suffix_uni_off as usize;
                                    if s_off > 0 && s_off < link_info_size {
                                        if let Some(suffix) =
                                            read_null_terminated_utf16(&data, pos + s_off)
                                        {
                                            if !suffix.is_empty() {
                                                if !base_path.ends_with('\\') {
                                                    base_path.push('\\');
                                                }
                                                base_path.push_str(&suffix);
                                            }
                                        }
                                    }
                                }
                                let p = PathBuf::from(base_path);
                                if p.is_file() {
                                    return Some(p);
                                }
                            }
                        }
                    }
                }

                // Fallback ANSI LocalBasePathOffset (0x10) + CommonPathSuffixOffset (0x18)
                if let Some(local_off) = read_u32_le(&data, pos + 0x10) {
                    let off = local_off as usize;
                    if off > 0 && off < link_info_size {
                        if let Some(mut base_path) = read_null_terminated_ansi(&data, pos + off) {
                            if let Some(suffix_off) = read_u32_le(&data, pos + 0x18) {
                                let s_off = suffix_off as usize;
                                if s_off > 0 && s_off < link_info_size {
                                    if let Some(suffix) =
                                        read_null_terminated_ansi(&data, pos + s_off)
                                    {
                                        if !suffix.is_empty() {
                                            if !base_path.ends_with('\\') {
                                                base_path.push('\\');
                                            }
                                            base_path.push_str(&suffix);
                                        }
                                    }
                                }
                            }
                            let p = PathBuf::from(base_path);
                            if p.is_file() {
                                return Some(p);
                            }
                        }
                    }
                }
            }
            pos += link_info_size;
        }
    }

    // Fallback StringData: HasRelativePath (es. "..\..\Documents\file.pdf")
    let read_string_data = |buf: &[u8], cursor: &mut usize| -> Option<String> {
        let count = read_u16_le(buf, *cursor)? as usize;
        *cursor += 2;
        if is_unicode {
            let byte_len = count.checked_mul(2)?;
            let slice = buf.get(*cursor..*cursor + byte_len)?;
            *cursor += byte_len;
            let units: Vec<u16> = slice
                .as_chunks::<2>()
                .0
                .iter()
                .copied()
                .map(u16::from_le_bytes)
                .collect();
            Some(String::from_utf16_lossy(&units))
        } else {
            let slice = buf.get(*cursor..*cursor + count)?;
            *cursor += count;
            Some(String::from_utf8_lossy(slice).to_string())
        }
    };

    if has_name {
        let _ = read_string_data(&data, &mut pos)?;
    }

    if has_relative_path {
        if let Some(rel) = read_string_data(&data, &mut pos) {
            if !rel.is_empty() {
                let rel_path = Path::new(&rel);
                let resolved = if rel_path.is_absolute() {
                    rel_path.to_path_buf()
                } else if let Some(parent) = lnk_path.parent() {
                    normalize_path_lexical(&parent.join(rel_path))
                } else {
                    rel_path.to_path_buf()
                };
                if resolved.is_file() {
                    return Some(resolved);
                }
            }
        }
    }

    None
}

fn classify_extension(ext_lower: &str) -> (&'static str, String) {
    let badge = if ext_lower.is_empty() {
        "FILE".to_string()
    } else {
        ext_lower.to_uppercase()
    };

    let ftype = match ext_lower {
        "doc" | "docx" | "odt" | "rtf" | "txt" | "md" => "doc",
        "xls" | "xlsx" | "ods" | "csv" | "tsv" => "sheet",
        "ppt" | "pptx" | "odp" | "key" => "slide",
        "pdf" => "pdf",
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "bmp" | "svg" | "ico" | "heic" => "image",
        "mp4" | "mkv" | "avi" | "mov" | "webm" | "wmv" => "video",
        "mp3" | "wav" | "flac" | "aac" | "ogg" | "m4a" => "audio",
        "zip" | "rar" | "7z" | "tar" | "gz" => "archive",
        "rs" | "ts" | "tsx" | "js" | "jsx" | "py" | "json" | "html" | "css" | "toml" | "yaml"
        | "yml" | "sql" | "c" | "cpp" | "cs" | "java" | "go" => "code",
        _ => "file",
    };

    (ftype, badge)
}

fn format_relative_timestamp(unix_ts: i64) -> String {
    let now_ts = Utc::now().timestamp();
    let diff = (now_ts - unix_ts).max(0);
    if diff < 60 {
        "Adesso".to_string()
    } else if diff < 3600 {
        format!("{}m", diff / 60)
    } else if diff < 86_400 {
        format!("{}h", diff / 3600)
    } else if diff < 7 * 86_400 {
        format!("{}g", diff / 86_400)
    } else if let Some(dt) = DateTime::from_timestamp(unix_ts, 0) {
        dt.with_timezone(&Local).format("%d/%m").to_string()
    } else {
        "Recente".to_string()
    }
}

fn scan_recent_files(recent_dir: &Path, limit: usize) -> RecentFilesStatePayload {
    let mut lnk_entries: Vec<(PathBuf, i64)> = Vec::new();

    if let Ok(read_dir) = fs::read_dir(recent_dir) {
        for entry in read_dir.flatten() {
            let path = entry.path();
            let is_lnk = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.eq_ignore_ascii_case("lnk"))
                .unwrap_or(false);
            if !is_lnk || !path.is_file() {
                continue;
            }

            let unix_secs = entry
                .metadata()
                .ok()
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs() as i64)
                .unwrap_or(0);

            lnk_entries.push((path, unix_secs));
        }
    }

    // Ordina dal più recente al meno recente
    lnk_entries.sort_by_key(|item| std::cmp::Reverse(item.1));

    let mut seen_targets: HashSet<String> = HashSet::new();
    let mut items: Vec<RecentLocalFileItem> = Vec::new();

    for (lnk_path, accessed_unix) in lnk_entries {
        if items.len() >= limit {
            break;
        }

        let Some(target_path) = resolve_lnk_target(&lnk_path) else {
            continue;
        };

        let ext_lower = target_path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
            .unwrap_or_default();

        // Esclude collegamenti annidati o file temporanei di sistema
        if matches!(ext_lower.as_str(), "lnk" | "url" | "tmp" | "ini") {
            continue;
        }

        let target_str = target_path.to_string_lossy().to_string();
        let dedup_key = target_str.to_lowercase();
        if !seen_targets.insert(dedup_key) {
            continue;
        }

        let name = target_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("File")
            .to_string();

        let folder_name = target_path
            .parent()
            .and_then(|p| p.file_name())
            .and_then(|n| n.to_str())
            .unwrap_or("Dispositivo")
            .to_string();

        let (file_type, ext_badge) = classify_extension(&ext_lower);

        items.push(RecentLocalFileItem {
            id: target_str.clone(),
            name,
            file_path: target_str,
            folder_name,
            extension: ext_badge,
            file_type: file_type.to_string(),
            modified_label: format_relative_timestamp(accessed_unix),
            accessed_at_unix: accessed_unix,
        });
    }

    RecentFilesStatePayload {
        folder_path: recent_dir.to_string_lossy().to_string(),
        items,
    }
}

pub fn init_recent_files(app: AppHandle) -> RecentFilesState {
    let recent_dir = resolve_windows_recent_dir();
    let initial = scan_recent_files(&recent_dir, 24);
    let payload = Arc::new(Mutex::new(initial));
    let payload_clone = payload.clone();

    std::thread::spawn(move || {
        let mut last_dir_mtime: u128 = 0;
        let mut last_forced = std::time::Instant::now();
        loop {
            let detailed = RECENT_FILES_DETAILED_CONSUMERS.load(Ordering::SeqCst) > 0;
            std::thread::sleep(Duration::from_secs(if detailed { 4 } else { 20 }));
            if crate::is_widgets_paused() {
                continue;
            }
            let dir = resolve_windows_recent_dir();
            let dir_mtime = fs::metadata(&dir)
                .ok()
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_nanos())
                .unwrap_or(0);

            let force_interval = if detailed {
                Duration::from_secs(25)
            } else {
                Duration::from_secs(90)
            };
            if dir_mtime != 0
                && dir_mtime == last_dir_mtime
                && last_forced.elapsed() < force_interval
            {
                continue;
            }
            last_dir_mtime = dir_mtime;
            last_forced = std::time::Instant::now();

            let next = scan_recent_files(&dir, 24);
            let mut guard = payload_clone.lock().unwrap();
            if *guard != next {
                *guard = next.clone();
                let _ = app.emit("recent-files:update", &next);
            }
        }
    });

    RecentFilesState { payload }
}

#[tauri::command]
pub fn set_recent_files_detailed_active(active: bool) {
    if active {
        RECENT_FILES_DETAILED_CONSUMERS.fetch_add(1, Ordering::SeqCst);
    } else {
        let mut cur = RECENT_FILES_DETAILED_CONSUMERS.load(Ordering::SeqCst);
        while cur > 0 {
            match RECENT_FILES_DETAILED_CONSUMERS.compare_exchange_weak(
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
pub fn get_recent_files_state(state: State<'_, RecentFilesState>) -> RecentFilesStatePayload {
    state.payload.lock().unwrap().clone()
}

#[tauri::command]
pub fn refresh_recent_files(
    app: AppHandle,
    state: State<'_, RecentFilesState>,
) -> RecentFilesStatePayload {
    let dir = resolve_windows_recent_dir();
    let next = scan_recent_files(&dir, 24);
    {
        let mut guard = state.payload.lock().unwrap();
        *guard = next.clone();
    }
    let _ = app.emit("recent-files:update", &next);
    next
}

#[tauri::command]
pub fn open_recent_file(file_path: String) {
    let p = Path::new(&file_path);
    if !p.exists() {
        return;
    }
    let wide_path = HSTRING::from(file_path);
    unsafe {
        ShellExecuteW(None, w!("open"), &wide_path, None, None, SW_SHOWNORMAL);
    }
}

#[tauri::command]
pub fn open_recent_file_location(file_path: String) {
    let p = Path::new(&file_path);
    if let Some(parent) = p.parent() {
        if parent.exists() {
            let wide_dir = HSTRING::from(parent.to_string_lossy().as_ref());
            unsafe {
                ShellExecuteW(None, w!("open"), &wide_dir, None, None, SW_SHOWNORMAL);
            }
        }
    }
}

#[tauri::command]
pub fn open_windows_recent_folder() {
    let dir = resolve_windows_recent_dir();
    if dir.exists() {
        let wide_dir = HSTRING::from(dir.to_string_lossy().as_ref());
        unsafe {
            ShellExecuteW(None, w!("open"), &wide_dir, None, None, SW_SHOWNORMAL);
        }
    }
}
