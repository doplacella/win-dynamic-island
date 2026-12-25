use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use chrono::{DateTime, Local, Utc};
use image::imageops::FilterType;
use image::{DynamicImage, ImageFormat, ImageReader, RgbImage, RgbaImage};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::ffi::c_void;
use std::fs;
use std::io::Cursor;
use std::mem::size_of;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicIsize, AtomicU32, Ordering};
use std::sync::{mpsc, Arc, Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};
use windows::core::w;
use windows::Win32::Foundation::{
    HANDLE, HGLOBAL, HINSTANCE, HMODULE, HWND, LPARAM, LRESULT, WPARAM,
};
use windows::Win32::Graphics::Gdi::{BITMAPINFOHEADER, BI_RGB};
use windows::Win32::System::DataExchange::{
    AddClipboardFormatListener, CloseClipboard, EmptyClipboard, GetClipboardData,
    GetClipboardSequenceNumber, IsClipboardFormatAvailable, OpenClipboard,
    RemoveClipboardFormatListener, SetClipboardData,
};
use windows::Win32::System::Memory::{
    GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE,
};
use windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP,
    VIRTUAL_KEY, VK_CONTROL, VK_V,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetForegroundWindow,
    GetMessageW, GetWindowThreadProcessId, IsWindow, KillTimer, RegisterClassW,
    SetForegroundWindow, SetTimer, TranslateMessage, HMENU, MSG, WINDOW_EX_STYLE, WINDOW_STYLE,
    WM_TIMER, WNDCLASSW,
};

const CF_DIB: u32 = 8;
const CF_UNICODETEXT: u32 = 13;
const WM_CLIPBOARDUPDATE_MSG: u32 = 0x031D;
const TIMER_REFRESH_LABELS: usize = 1;
const EVENT_SYSTEM_FOREGROUND_VAL: u32 = 0x0003;
const WINEVENT_OUTOFCONTEXT_VAL: u32 = 0x0000;
const WINEVENT_SKIPOWNPROCESS_VAL: u32 = 0x0002;
const OBJID_WINDOW_VAL: i32 = 0;
const MAX_TEXT_CHARS: usize = 32_000;
const MAX_DIB_BYTES: usize = 32 * 1024 * 1024;
const MAX_IMAGE_DIM: u32 = 8192;

static LAST_EXTERNAL_HWND: AtomicIsize = AtomicIsize::new(0);
static OWN_PID: AtomicU32 = AtomicU32::new(0);
static CLIP_SIGNAL_TX: OnceLock<Mutex<Option<mpsc::Sender<ClipboardSignal>>>> = OnceLock::new();

enum ClipboardSignal {
    Updated,
    RefreshLabels,
}

enum ClipboardReadOutcome {
    Busy,
    EmptyOrUnsupported,
    Text(String),
    ImageDib(Vec<u8>),
}

