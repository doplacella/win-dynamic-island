use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use chrono::{DateTime, Local};
use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{DynamicImage, GenericImageView, ImageReader};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::ffi::c_void;
use std::fs;
use std::io::Cursor;
use std::mem::size_of;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};
use windows::core::{w, HSTRING, PCWSTR};
use windows::Win32::Foundation::{CloseHandle, HANDLE, WAIT_OBJECT_0};
use windows::Win32::Graphics::Gdi::{BITMAPINFOHEADER, BI_RGB};
use windows::Win32::Storage::FileSystem::{
    CreateFileW, ReadDirectoryChangesW, FILE_FLAG_BACKUP_SEMANTICS, FILE_FLAG_OVERLAPPED,
    FILE_NOTIFY_CHANGE_DIR_NAME, FILE_NOTIFY_CHANGE_FILE_NAME, FILE_NOTIFY_CHANGE_LAST_WRITE,
    FILE_NOTIFY_CHANGE_SIZE, FILE_SHARE_DELETE, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING,
};
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData,
};
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
use windows::Win32::System::Threading::{CreateEventW, ResetEvent, WaitForSingleObject};
use windows::Win32::System::IO::{CancelIo, GetOverlappedResult, OVERLAPPED};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

static SCREENSHOT_DETAILED_CONSUMERS: AtomicU32 = AtomicU32::new(0);
const CF_DIB: u32 = 8;
const FILE_LIST_DIRECTORY_ACCESS: u32 = 0x0001;
const HRESULT_ERROR_IO_PENDING: i32 = 0x8007_03E5_u32 as i32;
const THUMB_MAX_W: u32 = 640;
const THUMB_MAX_H: u32 = 400;
const THUMB_JPEG_QUALITY: u8 = 90;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct StoredScreenshotConfig {
    custom_folder: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ScreenshotItem {
    pub id: String,
    pub file_name: String,
    pub file_path: String,
    pub time_label: String,
    pub width: u32,
    pub height: u32,
    pub thumbnail_data_url: String,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ScreenshotStatePayload {
    pub folder_path: String,
    pub items: Vec<ScreenshotItem>,
}

struct CachedThumb {
    modified_secs: u64,
    item: ScreenshotItem,
}

pub struct ScreenshotState {
    pub payload: Arc<Mutex<ScreenshotStatePayload>>,
    custom_folder: Arc<Mutex<Option<String>>>,
    config_path: PathBuf,
    cache: Arc<Mutex<HashMap<String, CachedThumb>>>,
}

fn resolve_screenshots_folder(custom_folder: Option<&str>) -> PathBuf {
    if let Some(custom) = custom_folder.map(str::trim).filter(|s| !s.is_empty()) {
        let p = PathBuf::from(custom);
        if p.exists() && p.is_dir() {
            return p;
        }
    }

    // 1. Controlla eventuale cartella OneDrive\Pictures\Screenshots
    if let Ok(onedrive) = std::env::var("OneDrive") {
        let od_shots = Path::new(&onedrive).join("Pictures").join("Screenshots");
        if od_shots.exists() && od_shots.is_dir() {
            return od_shots;
        }
    }

    // 2. Cartella standard Windows %USERPROFILE%\Pictures\Screenshots
    if let Ok(userprofile) = std::env::var("USERPROFILE") {
        let std_shots = Path::new(&userprofile).join("Pictures").join("Screenshots");
        if !std_shots.exists() {
            let _ = fs::create_dir_all(&std_shots);
        }
        return std_shots;
    }

    std::env::temp_dir()
}

fn is_supported_image(path: &Path) -> bool {
    match path.extension().and_then(|e| e.to_str()) {
        Some(ext) => matches!(
            ext.to_ascii_lowercase().as_str(),
            "png" | "jpg" | "jpeg" | "bmp" | "webp"
        ),
        None => false,
    }
}

fn build_thumbnail_item(path: &Path, modified_time: SystemTime) -> Option<ScreenshotItem> {
    let reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let dyn_img = reader.decode().ok()?;
    let (orig_w, orig_h) = dyn_img.dimensions();

    // Lanczos3 + JPEG qualità 90 a 640×400 per miniature nitide anche su schermi HiDPI
    let thumb = dyn_img.resize(THUMB_MAX_W, THUMB_MAX_H, FilterType::Lanczos3);
    let rgb_thumb = DynamicImage::ImageRgb8(thumb.to_rgb8());
    let mut buf = Cursor::new(Vec::new());
    {
        let mut encoder = JpegEncoder::new_with_quality(&mut buf, THUMB_JPEG_QUALITY);
        encoder.encode_image(&rgb_thumb).ok()?;
    }
    let encoded = BASE64.encode(buf.into_inner());
    let thumbnail_data_url = format!("data:image/jpeg;base64,{encoded}");

    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("Screenshot")
        .to_string();

    let file_path = path.to_string_lossy().to_string();

    let dt_local: DateTime<Local> = modified_time.into();
    let now_local = Local::now();
    let time_label = if dt_local.date_naive() == now_local.date_naive() {
        format!("Oggi {}", dt_local.format("%H:%M"))
    } else {
        dt_local.format("%d/%m %H:%M").to_string()
    };

    Some(ScreenshotItem {
        id: file_path.clone(),
        file_name,
        file_path,
        time_label,
        width: orig_w,
        height: orig_h,
        thumbnail_data_url,
    })
}

fn scan_screenshots_dir(
    folder: &Path,
    cache: &mut HashMap<String, CachedThumb>,
    max_items: usize,
) -> ScreenshotStatePayload {
    let mut entries_with_time: Vec<(PathBuf, SystemTime, u64)> = Vec::new();

    if let Ok(read_dir) = fs::read_dir(folder) {
        for entry in read_dir.flatten() {
            let path = entry.path();
            if !path.is_file() || !is_supported_image(&path) {
                continue;
            }
            if let Ok(meta) = entry.metadata() {
                let mtime = meta.modified().unwrap_or(UNIX_EPOCH);
                let secs = mtime
                    .duration_since(UNIX_EPOCH)
                    .map(|d| d.as_secs())
                    .unwrap_or(0);
                entries_with_time.push((path, mtime, secs));
            }
        }
    }

    // Ordina dal più recente al meno recente
    entries_with_time.sort_by_key(|a| std::cmp::Reverse(a.1));
    entries_with_time.truncate(max_items);

    let mut items = Vec::with_capacity(entries_with_time.len());
    let mut active_keys: HashSet<String> = HashSet::with_capacity(entries_with_time.len());

    for (path, mtime, secs) in entries_with_time {
        let key = path.to_string_lossy().to_string();
        active_keys.insert(key.clone());
        if let Some(cached) = cache.get(&key) {
            if cached.modified_secs == secs {
                items.push(cached.item.clone());
                continue;
            }
        }

        if let Some(built) = build_thumbnail_item(&path, mtime) {
            cache.insert(
                key,
                CachedThumb {
                    modified_secs: secs,
                    item: built.clone(),
                },
            );
            items.push(built);
        }
    }

    // Libera dalla RAM le miniature di file eliminati o usciti dagli ultimi max_items
    cache.retain(|k, _| active_keys.contains(k));

    ScreenshotStatePayload {
        folder_path: folder.to_string_lossy().to_string(),
        items,
    }
}

pub fn init_screenshot(app: &AppHandle) -> ScreenshotState {
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&data_dir);
    let config_path = data_dir.join("screenshot_config.json");

    let saved_cfg: StoredScreenshotConfig = fs::read_to_string(&config_path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();

    let custom_folder = Arc::new(Mutex::new(saved_cfg.custom_folder.clone()));
    let cache = Arc::new(Mutex::new(HashMap::new()));

    let initial_folder = resolve_screenshots_folder(saved_cfg.custom_folder.as_deref());
    let initial_payload = {
        let mut cache_guard = cache.lock().unwrap();
        scan_screenshots_dir(&initial_folder, &mut cache_guard, 12)
    };

    let payload = Arc::new(Mutex::new(initial_payload));

    let app_handle = app.clone();
    let payload_clone = payload.clone();
    let custom_clone = custom_folder.clone();
    let cache_clone = cache.clone();

    // Watcher nativo Win32 ReadDirectoryChangesW con I/O overlapped (0% CPU a riposo, reazione istantanea)
    std::thread::spawn(move || {
        let notify_filter = FILE_NOTIFY_CHANGE_FILE_NAME
            | FILE_NOTIFY_CHANGE_DIR_NAME
            | FILE_NOTIFY_CHANGE_LAST_WRITE
            | FILE_NOTIFY_CHANGE_SIZE;

        let Ok(event) = (unsafe { CreateEventW(None, true, false, PCWSTR::null()) }) else {
            eprintln!("[Screenshot] Impossibile creare evento Win32 per ReadDirectoryChangesW.");
            return;
        };

        let mut buffer = vec![0u8; 8192];
        let mut overlapped = OVERLAPPED::default();
        let mut watched_dir: Option<(String, HANDLE)> = None;
        let mut pending = false;
        let mut was_paused = false;

        let rescan_and_emit = |folder: &Path| {
            let next_state = {
                let mut cache_guard = cache_clone.lock().unwrap();
                scan_screenshots_dir(folder, &mut cache_guard, 12)
            };
            let mut guard = payload_clone.lock().unwrap();
            if *guard != next_state {
                *guard = next_state.clone();
                let _ = app_handle.emit("screenshot:update", &next_state);
            }
        };

        let arm_watch = |hdir: HANDLE, buf: &mut [u8], ov: &mut OVERLAPPED| -> bool {
            unsafe {
                let _ = ResetEvent(event);
                *ov = OVERLAPPED::default();
                ov.hEvent = event;
                match ReadDirectoryChangesW(
                    hdir,
                    buf.as_mut_ptr().cast::<c_void>(),
                    buf.len() as u32,
                    false,
                    notify_filter,
                    None,
                    Some(ov),
                    None,
                ) {
                    Ok(()) => true,
                    Err(err) => err.code().0 == HRESULT_ERROR_IO_PENDING,
                }
            }
        };

        let release_watch =
            |watched: &mut Option<(String, HANDLE)>, is_pending: &mut bool, ov: &mut OVERLAPPED| {
                if let Some((_, hdir)) = watched.take() {
                    unsafe {
                        if *is_pending {
                            let _ = CancelIo(hdir);
                            let mut dummy = 0u32;
                            let _ = GetOverlappedResult(hdir, &*ov, &mut dummy, true);
                            *is_pending = false;
                        }
                        let _ = ResetEvent(event);
                        let _ = CloseHandle(hdir);
                    }
                }
            };

        loop {
            if crate::is_widgets_paused() {
                was_paused = true;
                std::thread::sleep(Duration::from_millis(800));
                continue;
            }

            let custom = custom_clone.lock().unwrap().clone();
            let folder = resolve_screenshots_folder(custom.as_deref());
            let folder_str = folder.to_string_lossy().to_string();

            if was_paused {
                was_paused = false;
                rescan_and_emit(&folder);
            }

            let needs_reopen = watched_dir
                .as_ref()
                .map(|(p, _)| p != &folder_str)
                .unwrap_or(true);

            if needs_reopen {
                release_watch(&mut watched_dir, &mut pending, &mut overlapped);
                let wide = HSTRING::from(folder_str.as_str());
                let open_res = unsafe {
                    CreateFileW(
                        &wide,
                        FILE_LIST_DIRECTORY_ACCESS,
                        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
                        None,
                        OPEN_EXISTING,
                        FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OVERLAPPED,
                        HANDLE(std::ptr::null_mut()),
                    )
                };
                match open_res {
                    Ok(hdir) if !hdir.is_invalid() => {
                        if arm_watch(hdir, &mut buffer, &mut overlapped) {
                            watched_dir = Some((folder_str, hdir));
                            pending = true;
                            rescan_and_emit(&folder);
                        } else {
                            unsafe {
                                let _ = CloseHandle(hdir);
                            }
                            std::thread::sleep(Duration::from_secs(4));
                            continue;
                        }
                    }
                    _ => {
                        std::thread::sleep(Duration::from_secs(4));
                        continue;
                    }
                }
            }

            let active_hdir = watched_dir.as_ref().map(|(_, h)| *h);
            if let Some(hdir) = active_hdir {
                let wait = unsafe { WaitForSingleObject(event, 2000) };
                if wait == WAIT_OBJECT_0 {
                    let mut bytes_transferred = 0u32;
                    unsafe {
                        let _ =
                            GetOverlappedResult(hdir, &overlapped, &mut bytes_transferred, false);
                        let _ = ResetEvent(event);
                    }
                    pending = false;

                    // Breve debounce per lasciare completare la scrittura del PNG da Strumento di cattura
                    let detailed = SCREENSHOT_DETAILED_CONSUMERS.load(Ordering::SeqCst) > 0;
                    std::thread::sleep(Duration::from_millis(if detailed { 180 } else { 260 }));
                    rescan_and_emit(&folder);

                    if arm_watch(hdir, &mut buffer, &mut overlapped) {
                        pending = true;
                    } else {
                        release_watch(&mut watched_dir, &mut pending, &mut overlapped);
                    }
                }
            }
        }
    });

    ScreenshotState {
        payload,
        custom_folder,
        config_path,
        cache,
    }
}

#[tauri::command]
pub fn get_screenshot_state(state: State<'_, ScreenshotState>) -> ScreenshotStatePayload {
    state.payload.lock().unwrap().clone()
}

#[tauri::command]
pub fn refresh_screenshots(
    app: AppHandle,
    state: State<'_, ScreenshotState>,
) -> ScreenshotStatePayload {
    let custom = state.custom_folder.lock().unwrap().clone();
    let folder = resolve_screenshots_folder(custom.as_deref());
    let next_state = {
        let mut cache_guard = state.cache.lock().unwrap();
        scan_screenshots_dir(&folder, &mut cache_guard, 12)
    };
    *state.payload.lock().unwrap() = next_state.clone();
    let _ = app.emit("screenshot:update", &next_state);
    next_state
}

#[tauri::command]
pub fn set_screenshot_folder(
    folder: Option<String>,
    app: AppHandle,
    state: State<'_, ScreenshotState>,
) -> Result<ScreenshotStatePayload, String> {
    let cleaned = folder
        .map(|s| s.trim().trim_matches('"').to_string())
        .filter(|s| !s.is_empty());

    if let Some(ref custom_path) = cleaned {
        let p = Path::new(custom_path);
        if !p.exists() || !p.is_dir() {
            return Err("La cartella specificata non esiste.".to_string());
        }
    }

    {
        let mut guard = state.custom_folder.lock().unwrap();
        *guard = cleaned.clone();
    }

    let cfg = StoredScreenshotConfig {
        custom_folder: cleaned.clone(),
    };
    if let Ok(json) = serde_json::to_string_pretty(&cfg) {
        let _ = fs::write(&state.config_path, json);
    }

    state.cache.lock().unwrap().clear();
    Ok(refresh_screenshots(app, state))
}

#[tauri::command]
pub fn trigger_screenshot_capture() {
    unsafe {
        ShellExecuteW(
            None,
            w!("open"),
            w!("ms-screenclip:"),
            None,
            None,
            SW_SHOWNORMAL,
        );
    }
}

#[tauri::command]
pub fn open_screenshot_file(file_path: String) {
    let p = Path::new(&file_path);
    if p.exists() {
        let wide = HSTRING::from(file_path);
        unsafe {
            ShellExecuteW(None, w!("open"), &wide, None, None, SW_SHOWNORMAL);
        }
    }
}

#[tauri::command]
pub fn set_screenshot_detailed_active(active: bool) {
    if active {
        SCREENSHOT_DETAILED_CONSUMERS.fetch_add(1, Ordering::SeqCst);
    } else {
        let mut cur = SCREENSHOT_DETAILED_CONSUMERS.load(Ordering::SeqCst);
        while cur > 0 {
            match SCREENSHOT_DETAILED_CONSUMERS.compare_exchange_weak(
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
pub fn delete_screenshot_file(
    file_path: String,
    app: AppHandle,
    state: State<'_, ScreenshotState>,
) -> Result<ScreenshotStatePayload, String> {
    let custom = state.custom_folder.lock().unwrap().clone();
    let folder = resolve_screenshots_folder(custom.as_deref());
    let canon_folder = fs::canonicalize(&folder)
        .map_err(|_| "Cartella Screenshot non accessibile.".to_string())?;
    let canon_target =
        fs::canonicalize(&file_path).map_err(|_| "File screenshot non trovato.".to_string())?;

    if !canon_target.is_file() || !canon_target.starts_with(&canon_folder) {
        return Err(
            "Operazione consentita solo sui file nella cartella Screenshot attiva.".to_string(),
        );
    }

    fs::remove_file(&canon_target)
        .map_err(|e| format!("Impossibile eliminare lo screenshot: {e}"))?;

    let next_state = {
        let mut cache_guard = state.cache.lock().unwrap();
        cache_guard.remove(&file_path);
        scan_screenshots_dir(&folder, &mut cache_guard, 12)
    };
    *state.payload.lock().unwrap() = next_state.clone();
    let _ = app.emit("screenshot:update", &next_state);
    Ok(next_state)
}

#[tauri::command]
pub fn open_screenshots_folder(state: State<'_, ScreenshotState>) {
    let folder = state.payload.lock().unwrap().folder_path.clone();
    let wide = HSTRING::from(folder);
    unsafe {
        ShellExecuteW(None, w!("open"), &wide, None, None, SW_SHOWNORMAL);
    }
}

#[tauri::command]
pub fn copy_screenshot_to_clipboard(file_path: String) -> Result<(), String> {
    let reader = ImageReader::open(&file_path)
        .map_err(|e| format!("Impossibile aprire immagine: {e}"))?
        .with_guessed_format()
        .map_err(|e| format!("Formato immagine non riconosciuto: {e}"))?;

    let rgba = reader
        .decode()
        .map_err(|e| format!("Errore decodifica immagine: {e}"))?
        .to_rgba8();

    let (width, height) = rgba.dimensions();
    if width == 0 || height == 0 {
        return Err("Immagine vuota".to_string());
    }

    let header_size = size_of::<BITMAPINFOHEADER>();
    let pixel_bytes_len = (width as usize) * (height as usize) * 4;
    let total_size = header_size + pixel_bytes_len;

    let bmi = BITMAPINFOHEADER {
        biSize: header_size as u32,
        biWidth: width as i32,
        biHeight: height as i32, // Positivo = DIB bottom-up standard per CF_DIB
        biPlanes: 1,
        biBitCount: 32,
        biCompression: BI_RGB.0,
        biSizeImage: pixel_bytes_len as u32,
        biXPelsPerMeter: 0,
        biYPelsPerMeter: 0,
        biClrUsed: 0,
        biClrImportant: 0,
    };

    unsafe {
        let hglobal = GlobalAlloc(GMEM_MOVEABLE, total_size)
            .map_err(|e| format!("Errore allocazione memoria clipboard: {e:?}"))?;

        let ptr = GlobalLock(hglobal) as *mut u8;
        if ptr.is_null() {
            return Err("Impossibile bloccare memoria globale".to_string());
        }

        // Copia BITMAPINFOHEADER
        std::ptr::copy_nonoverlapping(
            &bmi as *const BITMAPINFOHEADER as *const u8,
            ptr,
            header_size,
        );

        // Copia pixel in ordine bottom-up BGRA
        let dst_pixels = ptr.add(header_size);
        let raw_rgba = rgba.as_raw();
        let row_stride = (width as usize) * 4;

        for y in 0..(height as usize) {
            let src_y = (height as usize) - 1 - y;
            let src_row = &raw_rgba[(src_y * row_stride)..((src_y + 1) * row_stride)];
            let dst_row =
                std::slice::from_raw_parts_mut(dst_pixels.add(y * row_stride), row_stride);

            for x in 0..(width as usize) {
                let i = x * 4;
                dst_row[i] = src_row[i + 2]; // B
                dst_row[i + 1] = src_row[i + 1]; // G
                dst_row[i + 2] = src_row[i]; // R
                dst_row[i + 3] = src_row[i + 3]; // A
            }
        }

        let _ = GlobalUnlock(hglobal);

        OpenClipboard(None).map_err(|e| format!("Clipboard occupata: {e:?}"))?;
        let _ = EmptyClipboard();
        let set_res = SetClipboardData(CF_DIB, HANDLE(hglobal.0));
        let _ = CloseClipboard();

        set_res.map_err(|e| format!("Errore copia immagine negli appunti: {e:?}"))?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recognizes_supported_screenshot_extensions_case_insensitively() {
        for name in ["shot.png", "SHOT.JPG", "capture.jpeg", "a.BMP", "b.webp"] {
            assert!(is_supported_image(Path::new(name)), "expected {name}");
        }
        for bad in ["shot.gif", "doc.pdf", "notes.txt", "noext"] {
            assert!(!is_supported_image(Path::new(bad)), "unexpected {bad}");
        }
    }

    #[test]
    fn resolve_screenshots_folder_prefers_existing_custom_directory() {
        let temp_dir = std::env::temp_dir();
        let custom_str = temp_dir.to_string_lossy().to_string();
        assert_eq!(resolve_screenshots_folder(Some(&custom_str)), temp_dir);

        let missing = temp_dir.join("wdi_missing_shots_dir_999");
        let missing_str = missing.to_string_lossy().to_string();
        assert_ne!(resolve_screenshots_folder(Some(&missing_str)), missing);
    }
}