fn default_item_type() -> String {
    "text".to_string()
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardItem {
    pub id: String,
    #[serde(default = "default_item_type")]
    pub item_type: String,
    #[serde(default)]
    pub text: String,
    pub preview: String,
    pub char_count: usize,
    pub is_multiline: bool,
    pub is_url: bool,
    #[serde(default)]
    pub image_data_url: Option<String>,
    #[serde(default)]
    pub image_file_path: Option<String>,
    #[serde(default)]
    pub image_width: Option<u32>,
    #[serde(default)]
    pub image_height: Option<u32>,
    #[serde(default)]
    pub image_hash: Option<String>,
    pub pinned: bool,
    pub copied_at_unix: i64,
    pub time_label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredClipboardData {
    tracking_enabled: bool,
    #[serde(default = "default_true")]
    save_images: bool,
    max_items: usize,
    items: Vec<ClipboardItem>,
}

impl Default for StoredClipboardData {
    fn default() -> Self {
        Self {
            tracking_enabled: true,
            save_images: true,
            max_items: 20,
            items: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardStatePayload {
    pub tracking_enabled: bool,
    pub save_images: bool,
    pub max_items: usize,
    pub items: Vec<ClipboardItem>,
}

pub struct ClipboardState {
    data: Arc<Mutex<StoredClipboardData>>,
    storage_path: PathBuf,
    images_dir: PathBuf,
    last_written_text: Arc<Mutex<Option<String>>>,
    last_written_image_hash: Arc<Mutex<Option<String>>>,
}

fn sha256_hex(bytes: &[u8]) -> String {
    let digest = Sha256::digest(bytes);
    digest.iter().map(|b| format!("{b:02x}")).collect()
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

fn persist_clipboard_data(path: &Path, data: &StoredClipboardData) {
    if let Ok(json) = serde_json::to_string_pretty(data) {
        let _ = fs::write(path, json);
    }
}

fn remove_image_file_if_inside(images_dir: &Path, file_path: Option<&str>) {
    let Some(raw) = file_path else {
        return;
    };
    let target = Path::new(raw);
    if target.starts_with(images_dir) {
        let _ = fs::remove_file(target);
    }
}

fn build_payload(data: &StoredClipboardData) -> ClipboardStatePayload {
    ClipboardStatePayload {
        tracking_enabled: data.tracking_enabled,
        save_images: data.save_images,
        max_items: data.max_items,
        items: data.items.clone(),
    }
}

fn decode_dib_to_rgba(dib: &[u8]) -> Option<RgbaImage> {
    if dib.len() < 40 || dib.len() > MAX_DIB_BYTES {
        return None;
    }

    let bi_size = u32::from_le_bytes([dib[0], dib[1], dib[2], dib[3]]);
    if bi_size < 40 || (bi_size as usize) > dib.len() {
        return None;
    }

    let width_i32 = i32::from_le_bytes([dib[4], dib[5], dib[6], dib[7]]);
    let height_i32 = i32::from_le_bytes([dib[8], dib[9], dib[10], dib[11]]);
    let bit_count = u16::from_le_bytes([dib[14], dib[15]]);
    let compression = u32::from_le_bytes([dib[16], dib[17], dib[18], dib[19]]);
    let clr_used = u32::from_le_bytes([dib[32], dib[33], dib[34], dib[35]]);

    let width = width_i32.unsigned_abs();
    let height = height_i32.unsigned_abs();
    if width == 0 || height == 0 || width > MAX_IMAGE_DIM || height > MAX_IMAGE_DIM {
        return None;
    }

    let palette_entries = if clr_used > 0 {
        clr_used
    } else if bit_count <= 8 {
        1u32.checked_shl(bit_count as u32).unwrap_or(0)
    } else {
        0
    };
    let extra_masks = if compression == 3 && bi_size == 40 {
        12u32
    } else {
        0u32
    };
    let pixel_offset = 14u32
        .saturating_add(bi_size)
        .saturating_add(palette_entries.saturating_mul(4))
        .saturating_add(extra_masks);
    let total_bmp_len = 14u32.saturating_add(dib.len() as u32);

    let mut bmp_bytes = Vec::with_capacity(14 + dib.len());
    bmp_bytes.extend_from_slice(b"BM");
    bmp_bytes.extend_from_slice(&total_bmp_len.to_le_bytes());
    bmp_bytes.extend_from_slice(&0u32.to_le_bytes());
    bmp_bytes.extend_from_slice(&pixel_offset.to_le_bytes());
    bmp_bytes.extend_from_slice(dib);

    let mut rgba_opt = image::load_from_memory_with_format(&bmp_bytes, ImageFormat::Bmp)
        .ok()
        .map(|img| img.to_rgba8());

    // Fallback manuale per DIB 32-bit BGRA non standard
    if rgba_opt.is_none() && bit_count == 32 && (compression == 0 || compression == 3) {
        let data_start = (bi_size as usize).saturating_add(extra_masks as usize);
        let row_bytes = (width as usize).checked_mul(4)?;
        let needed = row_bytes.checked_mul(height as usize)?;
        if data_start.checked_add(needed)? <= dib.len() {
            let top_down = height_i32 < 0;
            let src = &dib[data_start..data_start + needed];
            let mut out = vec![0u8; needed];
            for y in 0..(height as usize) {
                let src_y = if top_down {
                    y
                } else {
                    (height as usize) - 1 - y
                };
                let s_row = &src[src_y * row_bytes..(src_y + 1) * row_bytes];
                let d_row = &mut out[y * row_bytes..(y + 1) * row_bytes];
                for x in 0..(width as usize) {
                    let i = x * 4;
                    d_row[i] = s_row[i + 2]; // R
                    d_row[i + 1] = s_row[i + 1]; // G
                    d_row[i + 2] = s_row[i]; // B
                    d_row[i + 3] = s_row[i + 3]; // A
                }
            }
            rgba_opt = RgbaImage::from_raw(width, height, out);
        }
    }

    let mut rgba = rgba_opt?;
    // Alcune app Windows (es. Paint / screenshot legacy) lasciano il canale alpha a 0
    if rgba.pixels().all(|p| p[3] == 0) {
        for px in rgba.pixels_mut() {
            px[3] = 255;
        }
    }

    Some(rgba)
}

fn build_jpeg_thumbnail_data_url(rgba: &RgbaImage) -> Option<String> {
    let thumb = DynamicImage::ImageRgba8(rgba.clone())
        .resize(240, 120, FilterType::Triangle)
        .to_rgba8();
    let (tw, th) = thumb.dimensions();
    let mut rgb = RgbImage::new(tw, th);
    for (x, y, px) in thumb.enumerate_pixels() {
        let a = px[3] as f32 / 255.0;
        let inv = 1.0 - a;
        let r = (px[0] as f32 * a + 244.0 * inv).round().clamp(0.0, 255.0) as u8;
        let g = (px[1] as f32 * a + 244.0 * inv).round().clamp(0.0, 255.0) as u8;
        let b = (px[2] as f32 * a + 245.0 * inv).round().clamp(0.0, 255.0) as u8;
        rgb.put_pixel(x, y, image::Rgb([r, g, b]));
    }

    let mut buf = Cursor::new(Vec::new());
    DynamicImage::ImageRgb8(rgb)
        .write_to(&mut buf, ImageFormat::Jpeg)
        .ok()?;
    let encoded = BASE64.encode(buf.into_inner());
    Some(format!("data:image/jpeg;base64,{encoded}"))
}

unsafe fn capture_current_clipboard(save_images: bool) -> ClipboardReadOutcome {
    let has_text = IsClipboardFormatAvailable(CF_UNICODETEXT).is_ok();
    let has_dib = save_images && IsClipboardFormatAvailable(CF_DIB).is_ok();
    if !has_text && !has_dib {
        return ClipboardReadOutcome::EmptyOrUnsupported;
    }

    if OpenClipboard(None).is_err() {
        return ClipboardReadOutcome::Busy;
    }

    let mut outcome = ClipboardReadOutcome::EmptyOrUnsupported;

    // Priorità al testo (es. Excel/Word mettono sia testo sia DIB sugli appunti)
    if has_text {
        if let Ok(handle) = GetClipboardData(CF_UNICODETEXT) {
            let hglobal = HGLOBAL(handle.0);
            let ptr = GlobalLock(hglobal) as *const u16;
            if !ptr.is_null() {
                let max_u16 = GlobalSize(hglobal) / size_of::<u16>();
                let mut len = 0usize;
                while len < max_u16 && *ptr.add(len) != 0 {
                    len += 1;
                }
                let slice = std::slice::from_raw_parts(ptr, len);
                let text = String::from_utf16_lossy(slice);
                let _ = GlobalUnlock(hglobal);
                if !text.trim().is_empty() {
                    outcome = ClipboardReadOutcome::Text(text);
                }
            }
        }
    }

    if matches!(outcome, ClipboardReadOutcome::EmptyOrUnsupported) && has_dib {
        if let Ok(handle) = GetClipboardData(CF_DIB) {
            let hglobal = HGLOBAL(handle.0);
            let size = GlobalSize(hglobal);
            if (40..=MAX_DIB_BYTES).contains(&size) {
                let ptr = GlobalLock(hglobal) as *const u8;
                if !ptr.is_null() {
                    let slice = std::slice::from_raw_parts(ptr, size);
                    let dib_bytes = slice.to_vec();
                    let _ = GlobalUnlock(hglobal);
                    outcome = ClipboardReadOutcome::ImageDib(dib_bytes);
                }
            }
        }
    }

    let _ = CloseClipboard();
    outcome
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
    let set_res = SetClipboardData(CF_UNICODETEXT, HANDLE(hglobal.0));
    let _ = CloseClipboard();

    set_res.map_err(|e| format!("Errore scrittura testo negli appunti: {e:?}"))?;
    Ok(())
}

pub(crate) fn copy_text_to_clipboard(text: &str) -> Result<(), String> {
    unsafe { write_clipboard_unicode_text(text) }
}

fn encode_rgba_to_dib_bytes(rgba: &RgbaImage) -> Result<Vec<u8>, String> {
    let (width, height) = rgba.dimensions();
    if width == 0 || height == 0 {
        return Err("Immagine vuota".to_string());
    }

    let header_size = size_of::<BITMAPINFOHEADER>();
    let pixel_bytes_len = (width as usize)
        .checked_mul(height as usize)
        .and_then(|v| v.checked_mul(4))
        .ok_or_else(|| "Dimensioni immagine non valide".to_string())?;
    let total_size = header_size + pixel_bytes_len;

    let bmi = BITMAPINFOHEADER {
        biSize: header_size as u32,
        biWidth: width as i32,
        biHeight: height as i32, // Bottom-up standard per CF_DIB
        biPlanes: 1,
        biBitCount: 32,
        biCompression: BI_RGB.0,
        biSizeImage: pixel_bytes_len as u32,
        biXPelsPerMeter: 0,
        biYPelsPerMeter: 0,
        biClrUsed: 0,
        biClrImportant: 0,
    };

    let mut out = vec![0u8; total_size];
    unsafe {
        std::ptr::copy_nonoverlapping(
            &bmi as *const BITMAPINFOHEADER as *const u8,
            out.as_mut_ptr(),
            header_size,
        );
    }

    let raw_rgba = rgba.as_raw();
    let row_stride = (width as usize) * 4;
    let dst_pixels = &mut out[header_size..];

    for y in 0..(height as usize) {
        let src_y = (height as usize) - 1 - y;
        let src_row = &raw_rgba[(src_y * row_stride)..((src_y + 1) * row_stride)];
        let dst_row = &mut dst_pixels[(y * row_stride)..((y + 1) * row_stride)];
        for x in 0..(width as usize) {
            let i = x * 4;
            dst_row[i] = src_row[i + 2]; // B
            dst_row[i + 1] = src_row[i + 1]; // G
            dst_row[i + 2] = src_row[i]; // R
            dst_row[i + 3] = src_row[i + 3]; // A
        }
    }

    Ok(out)
}

unsafe fn write_dib_bytes_to_clipboard(dib: &[u8]) -> Result<(), String> {
    let hglobal = GlobalAlloc(GMEM_MOVEABLE, dib.len())
        .map_err(|e| format!("Errore allocazione memoria clipboard: {e:?}"))?;

    let ptr = GlobalLock(hglobal) as *mut u8;
    if ptr.is_null() {
        return Err("Impossibile bloccare memoria globale".to_string());
    }

    std::ptr::copy_nonoverlapping(dib.as_ptr(), ptr, dib.len());
    let _ = GlobalUnlock(hglobal);

    OpenClipboard(None).map_err(|e| format!("Clipboard occupata: {e:?}"))?;
    let _ = EmptyClipboard();
    let set_res = SetClipboardData(CF_DIB, HANDLE(hglobal.0));
    let _ = CloseClipboard();

    set_res.map_err(|e| format!("Errore copia immagine negli appunti: {e:?}"))?;
    Ok(())
}

unsafe fn update_last_external_hwnd(hwnd: HWND) {
    if hwnd.0.is_null() {
        return;
    }
    let mut fg_pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, Some(&mut fg_pid));
    let own = OWN_PID.load(Ordering::Relaxed);
    if fg_pid != 0 && fg_pid != own {
        LAST_EXTERNAL_HWND.store(hwnd.0 as isize, Ordering::SeqCst);
    }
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

fn trim_history_preserving_pins(
    items: &mut Vec<ClipboardItem>,
    max_items: usize,
    images_dir: &Path,
) {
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
        } else {
            remove_image_file_if_inside(images_dir, item.image_file_path.as_deref());
        }
    }

    *items = kept;
}

fn record_copied_text(data: &mut StoredClipboardData, raw_text: String, images_dir: &Path) -> bool {
    if !data.tracking_enabled || raw_text.trim().is_empty() {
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
    if let Some(pos) = data
        .items
        .iter()
        .position(|item| item.item_type != "image" && item.text == text)
    {
        was_pinned = data.items[pos].pinned;
        data.items.remove(pos);
    }

    let new_item = ClipboardItem {
        id: format!("clip-{}-{}", now_ts, rand::random::<u32>()),
        item_type: "text".to_string(),
        text,
        preview,
        char_count,
        is_multiline,
        is_url,
        image_data_url: None,
        image_file_path: None,
        image_width: None,
        image_height: None,
        image_hash: None,
        pinned: was_pinned,
        copied_at_unix: now_ts,
        time_label: "Adesso".to_string(),
    };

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

    trim_history_preserving_pins(&mut data.items, data.max_items, images_dir);
    refresh_relative_labels(&mut data.items);
    true
}

fn record_copied_image(
    data: &mut StoredClipboardData,
    dib_bytes: &[u8],
    img_hash: String,
    images_dir: &Path,
) -> bool {
    if !data.tracking_enabled || !data.save_images {
        return false;
    }

    let now_ts = Utc::now().timestamp();

    // Se l'immagine è già in cronologia, spostala in cima riutilizzando PNG e miniatura
    if let Some(pos) = data
        .items
        .iter()
        .position(|item| item.item_type == "image" && item.image_hash.as_deref() == Some(&img_hash))
    {
        let mut existing = data.items.remove(pos);
        existing.copied_at_unix = now_ts;
        existing.time_label = "Adesso".to_string();
        if existing.pinned {
            data.items.insert(0, existing);
        } else {
            let insert_idx = data
                .items
                .iter()
                .position(|item| !item.pinned)
                .unwrap_or(data.items.len());
            data.items.insert(insert_idx, existing);
        }
        refresh_relative_labels(&mut data.items);
        return true;
    }

    let Some(rgba) = decode_dib_to_rgba(dib_bytes) else {
        return false;
    };
    let (width, height) = rgba.dimensions();
    let Some(thumbnail_url) = build_jpeg_thumbnail_data_url(&rgba) else {
        return false;
    };

    let item_id = format!("clip-img-{}-{}", now_ts, rand::random::<u32>());
    let _ = fs::create_dir_all(images_dir);
    let img_path = images_dir.join(format!("{item_id}.png"));
    if rgba.save_with_format(&img_path, ImageFormat::Png).is_err() {
        return false;
    }

    let new_item = ClipboardItem {
        id: item_id,
        item_type: "image".to_string(),
        text: String::new(),
        preview: format!("Immagine {width}×{height}"),
        char_count: 0,
        is_multiline: false,
        is_url: false,
        image_data_url: Some(thumbnail_url),
        image_file_path: Some(img_path.to_string_lossy().to_string()),
        image_width: Some(width),
        image_height: Some(height),
        image_hash: Some(img_hash),
        pinned: false,
        copied_at_unix: now_ts,
        time_label: "Adesso".to_string(),
    };

    let insert_idx = data
        .items
        .iter()
        .position(|item| !item.pinned)
        .unwrap_or(data.items.len());
    data.items.insert(insert_idx, new_item);

    trim_history_preserving_pins(&mut data.items, data.max_items, images_dir);
    refresh_relative_labels(&mut data.items);
    true
}

fn send_clip_signal(sig: ClipboardSignal) {
    if let Some(lock) = CLIP_SIGNAL_TX.get() {
        if let Ok(guard) = lock.lock() {
            if let Some(tx) = guard.as_ref() {
                let _ = tx.send(sig);
            }
        }
    }
}

unsafe extern "system" fn fg_winevent_proc(
    _hook: windows::Win32::UI::Accessibility::HWINEVENTHOOK,
    event: u32,
    hwnd: HWND,
    id_object: i32,
    _id_child: i32,
    _id_event_thread: u32,
    _dwms_event_time: u32,
) {
    if event == EVENT_SYSTEM_FOREGROUND_VAL && id_object == OBJID_WINDOW_VAL {
        update_last_external_hwnd(hwnd);
    }
}

unsafe extern "system" fn clipboard_wndproc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_CLIPBOARDUPDATE_MSG => {
            send_clip_signal(ClipboardSignal::Updated);
            LRESULT(0)
        }
        WM_TIMER if wparam.0 == TIMER_REFRESH_LABELS => {
            send_clip_signal(ClipboardSignal::RefreshLabels);
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

pub fn init_clipboard(app: &AppHandle) -> ClipboardState {
    OWN_PID.store(std::process::id(), Ordering::Relaxed);

    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&data_dir);
    let storage_path = data_dir.join("clipboard_history.json");
    let images_dir = data_dir.join("clipboard_images");
    let _ = fs::create_dir_all(&images_dir);

    let mut initial_data: StoredClipboardData = fs::read_to_string(&storage_path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();

    // Scarta eventuali voci immagine il cui PNG non esiste più su disco
    initial_data.items.retain(|item| {
        if item.item_type == "image" {
            item.image_file_path
                .as_deref()
                .map(|p| Path::new(p).exists())
                .unwrap_or(false)
        } else {
            true
        }
    });
    refresh_relative_labels(&mut initial_data.items);

    let data = Arc::new(Mutex::new(initial_data));
    let last_written_text: Arc<Mutex<Option<String>>> = Arc::new(Mutex::new(None));
    let last_written_image_hash: Arc<Mutex<Option<String>>> = Arc::new(Mutex::new(None));

    let (tx, rx) = mpsc::channel::<ClipboardSignal>();
    if let Some(lock) = CLIP_SIGNAL_TX.get() {
        *lock.lock().unwrap() = Some(tx);
    } else {
        let _ = CLIP_SIGNAL_TX.set(Mutex::new(Some(tx)));
    }

    // Cattura iniziale della finestra esterna attiva
    unsafe {
        update_last_external_hwnd(GetForegroundWindow());
    }

    // Thread listener nativo Win32 (AddClipboardFormatListener + SetWinEventHook foreground, 0% CPU idle)
    std::thread::spawn(move || unsafe {
        let class_name = w!("WinDynamicIslandClipboardListener");
        let wc = WNDCLASSW {
            lpfnWndProc: Some(clipboard_wndproc),
            hInstance: HINSTANCE(std::ptr::null_mut()),
            lpszClassName: class_name,
            ..Default::default()
        };
        let _ = RegisterClassW(&wc);

        let Ok(hwnd) = CreateWindowExW(
            WINDOW_EX_STYLE::default(),
            class_name,
            w!("WDI_ClipboardListener"),
            WINDOW_STYLE::default(),
            0,
            0,
            0,
            0,
            HWND(-3isize as *mut c_void), // HWND_MESSAGE
            HMENU(std::ptr::null_mut()),
            HINSTANCE(std::ptr::null_mut()),
            None,
        ) else {
            eprintln!("[Clipboard] Impossibile creare message-only window per AddClipboardFormatListener.");
            return;
        };

        let listener_ok = AddClipboardFormatListener(hwnd).is_ok();
        if !listener_ok {
            eprintln!("[Clipboard] AddClipboardFormatListener non disponibile.");
        }

        let fg_hook = SetWinEventHook(
            EVENT_SYSTEM_FOREGROUND_VAL,
            EVENT_SYSTEM_FOREGROUND_VAL,
            HMODULE(std::ptr::null_mut()),
            Some(fg_winevent_proc),
            0,
            0,
            WINEVENT_OUTOFCONTEXT_VAL | WINEVENT_SKIPOWNPROCESS_VAL,
        );

        let _ = SetTimer(hwnd, TIMER_REFRESH_LABELS, 25_000, None);

        let mut msg = MSG::default();
        loop {
            let ret = GetMessageW(&mut msg, HWND(std::ptr::null_mut()), 0, 0);
            if ret.0 <= 0 {
                break;
            }
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }

        let _ = KillTimer(hwnd, TIMER_REFRESH_LABELS);
        if listener_ok {
            let _ = RemoveClipboardFormatListener(hwnd);
        }
        if !fg_hook.0.is_null() {
            let _ = UnhookWinEvent(fg_hook);
        }
        let _ = DestroyWindow(hwnd);
    });

    // Thread worker che elabora testo/immagini fuori dalla window procedure
    let app_handle = app.clone();
    let data_clone = data.clone();
    let path_clone = storage_path.clone();
    let images_dir_clone = images_dir.clone();
    let lw_text_clone = last_written_text.clone();
    let lw_img_clone = last_written_image_hash.clone();

    std::thread::spawn(move || {
        let mut last_seq = unsafe { GetClipboardSequenceNumber() };

        // Cattura eventuale testo/immagine già presente negli appunti all'avvio se la cronologia è vuota
        let (startup_empty, startup_save_img) = {
            let g = data_clone.lock().unwrap();
            (g.items.is_empty(), g.save_images)
        };
        if startup_empty {
            match unsafe { capture_current_clipboard(startup_save_img) } {
                ClipboardReadOutcome::Text(text) => {
                    let mut guard = data_clone.lock().unwrap();
                    if record_copied_text(&mut guard, text, &images_dir_clone) {
                        persist_clipboard_data(&path_clone, &guard);
                        let _ = app_handle.emit("clipboard:update", build_payload(&guard));
                    }
                }
                ClipboardReadOutcome::ImageDib(dib) => {
                    let hash = sha256_hex(&dib);
                    let mut guard = data_clone.lock().unwrap();
                    if record_copied_image(&mut guard, &dib, hash, &images_dir_clone) {
                        persist_clipboard_data(&path_clone, &guard);
                        let _ = app_handle.emit("clipboard:update", build_payload(&guard));
                    }
                }
                _ => {}
            }
        }

        while let Ok(signal) = rx.recv() {
            let mut need_read = matches!(signal, ClipboardSignal::Updated);
            let mut need_refresh = matches!(signal, ClipboardSignal::RefreshLabels);

            if need_read {
                // Breve attesa anti-burst per app che scrivono più formati consecutivi
                std::thread::sleep(Duration::from_millis(40));
            }
            while let Ok(extra) = rx.try_recv() {
                match extra {
                    ClipboardSignal::Updated => need_read = true,
                    ClipboardSignal::RefreshLabels => need_refresh = true,
                }
            }

            if need_read {
                let seq = unsafe { GetClipboardSequenceNumber() };
                if seq != last_seq {
                    last_seq = seq;
                    let (tracking, save_images) = {
                        let g = data_clone.lock().unwrap();
                        (g.tracking_enabled, g.save_images && g.tracking_enabled)
                    };
                    if tracking {
                        let mut outcome = ClipboardReadOutcome::EmptyOrUnsupported;
                        for attempt in 0..4 {
                            outcome = unsafe { capture_current_clipboard(save_images) };
                            if !matches!(outcome, ClipboardReadOutcome::Busy) {
                                break;
                            }
                            if attempt < 3 {
                                std::thread::sleep(Duration::from_millis(35));
                            }
                        }

                        match outcome {
                            ClipboardReadOutcome::Text(text) => {
                                let is_self_write = {
                                    let mut lw = lw_text_clone.lock().unwrap();
                                    if lw.as_deref() == Some(text.as_str()) {
                                        *lw = None;
                                        true
                                    } else {
                                        false
                                    }
                                };
                                if !is_self_write {
                                    let mut guard = data_clone.lock().unwrap();
                                    if record_copied_text(&mut guard, text, &images_dir_clone) {
                                        persist_clipboard_data(&path_clone, &guard);
                                        let _ = app_handle
                                            .emit("clipboard:update", build_payload(&guard));
                                    }
                                }
                            }
                            ClipboardReadOutcome::ImageDib(dib) => {
                                let hash = sha256_hex(&dib);
                                let is_self_write = {
                                    let mut lw = lw_img_clone.lock().unwrap();
                                    if lw.as_deref() == Some(hash.as_str()) {
                                        *lw = None;
                                        true
                                    } else {
                                        false
                                    }
                                };
                                if !is_self_write {
                                    let mut guard = data_clone.lock().unwrap();
                                    if record_copied_image(
                                        &mut guard,
                                        &dib,
                                        hash,
                                        &images_dir_clone,
                                    ) {
                                        persist_clipboard_data(&path_clone, &guard);
                                        let _ = app_handle
                                            .emit("clipboard:update", build_payload(&guard));
                                    }
                                }
                            }
                            _ => {}
                        }
                    }
                }
            }

            if need_refresh {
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
        images_dir,
        last_written_text,
        last_written_image_hash,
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
    let (item_type, text_to_paste, image_path) = {
        let mut guard = state.data.lock().unwrap();
        let pos = guard
            .items
            .iter()
            .position(|item| item.id == id)
            .ok_or_else(|| "Elemento non trovato nella cronologia".to_string())?;

        let mut item = guard.items.remove(pos);
        item.copied_at_unix = Utc::now().timestamp();
        item.time_label = "Adesso".to_string();
        let itype = item.item_type.clone();
        let text = item.text.clone();
        let img_p = item.image_file_path.clone();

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
        (itype, text, img_p)
    };

    if item_type == "image" {
        let path_str =
            image_path.ok_or_else(|| "File immagine non più disponibile sul disco.".to_string())?;
        let reader = ImageReader::open(&path_str)
            .map_err(|e| format!("File immagine non più disponibile: {e}"))?
            .with_guessed_format()
            .map_err(|e| format!("Formato immagine non riconosciuto: {e}"))?;
        let rgba = reader
            .decode()
            .map_err(|e| format!("Errore decodifica immagine: {e}"))?
            .to_rgba8();

        let dib_bytes = encode_rgba_to_dib_bytes(&rgba)?;
        let written_hash = sha256_hex(&dib_bytes);
        *state.last_written_image_hash.lock().unwrap() = Some(written_hash);
        unsafe {
            write_dib_bytes_to_clipboard(&dib_bytes)?;
        }
    } else {
        *state.last_written_text.lock().unwrap() = Some(text_to_paste.clone());
        unsafe {
            write_clipboard_unicode_text(&text_to_paste)?;
        }
    }

    let payload = {
        let guard = state.data.lock().unwrap();
        build_payload(&guard)
    };
    let _ = app.emit("clipboard:update", &payload);

    if auto_paste {
        unsafe {
            update_last_external_hwnd(GetForegroundWindow());
        }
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
        trim_history_preserving_pins(&mut guard.items, max_items, &state.images_dir);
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
    let mut removed_paths: Vec<String> = Vec::new();
    guard.items.retain(|item| {
        if item.id == id {
            if let Some(ref p) = item.image_file_path {
                removed_paths.push(p.clone());
            }
            false
        } else {
            true
        }
    });
    for p in removed_paths {
        remove_image_file_if_inside(&state.images_dir, Some(&p));
    }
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
    let mut removed_paths: Vec<String> = Vec::new();
    if include_pinned {
        for item in guard.items.drain(..) {
            if let Some(p) = item.image_file_path {
                removed_paths.push(p);
            }
        }
    } else {
        guard.items.retain(|item| {
            if item.pinned {
                true
            } else {
                if let Some(ref p) = item.image_file_path {
                    removed_paths.push(p.clone());
                }
                false
            }
        });
    }
    for p in removed_paths {
        remove_image_file_if_inside(&state.images_dir, Some(&p));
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
pub fn set_clipboard_save_images(
    enabled: bool,
    app: AppHandle,
    state: State<'_, ClipboardState>,
) -> ClipboardStatePayload {
    let mut guard = state.data.lock().unwrap();
    guard.save_images = enabled;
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
    trim_history_preserving_pins(&mut guard.items, clamped, &state.images_dir);
    persist_clipboard_data(&state.storage_path, &guard);

    let payload = build_payload(&guard);
    let _ = app.emit("clipboard:update", &payload);
    payload
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_clip(id: &str, text: &str, pinned: bool) -> ClipboardItem {
        ClipboardItem {
            id: id.to_string(),
            item_type: "text".to_string(),
            text: text.to_string(),
            preview: text.to_string(),
            char_count: text.chars().count(),
            is_multiline: false,
            is_url: false,
            image_data_url: None,
            image_file_path: None,
            image_width: None,
            image_height: None,
            image_hash: None,
            pinned,
            copied_at_unix: Utc::now().timestamp(),
            time_label: "Adesso".to_string(),
        }
    }

    #[test]
    fn sha256_hex_and_make_preview_handle_urls_multiline_and_truncation() {
        assert_eq!(
            sha256_hex(b"hello"),
            "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
        );

        let (preview, is_multiline, is_url) =
            make_preview("  https://example.com/a \n\n  seconda riga  ");
        assert_eq!(preview, "https://example.com/a ↵ seconda riga");
        assert!(is_multiline);
        assert!(is_url);

        let long_text = "x".repeat(220);
        let (trunc, multi2, url2) = make_preview(&long_text);
        assert_eq!(trunc.chars().count(), 160);
        assert!(!multi2);
        assert!(!url2);

        let now = Utc::now().timestamp();
        assert_eq!(format_time_label(now - 10), "Adesso");
        assert_eq!(format_time_label(now - 180), "3m fa");
        assert_eq!(format_time_label(now - 7200), "2h fa");
    }

    #[test]
    fn round_trips_rgba_image_through_dib_bytes_preserving_pixels() {
        let empty = RgbaImage::new(0, 0);
        assert!(encode_rgba_to_dib_bytes(&empty).is_err());

        let mut img = RgbaImage::new(2, 2);
        img.put_pixel(0, 0, image::Rgba([255, 0, 0, 255]));
        img.put_pixel(1, 0, image::Rgba([0, 255, 0, 255]));
        img.put_pixel(0, 1, image::Rgba([0, 0, 255, 255]));
        img.put_pixel(1, 1, image::Rgba([12, 34, 56, 255]));

        let dib = encode_rgba_to_dib_bytes(&img).expect("encode DIB");
        assert_eq!(dib.len(), 40 + 2 * 2 * 4);
        let decoded = decode_dib_to_rgba(&dib).expect("decode DIB");
        assert_eq!(decoded.dimensions(), (2, 2));
        assert_eq!(decoded.get_pixel(0, 0).0, [255, 0, 0, 255]);
        assert_eq!(decoded.get_pixel(1, 0).0, [0, 255, 0, 255]);
        assert_eq!(decoded.get_pixel(0, 1).0, [0, 0, 255, 255]);
        assert_eq!(decoded.get_pixel(1, 1).0, [12, 34, 56, 255]);
        assert!(decode_dib_to_rgba(&[0u8; 10]).is_none());
    }

    #[test]
    fn trims_history_preserving_pinned_items_and_respects_max_items() {
        let dummy_dir = std::env::temp_dir().join("wdi_clip_test_nonexistent");
        let mut items = vec![
            sample_clip("pin1", "Fissato", true),
            sample_clip("u1", "Uno", false),
            sample_clip("u2", "Due", false),
            sample_clip("u3", "Tre", false),
        ];
        trim_history_preserving_pins(&mut items, 2, &dummy_dir);
        let ids: Vec<&str> = items.iter().map(|i| i.id.as_str()).collect();
        assert_eq!(ids, vec!["pin1", "u1", "u2"]);
    }

    #[test]
    fn records_copied_text_deduplicating_and_skipping_blank_or_paused() {
        let dummy_dir = std::env::temp_dir().join("wdi_clip_test_nonexistent");
        let mut data = StoredClipboardData {
            tracking_enabled: false,
            save_images: false,
            max_items: 2,
            items: Vec::new(),
        };
        assert!(!record_copied_text(
            &mut data,
            "Ignora".to_string(),
            &dummy_dir
        ));

        data.tracking_enabled = true;
        assert!(!record_copied_text(
            &mut data,
            "   \n  ".to_string(),
            &dummy_dir
        ));
        assert!(record_copied_text(
            &mut data,
            "Primo".to_string(),
            &dummy_dir
        ));
        data.items[0].pinned = true;
        assert!(record_copied_text(
            &mut data,
            "Secondo".to_string(),
            &dummy_dir
        ));
        assert!(record_copied_text(
            &mut data,
            "Terzo".to_string(),
            &dummy_dir
        ));
        assert_eq!(
            data.items
                .iter()
                .map(|i| i.text.as_str())
                .collect::<Vec<_>>(),
            vec!["Primo", "Terzo", "Secondo"]
        );

        // Un terzo elemento non fissato fa uscire "Secondo" ma mantiene "Primo"
        assert!(record_copied_text(
            &mut data,
            "Quarto".to_string(),
            &dummy_dir
        ));
        assert_eq!(
            data.items
                .iter()
                .map(|i| i.text.as_str())
                .collect::<Vec<_>>(),
            vec!["Primo", "Quarto", "Terzo"]
        );

        // Ricopiare un elemento fissato lo mantiene fissato in testa senza duplicarlo
        assert!(record_copied_text(
            &mut data,
            "Primo".to_string(),
            &dummy_dir
        ));
        assert!(data.items[0].pinned);
        assert_eq!(data.items.len(), 3);
    }
}
