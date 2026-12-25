use super::dropshelf::{pick_files_with_dialog, pick_folder_with_dialog};
use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{DynamicImage, ImageFormat, ImageReader, RgbaImage};
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use url::Url;
use windows::core::{w, HSTRING};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

const MAX_ICON_CACHE_ENTRIES: usize = 192;
const MAX_ICON_BATCH_SIZE: usize = 32;
const MAX_ICON_OUTPUT_PX: u32 = 64;
const MAX_THUMB_SOURCE_BYTES: u64 = 25 * 1024 * 1024;
const THUMB_JPEG_QUALITY: u8 = 88;

static ICON_CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();

fn icon_cache() -> &'static Mutex<HashMap<String, Option<String>>> {
    ICON_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LauncherPickResult {
    pub path: String,
    pub label: String,
    pub kind: String,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SuggestedLauncherApp {
    pub id: String,
    pub label: String,
    pub path: String,
    pub kind: String,
    pub category: String,
}

fn is_thumbnail_image_path(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|ext| {
            matches!(
                ext.to_ascii_lowercase().as_str(),
                "png" | "jpg" | "jpeg" | "bmp" | "webp"
            )
        })
}

fn build_icon_cache_key(
    trimmed_path: &str,
    want_thumb: bool,
    file_len: u64,
    mtime_secs: u64,
) -> String {
    let lower = trimmed_path.to_lowercase();
    if want_thumb {
        format!("thumb:{lower}:{file_len}:{mtime_secs}")
    } else {
        format!("icon:{lower}")
    }
}

fn encode_photo_thumbnail_data_url(dyn_img: DynamicImage) -> Option<String> {
    if dyn_img.width() == 0 || dyn_img.height() == 0 {
        return None;
    }

    let rgb_img = if dyn_img.color().has_alpha() {
        let resized = dyn_img.resize(MAX_ICON_OUTPUT_PX, MAX_ICON_OUTPUT_PX, FilterType::Lanczos3);
        let rgba = resized.to_rgba8();
        let has_transparency = rgba
            .as_raw()
            .as_chunks::<4>()
            .0
            .iter()
            .any(|px| px[3] < 250);
        if has_transparency {
            let mut png_cursor = Cursor::new(Vec::with_capacity(2048));
            DynamicImage::ImageRgba8(rgba)
                .write_to(&mut png_cursor, ImageFormat::Png)
                .ok()?;
            return Some(format!(
                "data:image/png;base64,{}",
                BASE64_STANDARD.encode(png_cursor.into_inner())
            ));
        }
        DynamicImage::ImageRgba8(rgba).to_rgb8()
    } else {
        dyn_img
            .resize_to_fill(MAX_ICON_OUTPUT_PX, MAX_ICON_OUTPUT_PX, FilterType::Lanczos3)
            .to_rgb8()
    };

    let rgb_dyn = DynamicImage::ImageRgb8(rgb_img);
    let mut jpg_cursor = Cursor::new(Vec::with_capacity(2048));
    let mut encoder = JpegEncoder::new_with_quality(&mut jpg_cursor, THUMB_JPEG_QUALITY);
    encoder.encode_image(&rgb_dyn).ok()?;
    Some(format!(
        "data:image/jpeg;base64,{}",
        BASE64_STANDARD.encode(jpg_cursor.into_inner())
    ))
}

fn try_extract_photo_thumbnail(path: &Path) -> Option<String> {
    if !path.is_file() || !is_thumbnail_image_path(path) {
        return None;
    }
    let meta = std::fs::metadata(path).ok()?;
    if meta.len() == 0 || meta.len() > MAX_THUMB_SOURCE_BYTES {
        return None;
    }
    let reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let dyn_img = reader.decode().ok()?;
    encode_photo_thumbnail_data_url(dyn_img)
}

fn is_url_scheme_like(raw: &str) -> bool {
    if let Some((scheme, _)) = raw.split_once(':') {
        // Esclude le lettere di unità Windows (es. C:\...)
        scheme.len() > 1
            && scheme
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '+' | '-' | '.'))
    } else {
        false
    }
}

fn validate_custom_launcher_target(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.contains(['\0', '\r', '\n']) {
        return Err("Percorso o URL non valido.".to_string());
    }

    if is_url_scheme_like(trimmed) {
        let parsed = Url::parse(trimmed).map_err(|_| "URL non valido.".to_string())?;
        if !matches!(parsed.scheme(), "http" | "https") {
            return Err(
                "Sono consentiti solo URL http:// o https:// oppure percorsi locali.".to_string(),
            );
        }
        if parsed.host_str().is_none() {
            return Err("URL privo di host valido.".to_string());
        }
        return Ok(trimmed.to_string());
    }

    let p = Path::new(trimmed);
    if !p.exists() {
        return Err("File o cartella non trovati sul PC.".to_string());
    }
    Ok(trimmed.to_string())
}

#[cfg(test)]
fn infer_label_from_path(raw: &str) -> String {
    infer_label_from_path_with_kind(raw, "app")
}

fn infer_label_from_path_with_kind(raw: &str, kind: &str) -> String {
    let trimmed = raw.trim();
    if let Ok(parsed) = Url::parse(trimmed) {
        if matches!(parsed.scheme(), "http" | "https") {
            if let Some(host) = parsed.host_str() {
                let clean = host.strip_prefix("www.").unwrap_or(host);
                return clean.to_string();
            }
        }
    }

    let p = Path::new(trimmed);
    if kind.eq_ignore_ascii_case("file") {
        if let Some(name) = p
            .file_name()
            .and_then(|s| s.to_str())
            .filter(|s| !s.trim().is_empty())
        {
            return name.to_string();
        }
    }
    if let Some(stem) = p
        .file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.trim().is_empty())
    {
        return stem.to_string();
    }
    if let Some(name) = p
        .file_name()
        .and_then(|s| s.to_str())
        .filter(|s| !s.trim().is_empty())
    {
        return name.to_string();
    }
    "Scorciatoia".to_string()
}

fn expand_windows_env_vars(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let chars: Vec<char> = raw.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '%' {
            if let Some(end_rel) = chars[i + 1..].iter().position(|&c| c == '%') {
                let name: String = chars[i + 1..i + 1 + end_rel].iter().collect();
                if !name.is_empty()
                    && name
                        .chars()
                        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '(' | ')' | ' '))
                {
                    if let Ok(val) = std::env::var(&name) {
                        out.push_str(&val);
                        i = i + 1 + end_rel + 1;
                        continue;
                    }
                }
            }
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

fn extract_exe_from_command(raw: &str) -> Option<String> {
    let expanded = expand_windows_env_vars(raw.trim());
    let trimmed = expanded.trim();
    if trimmed.is_empty() {
        return None;
    }
    let candidate = if let Some(rest) = trimmed.strip_prefix('"') {
        rest.split('"').next()?.trim().to_string()
    } else if let Some(idx) = trimmed.to_ascii_lowercase().find(".exe") {
        trimmed[..idx + 4].trim().to_string()
    } else {
        trimmed.split_whitespace().next()?.trim().to_string()
    };
    if candidate.is_empty() || candidate.contains(['\0', '\r', '\n']) {
        return None;
    }
    Some(candidate)
}

fn friendly_browser_label(exe_path: &str) -> String {
    let lower = exe_path.to_ascii_lowercase();
    if lower.contains("msedge") {
        "Edge".to_string()
    } else if lower.contains("chrome") {
        "Chrome".to_string()
    } else if lower.contains("firefox") {
        "Firefox".to_string()
    } else if lower.contains("brave") {
        "Brave".to_string()
    } else if lower.contains("opera") {
        "Opera".to_string()
    } else if lower.contains("vivaldi") {
        "Vivaldi".to_string()
    } else if lower.contains("arc.exe") {
        "Arc".to_string()
    } else {
        "Browser".to_string()
    }
}

fn match_start_menu_shortcut(stem: &str) -> Option<(&'static str, &'static str)> {
    let lower = stem.trim().to_ascii_lowercase();
    if lower.contains("uninstall") || lower.contains("disinstalla") || lower.contains("wordpad") {
        return None;
    }
    if lower == "outlook (new)"
        || lower == "new outlook"
        || lower == "outlook"
        || lower.starts_with("microsoft outlook")
    {
        return Some(("Outlook", "Office"));
    }
    if lower == "word" || lower.starts_with("microsoft word") {
        return Some(("Word", "Office"));
    }
    if lower == "excel" || lower.starts_with("microsoft excel") {
        return Some(("Excel", "Office"));
    }
    if lower == "powerpoint" || lower.starts_with("microsoft powerpoint") {
        return Some(("PowerPoint", "Office"));
    }
    if lower == "onenote" || lower.starts_with("microsoft onenote") {
        return Some(("OneNote", "Office"));
    }
    if lower == "microsoft teams" || lower == "teams" || lower.starts_with("microsoft teams (") {
        return Some(("Teams", "Comunicazione"));
    }
    if lower == "zoom" || lower == "zoom workplace" {
        return Some(("Zoom", "Comunicazione"));
    }
    if lower == "slack" {
        return Some(("Slack", "Comunicazione"));
    }
    if lower == "discord" {
        return Some(("Discord", "Comunicazione"));
    }
    if lower == "whatsapp" {
        return Some(("WhatsApp", "Comunicazione"));
    }
    if lower == "thunderbird" || lower == "mozilla thunderbird" {
        return Some(("Thunderbird", "Comunicazione"));
    }
    if lower == "spotify" {
        return Some(("Spotify", "Media"));
    }
    if lower == "visual studio code" || lower == "vscode" {
        return Some(("VS Code", "Sviluppo"));
    }
    if lower == "notion" {
        return Some(("Notion", "Produttività"));
    }
    if lower == "obsidian" {
        return Some(("Obsidian", "Produttività"));
    }
    if lower == "adobe acrobat" || lower == "acrobat reader" {
        return Some(("Acrobat", "Office"));
    }
    if lower == "notepad++" {
        return Some(("Notepad++", "Utilità"));
    }
    if lower == "google chrome" || lower == "chrome" {
        return Some(("Chrome", "Browser"));
    }
    if lower == "microsoft edge" {
        return Some(("Edge", "Browser"));
    }
    if lower == "firefox" || lower == "mozilla firefox" {
        return Some(("Firefox", "Browser"));
    }
    if lower == "brave" {
        return Some(("Brave", "Browser"));
    }
    None
}

fn push_suggested_if_exists(
    out: &mut Vec<SuggestedLauncherApp>,
    seen_paths: &mut HashSet<String>,
    seen_labels: &mut HashSet<String>,
    label: &str,
    path: String,
    category: &str,
) {
    let trimmed = path.trim();
    if trimmed.is_empty() || !Path::new(trimmed).exists() {
        return;
    }
    let path_key = trimmed.to_lowercase();
    let label_key = label.trim().to_ascii_lowercase();
    if seen_paths.contains(&path_key) || seen_labels.contains(&label_key) {
        return;
    }
    let id = format!(
        "suggested-{}",
        label_key
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
            .collect::<String>()
    );
    seen_paths.insert(path_key);
    seen_labels.insert(label_key);
    out.push(SuggestedLauncherApp {
        id,
        label: label.to_string(),
        path: trimmed.to_string(),
        kind: "app".to_string(),
        category: category.to_string(),
    });
}

#[cfg(windows)]
mod win_shell {
    use super::*;
    use std::ffi::{c_void, OsStr};
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CLASSES_ROOT, HKEY_CURRENT_USER,
        HKEY_LOCAL_MACHINE, KEY_READ, REG_EXPAND_SZ, REG_SZ,
    };

    const SHGFI_LARGEICON: u32 = 0x0000_0000;
    const SHGFI_ICON: u32 = 0x0000_0100;
    const SHGFI_USEFILEATTRIBUTES: u32 = 0x0000_0010;
    const FILE_ATTRIBUTE_DIRECTORY: u32 = 0x0000_0010;
    const FILE_ATTRIBUTE_NORMAL: u32 = 0x0000_0080;
    const BI_RGB: u32 = 0;
    const DIB_RGB_COLORS: u32 = 0;
    const COINIT_APARTMENTTHREADED: u32 = 0x2;
    const COINIT_DISABLE_OLE1DDE: u32 = 0x4;

    #[repr(C)]
    struct ShFileInfoW {
        h_icon: *mut c_void,
        i_icon: i32,
        dw_attributes: u32,
        sz_display_name: [u16; 260],
        sz_type_name: [u16; 80],
    }

    #[repr(C)]
    struct IconInfo {
        f_icon: i32,
        x_hotspot: u32,
        y_hotspot: u32,
        hbm_mask: *mut c_void,
        hbm_color: *mut c_void,
    }

    #[repr(C)]
    struct Bitmap {
        bm_type: i32,
        bm_width: i32,
        bm_height: i32,
        bm_width_bytes: i32,
        bm_planes: u16,
        bm_bits_pixel: u16,
        bm_bits: *mut c_void,
    }

    #[repr(C)]
    struct BitmapInfoHeader {
        bi_size: u32,
        bi_width: i32,
        bi_height: i32,
        bi_planes: u16,
        bi_bit_count: u16,
        bi_compression: u32,
        bi_size_image: u32,
        bi_x_pels_per_meter: i32,
        bi_y_pels_per_meter: i32,
        bi_clr_used: u32,
        bi_clr_important: u32,
    }

    #[repr(C)]
    struct BitmapInfo {
        bmi_header: BitmapInfoHeader,
        bmi_colors: [u32; 1],
    }

    #[link(name = "shell32")]
    extern "system" {
        fn SHGetFileInfoW(
            psz_path: *const u16,
            dw_file_attributes: u32,
            psfi: *mut ShFileInfoW,
            cb_file_info: u32,
            u_flags: u32,
        ) -> usize;
    }

    #[link(name = "user32")]
    extern "system" {
        fn GetIconInfo(h_icon: *mut c_void, p_icon_info: *mut IconInfo) -> i32;
        fn DestroyIcon(h_icon: *mut c_void) -> i32;
        fn GetDC(hwnd: *mut c_void) -> *mut c_void;
        fn ReleaseDC(hwnd: *mut c_void, hdc: *mut c_void) -> i32;
    }

    #[link(name = "gdi32")]
    extern "system" {
        fn GetObjectW(h: *mut c_void, c: i32, pv: *mut c_void) -> i32;
        fn GetDIBits(
            hdc: *mut c_void,
            hbm: *mut c_void,
            start: u32,
            c_lines: u32,
            lpv_bits: *mut c_void,
            lpbmi: *mut BitmapInfo,
            usage: u32,
        ) -> i32;
        fn DeleteObject(ho: *mut c_void) -> i32;
    }

    #[link(name = "ole32")]
    extern "system" {
        fn CoInitializeEx(pv_reserved: *mut c_void, dw_co_init: u32) -> i32;
        fn CoUninitialize();
    }

    struct ComGuard(bool);
    impl ComGuard {
        fn init() -> Self {
            let hr = unsafe {
                CoInitializeEx(
                    std::ptr::null_mut(),
                    COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE,
                )
            };
            Self(hr == 0 || hr == 1)
        }
    }
    impl Drop for ComGuard {
        fn drop(&mut self) {
            if self.0 {
                unsafe { CoUninitialize() };
            }
        }
    }

    struct IconGuard(*mut c_void);
    impl Drop for IconGuard {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    let _ = DestroyIcon(self.0);
                }
            }
        }
    }

    struct GdiObjGuard(*mut c_void);
    impl Drop for GdiObjGuard {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    let _ = DeleteObject(self.0);
                }
            }
        }
    }

    struct ScreenDcGuard(*mut c_void);
    impl Drop for ScreenDcGuard {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    let _ = ReleaseDC(std::ptr::null_mut(), self.0);
                }
            }
        }
    }

    fn to_wide_null(s: &str) -> Vec<u16> {
        OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    fn read_reg_string(root: HKEY, subkey: &str, value_name: Option<&str>) -> Option<String> {
        let wsub = to_wide_null(subkey);
        let wval = value_name.map(to_wide_null);
        let mut hkey = HKEY::default();
        unsafe {
            if RegOpenKeyExW(root, PCWSTR(wsub.as_ptr()), 0, KEY_READ, &mut hkey).is_err() {
                return None;
            }
            let name_ptr = wval.as_ref().map_or(PCWSTR::null(), |v| PCWSTR(v.as_ptr()));
            let mut reg_type = REG_SZ;
            let mut size: u32 = 0;
            let probe = RegQueryValueExW(
                hkey,
                name_ptr,
                None,
                Some(&mut reg_type),
                None,
                Some(&mut size),
            );
            if probe.is_err() || size == 0 || (reg_type != REG_SZ && reg_type != REG_EXPAND_SZ) {
                let _ = RegCloseKey(hkey);
                return None;
            }

            let mut buf = vec![0u16; (size as usize).div_ceil(2) + 1];
            let mut read_size = size;
            let res = RegQueryValueExW(
                hkey,
                name_ptr,
                None,
                Some(&mut reg_type),
                Some(buf.as_mut_ptr().cast::<u8>()),
                Some(&mut read_size),
            );
            let _ = RegCloseKey(hkey);
            if res.is_err() {
                return None;
            }
            let mut len = (read_size as usize) / 2;
            while len > 0 && buf[len - 1] == 0 {
                len -= 1;
            }
            let raw = String::from_utf16_lossy(&buf[..len]).trim().to_string();
            if raw.is_empty() {
                None
            } else if reg_type == REG_EXPAND_SZ {
                Some(expand_windows_env_vars(&raw))
            } else {
                Some(raw)
            }
        }
    }

    pub fn resolve_default_browser_path() -> Option<String> {
        let prog_id = read_reg_string(
            HKEY_CURRENT_USER,
            r"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice",
            Some("ProgId"),
        )?;
        let cmd_key = format!(r"{prog_id}\shell\open\command");
        let cmd = read_reg_string(HKEY_CLASSES_ROOT, &cmd_key, None)?;
        let exe = extract_exe_from_command(&cmd)?;
        if Path::new(&exe).exists() {
            Some(exe)
        } else {
            None
        }
    }

    fn read_app_path_exe(exe_name: &str) -> Option<String> {
        let subkey = format!(r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\{exe_name}");
        for root in [HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE] {
            if let Some(raw) = read_reg_string(root, &subkey, None) {
                if let Some(exe) = extract_exe_from_command(&raw) {
                    if Path::new(&exe).exists() {
                        return Some(exe);
                    }
                }
            }
        }
        None
    }

    const MAX_SUGGESTED_APPS: usize = 24;

    fn scan_start_menu_shortcuts(
        dir: &Path,
        depth: usize,
        out: &mut Vec<SuggestedLauncherApp>,
        seen_paths: &mut HashSet<String>,
        seen_labels: &mut HashSet<String>,
    ) {
        if depth > 2 || !dir.is_dir() || out.len() >= MAX_SUGGESTED_APPS {
            return;
        }
        let Ok(entries) = std::fs::read_dir(dir) else {
            return;
        };
        for entry in entries.flatten() {
            if out.len() >= MAX_SUGGESTED_APPS {
                break;
            }
            let path = entry.path();
            if path.is_dir() {
                scan_start_menu_shortcuts(&path, depth + 1, out, seen_paths, seen_labels);
                continue;
            }
            let is_lnk = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.eq_ignore_ascii_case("lnk"))
                .unwrap_or(false);
            if !is_lnk {
                continue;
            }
            let Some(stem) = path.file_stem().and_then(|s| s.to_str()) else {
                continue;
            };
            if let Some((label, category)) = match_start_menu_shortcut(stem) {
                push_suggested_if_exists(
                    out,
                    seen_paths,
                    seen_labels,
                    label,
                    path.to_string_lossy().to_string(),
                    category,
                );
            }
        }
    }

    pub fn discover_suggested_apps() -> Vec<SuggestedLauncherApp> {
        let mut out = Vec::new();
        let mut seen_paths = HashSet::new();
        let mut seen_labels = HashSet::new();

        let windir = std::env::var("WINDIR").unwrap_or_else(|_| r"C:\Windows".to_string());
        push_suggested_if_exists(
            &mut out,
            &mut seen_paths,
            &mut seen_labels,
            "Esplora File",
            format!(r"{windir}\explorer.exe"),
            "Sistema",
        );

        if let Some(browser_exe) = resolve_default_browser_path() {
            let label = friendly_browser_label(&browser_exe);
            push_suggested_if_exists(
                &mut out,
                &mut seen_paths,
                &mut seen_labels,
                &label,
                browser_exe,
                "Browser",
            );
        }

        let app_paths: &[(&str, &str, &str)] = &[
            ("OUTLOOK.EXE", "Outlook", "Office"),
            ("olk.exe", "Outlook", "Office"),
            ("WINWORD.EXE", "Word", "Office"),
            ("EXCEL.EXE", "Excel", "Office"),
            ("POWERPNT.EXE", "PowerPoint", "Office"),
            ("ONENOTE.EXE", "OneNote", "Office"),
            ("chrome.exe", "Chrome", "Browser"),
            ("msedge.exe", "Edge", "Browser"),
            ("firefox.exe", "Firefox", "Browser"),
            ("brave.exe", "Brave", "Browser"),
            ("Code.exe", "VS Code", "Sviluppo"),
            ("notepad++.exe", "Notepad++", "Utilità"),
            ("Acrobat.exe", "Acrobat", "Office"),
            ("AcroRd32.exe", "Acrobat", "Office"),
            ("thunderbird.exe", "Thunderbird", "Comunicazione"),
        ];
        for &(exe_name, label, category) in app_paths {
            if let Some(found) = read_app_path_exe(exe_name) {
                push_suggested_if_exists(
                    &mut out,
                    &mut seen_paths,
                    &mut seen_labels,
                    label,
                    found,
                    category,
                );
            }
        }

        // Controlla scorciatoie .lnk nel Menu Start (depth <= 2)
        if let Ok(program_data) = std::env::var("ProgramData") {
            let dir = PathBuf::from(program_data).join(r"Microsoft\Windows\Start Menu\Programs");
            scan_start_menu_shortcuts(&dir, 0, &mut out, &mut seen_paths, &mut seen_labels);
        }
        if let Ok(appdata) = std::env::var("APPDATA") {
            let dir = PathBuf::from(appdata).join(r"Microsoft\Windows\Start Menu\Programs");
            scan_start_menu_shortcuts(&dir, 0, &mut out, &mut seen_paths, &mut seen_labels);
        }

        if let Ok(local_appdata) = std::env::var("LOCALAPPDATA") {
            let wt_path = PathBuf::from(&local_appdata).join(r"Microsoft\WindowsApps\wt.exe");
            if wt_path.exists() {
                push_suggested_if_exists(
                    &mut out,
                    &mut seen_paths,
                    &mut seen_labels,
                    "Terminale",
                    wt_path.to_string_lossy().to_string(),
                    "Sistema",
                );
            }
        }

        push_suggested_if_exists(
            &mut out,
            &mut seen_paths,
            &mut seen_labels,
            "Blocco note",
            format!(r"{windir}\System32\notepad.exe"),
            "Utilità",
        );
        push_suggested_if_exists(
            &mut out,
            &mut seen_paths,
            &mut seen_labels,
            "Calcolatrice",
            format!(r"{windir}\System32\calc.exe"),
            "Utilità",
        );

        out
    }

    fn make_bmi_top_down(w: i32, h: i32) -> BitmapInfo {
        BitmapInfo {
            bmi_header: BitmapInfoHeader {
                bi_size: std::mem::size_of::<BitmapInfoHeader>() as u32,
                bi_width: w,
                bi_height: -h,
                bi_planes: 1,
                bi_bit_count: 32,
                bi_compression: BI_RGB,
                bi_size_image: 0,
                bi_x_pels_per_meter: 0,
                bi_y_pels_per_meter: 0,
                bi_clr_used: 0,
                bi_clr_important: 0,
            },
            bmi_colors: [0],
        }
    }

    unsafe fn hicon_to_png_data_url(h_icon: *mut c_void) -> Option<String> {
        let mut info = IconInfo {
            f_icon: 0,
            x_hotspot: 0,
            y_hotspot: 0,
            hbm_mask: std::ptr::null_mut(),
            hbm_color: std::ptr::null_mut(),
        };
        if GetIconInfo(h_icon, &mut info) == 0 {
            return None;
        }
        let _color_guard = GdiObjGuard(info.hbm_color);
        let _mask_guard = GdiObjGuard(info.hbm_mask);

        let hdc = ScreenDcGuard(GetDC(std::ptr::null_mut()));
        if hdc.0.is_null() {
            return None;
        }

        let (width, height, rgba) = if !info.hbm_color.is_null() {
            let mut bm = Bitmap {
                bm_type: 0,
                bm_width: 0,
                bm_height: 0,
                bm_width_bytes: 0,
                bm_planes: 0,
                bm_bits_pixel: 0,
                bm_bits: std::ptr::null_mut(),
            };
            if GetObjectW(
                info.hbm_color,
                std::mem::size_of::<Bitmap>() as i32,
                (&mut bm as *mut Bitmap).cast(),
            ) == 0
            {
                return None;
            }
            let w = bm.bm_width;
            let h = bm.bm_height;
            if !(1..=256).contains(&w) || !(1..=256).contains(&h) {
                return None;
            }
            let byte_len = (w as usize) * (h as usize) * 4;
            let mut bgra = vec![0u8; byte_len];
            let mut bmi = make_bmi_top_down(w, h);
            if GetDIBits(
                hdc.0,
                info.hbm_color,
                0,
                h as u32,
                bgra.as_mut_ptr().cast(),
                &mut bmi,
                DIB_RGB_COLORS,
            ) == 0
            {
                return None;
            }

            let has_alpha = bgra.as_chunks::<4>().0.iter().any(|px| px[3] != 0);
            if !has_alpha {
                let mut mask_applied = false;
                if !info.hbm_mask.is_null() {
                    let mut mask_buf = vec![0u8; byte_len];
                    let mut mask_bmi = make_bmi_top_down(w, h);
                    if GetDIBits(
                        hdc.0,
                        info.hbm_mask,
                        0,
                        h as u32,
                        mask_buf.as_mut_ptr().cast(),
                        &mut mask_bmi,
                        DIB_RGB_COLORS,
                    ) != 0
                    {
                        for (px, mpx) in bgra
                            .as_chunks_mut::<4>()
                            .0
                            .iter_mut()
                            .zip(mask_buf.as_chunks::<4>().0)
                        {
                            px[3] = if mpx[0] == 0 && mpx[1] == 0 && mpx[2] == 0 {
                                255
                            } else {
                                0
                            };
                        }
                        mask_applied = true;
                    }
                }
                if !mask_applied {
                    for px in bgra.as_chunks_mut::<4>().0 {
                        px[3] = 255;
                    }
                }
            }

            for px in bgra.as_chunks_mut::<4>().0 {
                px.swap(0, 2);
            }
            (w as u32, h as u32, bgra)
        } else if !info.hbm_mask.is_null() {
            // Icona monocromatica: altezza doppia (metà superiore AND, metà inferiore XOR)
            let mut bm = Bitmap {
                bm_type: 0,
                bm_width: 0,
                bm_height: 0,
                bm_width_bytes: 0,
                bm_planes: 0,
                bm_bits_pixel: 0,
                bm_bits: std::ptr::null_mut(),
            };
            if GetObjectW(
                info.hbm_mask,
                std::mem::size_of::<Bitmap>() as i32,
                (&mut bm as *mut Bitmap).cast(),
            ) == 0
            {
                return None;
            }
            let w = bm.bm_width;
            let full_h = bm.bm_height;
            let h = full_h / 2;
            if !(1..=256).contains(&w) || !(1..=256).contains(&h) {
                return None;
            }
            let full_bytes = (w as usize) * (full_h as usize) * 4;
            let mut mask_buf = vec![0u8; full_bytes];
            let mut bmi = make_bmi_top_down(w, full_h);
            if GetDIBits(
                hdc.0,
                info.hbm_mask,
                0,
                full_h as u32,
                mask_buf.as_mut_ptr().cast(),
                &mut bmi,
                DIB_RGB_COLORS,
            ) == 0
            {
                return None;
            }
            let half_bytes = (w as usize) * (h as usize) * 4;
            let and_plane = &mask_buf[..half_bytes];
            let xor_plane = &mask_buf[half_bytes..half_bytes * 2];
            let mut out_rgba = vec![0u8; half_bytes];
            for ((dst, and_px), xor_px) in out_rgba
                .as_chunks_mut::<4>()
                .0
                .iter_mut()
                .zip(and_plane.as_chunks::<4>().0)
                .zip(xor_plane.as_chunks::<4>().0)
            {
                let and_set = and_px[0] != 0 || and_px[1] != 0 || and_px[2] != 0;
                let xor_set = xor_px[0] != 0 || xor_px[1] != 0 || xor_px[2] != 0;
                match (and_set, xor_set) {
                    (false, false) => dst.copy_from_slice(&[0, 0, 0, 255]),
                    (false, true) => dst.copy_from_slice(&[255, 255, 255, 255]),
                    _ => dst.copy_from_slice(&[0, 0, 0, 0]),
                }
            }
            (w as u32, h as u32, out_rgba)
        } else {
            return None;
        };

        let raw_img = RgbaImage::from_raw(width, height, rgba)?;
        let final_img = if width > MAX_ICON_OUTPUT_PX || height > MAX_ICON_OUTPUT_PX {
            DynamicImage::ImageRgba8(raw_img).resize(
                MAX_ICON_OUTPUT_PX,
                MAX_ICON_OUTPUT_PX,
                FilterType::Lanczos3,
            )
        } else {
            DynamicImage::ImageRgba8(raw_img)
        };

        let mut png_bytes = Vec::with_capacity(2048);
        let mut cursor = Cursor::new(&mut png_bytes);
        final_img.write_to(&mut cursor, ImageFormat::Png).ok()?;
        Some(format!(
            "data:image/png;base64,{}",
            BASE64_STANDARD.encode(&png_bytes)
        ))
    }

    fn sh_get_icon(path_or_ext: &str, attrs: u32, use_file_attrs: bool) -> Option<String> {
        let wide = to_wide_null(path_or_ext);
        let mut shfi = ShFileInfoW {
            h_icon: std::ptr::null_mut(),
            i_icon: 0,
            dw_attributes: 0,
            sz_display_name: [0u16; 260],
            sz_type_name: [0u16; 80],
        };
        let mut flags = SHGFI_ICON | SHGFI_LARGEICON;
        if use_file_attrs {
            flags |= SHGFI_USEFILEATTRIBUTES;
        }
        unsafe {
            let ok = SHGetFileInfoW(
                wide.as_ptr(),
                attrs,
                &mut shfi,
                std::mem::size_of::<ShFileInfoW>() as u32,
                flags,
            );
            if ok == 0 || shfi.h_icon.is_null() {
                return None;
            }
            let _icon_guard = IconGuard(shfi.h_icon);
            hicon_to_png_data_url(shfi.h_icon)
        }
    }

    pub fn extract_icons_batch(
        paths: Vec<String>,
        include_image_thumbs: bool,
    ) -> HashMap<String, Option<String>> {
        let _com = ComGuard::init();
        let mut result = HashMap::new();
        let default_browser = OnceLock::new();

        for raw in paths.into_iter().take(MAX_ICON_BATCH_SIZE) {
            let trimmed = raw.trim();
            if trimmed.is_empty() || trimmed.contains(['\0', '\r', '\n']) {
                result.insert(raw, None);
                continue;
            }
            let is_url = is_url_scheme_like(trimmed);
            let p = Path::new(trimmed);
            let is_thumb_candidate =
                include_image_thumbs && !is_url && p.is_file() && is_thumbnail_image_path(p);
            let (file_len, mtime_secs) = if is_thumb_candidate {
                std::fs::metadata(p)
                    .ok()
                    .map(|m| {
                        let secs = m
                            .modified()
                            .ok()
                            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                            .map(|d| d.as_secs())
                            .unwrap_or(0);
                        (m.len(), secs)
                    })
                    .unwrap_or((0, 0))
            } else {
                (0, 0)
            };
            let cache_key = build_icon_cache_key(trimmed, is_thumb_candidate, file_len, mtime_secs);
            if let Ok(guard) = icon_cache().lock() {
                if let Some(hit) = guard.get(&cache_key) {
                    result.insert(raw, hit.clone());
                    continue;
                }
            }

            let extracted = if is_url {
                let browser_opt = default_browser.get_or_init(resolve_default_browser_path);
                if let Some(exe) = browser_opt {
                    sh_get_icon(exe, 0, false)
                        .or_else(|| sh_get_icon(".url", FILE_ATTRIBUTE_NORMAL, true))
                } else {
                    sh_get_icon(".url", FILE_ATTRIBUTE_NORMAL, true)
                }
            } else if p.exists() {
                let thumb_opt = if is_thumb_candidate {
                    try_extract_photo_thumbnail(p)
                } else {
                    None
                };
                thumb_opt.or_else(|| {
                    let attrs = if p.is_dir() {
                        FILE_ATTRIBUTE_DIRECTORY
                    } else {
                        FILE_ATTRIBUTE_NORMAL
                    };
                    sh_get_icon(trimmed, attrs, false).or_else(|| {
                        if p.is_dir() {
                            sh_get_icon("folder", FILE_ATTRIBUTE_DIRECTORY, true)
                        } else {
                            let ext_hint = p
                                .extension()
                                .and_then(|e| e.to_str())
                                .map(|e| format!(".{e}"))
                                .unwrap_or_else(|| "file".to_string());
                            sh_get_icon(&ext_hint, FILE_ATTRIBUTE_NORMAL, true)
                        }
                    })
                })
            } else if let Some(ext) = p.extension().and_then(|e| e.to_str()) {
                sh_get_icon(&format!(".{ext}"), FILE_ATTRIBUTE_NORMAL, true)
            } else {
                sh_get_icon("folder", FILE_ATTRIBUTE_DIRECTORY, true)
            };

            if let Ok(mut guard) = icon_cache().lock() {
                if guard.len() >= MAX_ICON_CACHE_ENTRIES {
                    guard.clear();
                }
                guard.insert(cache_key, extracted.clone());
            }
            result.insert(raw, extracted);
        }

        result
    }
}

#[tauri::command]
pub async fn pick_launcher_target(kind: String) -> Result<Option<LauncherPickResult>, String> {
    let norm_kind = match kind.trim().to_ascii_lowercase().as_str() {
        "folder" => "folder",
        "file" => "file",
        _ => "app",
    };
    let kind_owned = norm_kind.to_string();
    let picked = tokio::task::spawn_blocking(move || match kind_owned.as_str() {
        "folder" => pick_folder_with_dialog("Seleziona una cartella per il Launcher", None),
        "file" => pick_files_with_dialog(
            "Seleziona un file per il Launcher",
            "Tutti i file (*.*)|*.*",
            false,
        )
        .into_iter()
        .next(),
        _ => pick_files_with_dialog(
            "Seleziona un'app o collegamento per il Launcher",
            "App e collegamenti (*.exe;*.lnk;*.bat;*.cmd;*.url;*.msc)|*.exe;*.lnk;*.bat;*.cmd;*.url;*.msc|Tutti i file (*.*)|*.*",
            false,
        )
        .into_iter()
        .next(),
    })
    .await
    .map_err(|e| format!("Errore selezione scorciatoia: {e}"))?;

    let Some(path) = picked else {
        return Ok(None);
    };
    let path_str = path.to_string_lossy().to_string();
    let label = infer_label_from_path_with_kind(&path_str, norm_kind);
    Ok(Some(LauncherPickResult {
        path: path_str,
        label,
        kind: norm_kind.to_string(),
    }))
}

#[tauri::command]
pub async fn list_suggested_launcher_apps() -> Result<Vec<SuggestedLauncherApp>, String> {
    #[cfg(windows)]
    {
        tokio::task::spawn_blocking(win_shell::discover_suggested_apps)
            .await
            .map_err(|e| format!("Errore scansione app installate: {e}"))
    }
    #[cfg(not(windows))]
    {
        Ok(Vec::new())
    }
}

#[tauri::command]
pub async fn get_launcher_icons(
    paths: Vec<String>,
    include_image_thumbs: Option<bool>,
) -> Result<HashMap<String, Option<String>>, String> {
    #[cfg(windows)]
    {
        let want_thumbs = include_image_thumbs.unwrap_or(false);
        tokio::task::spawn_blocking(move || win_shell::extract_icons_batch(paths, want_thumbs))
            .await
            .map_err(|e| format!("Errore estrazione icone launcher: {e}"))
    }
    #[cfg(not(windows))]
    {
        let _ = (paths, include_image_thumbs);
        Ok(HashMap::new())
    }
}

#[tauri::command]
pub fn launch_custom_target(target_path: String) -> Result<(), String> {
    let valid = validate_custom_launcher_target(&target_path)?;
    let wide = HSTRING::from(valid);
    let res = unsafe { ShellExecuteW(None, w!("open"), &wide, None, None, SW_SHOWNORMAL) };
    if (res.0 as isize) <= 32 {
        return Err("Impossibile aprire la scorciatoia selezionata.".to_string());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_safe_launcher_urls_and_rejects_dangerous_schemes() {
        assert_eq!(
            validate_custom_launcher_target("https://github.com/doplacella").unwrap(),
            "https://github.com/doplacella"
        );
        assert!(validate_custom_launcher_target("http://example.com").is_ok());
        assert!(validate_custom_launcher_target("javascript:alert(1)").is_err());
        assert!(validate_custom_launcher_target("file:///C:/Windows/win.ini").is_err());
        assert!(validate_custom_launcher_target("data:text/html,hi").is_err());
        assert!(validate_custom_launcher_target("  ").is_err());
        assert!(validate_custom_launcher_target("https://example.com\nfoo").is_err());
        assert!(!is_url_scheme_like(r"C:\Program Files\App\app.exe"));
        assert!(is_url_scheme_like("javascript:void(0)"));
    }

    #[test]
    fn infers_friendly_launcher_labels_from_paths_and_urls() {
        assert_eq!(
            infer_label_from_path("https://www.github.com/user"),
            "github.com"
        );
        assert_eq!(
            infer_label_from_path(r"C:\Tools\Notepad++.exe"),
            "Notepad++"
        );
        assert_eq!(infer_label_from_path(r"C:\Users\me\Documents"), "Documents");
        assert_eq!(infer_label_from_path(""), "Scorciatoia");
    }

    #[test]
    fn infers_file_labels_preserving_extension() {
        assert_eq!(
            infer_label_from_path_with_kind(r"C:\Docs\Budget_2026.xlsx", "file"),
            "Budget_2026.xlsx"
        );
        assert_eq!(
            infer_label_from_path_with_kind(r"C:\Tools\App.exe", "app"),
            "App"
        );
    }

    #[test]
    fn extracts_executable_path_from_command_lines() {
        assert_eq!(
            extract_exe_from_command(
                r#""C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --single-argument %1"#
            )
            .as_deref(),
            Some(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")
        );
        assert_eq!(
            extract_exe_from_command(r#"C:\Apps\Browser.exe "%1""#).as_deref(),
            Some(r"C:\Apps\Browser.exe")
        );
        assert_eq!(extract_exe_from_command("   "), None);
        assert_eq!(friendly_browser_label(r"C:\x\chrome.exe"), "Chrome");
        assert_eq!(friendly_browser_label(r"C:\x\msedge.exe"), "Edge");
    }

    #[test]
    fn matches_known_start_menu_shortcuts_without_false_positives() {
        assert_eq!(
            match_start_menu_shortcut("Microsoft Word"),
            Some(("Word", "Office"))
        );
        assert_eq!(
            match_start_menu_shortcut("Outlook (new)"),
            Some(("Outlook", "Office"))
        );
        assert_eq!(match_start_menu_shortcut("WordPad"), None);
        assert_eq!(match_start_menu_shortcut("Uninstall Slack"), None);
        assert_eq!(
            match_start_menu_shortcut("Visual Studio Code"),
            Some(("VS Code", "Sviluppo"))
        );
    }

    #[test]
    fn expands_windows_env_vars_safely_without_malformed_token_panics() {
        assert_eq!(expand_windows_env_vars("plain text"), "plain text");
        assert_eq!(expand_windows_env_vars("100% done"), "100% done");
        assert_eq!(expand_windows_env_vars("empty %% token"), "empty %% token");
        assert_eq!(
            expand_windows_env_vars(r"%__WDI_MISSING_ENV_VAR_999%\app.exe"),
            r"%__WDI_MISSING_ENV_VAR_999%\app.exe"
        );
        if let Some((key, val)) = std::env::vars().find(|(k, v)| {
            !k.is_empty()
                && !v.is_empty()
                && k.chars()
                    .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '(' | ')' | ' '))
        }) {
            let input = format!("%{key}%\\bin");
            assert_eq!(expand_windows_env_vars(&input), format!("{val}\\bin"));
        }
    }

    #[test]
    fn rejects_case_insensitive_unsafe_schemes_nulls_and_missing_paths() {
        assert!(validate_custom_launcher_target("HTTPS://example.org/docs").is_ok());
        assert!(validate_custom_launcher_target("JAVASCRIPT:alert(1)").is_err());
        assert!(validate_custom_launcher_target("VBScript:msgbox(1)").is_err());
        assert!(validate_custom_launcher_target("https://example.org\0bad").is_err());
        assert!(validate_custom_launcher_target("https://").is_err());
        assert!(
            validate_custom_launcher_target(r"C:\__wdi_nonexistent_folder__\tool.exe").is_err()
        );
    }

    #[test]
    fn infers_labels_for_urls_without_www_folders_and_extensionless_files() {
        assert_eq!(
            infer_label_from_path_with_kind("https://example.org/app", "url"),
            "example.org"
        );
        assert_eq!(
            infer_label_from_path_with_kind(r"C:\Work\Notes", "folder"),
            "Notes"
        );
        assert_eq!(
            infer_label_from_path_with_kind(r"C:\Work\Makefile", "file"),
            "Makefile"
        );
        assert_eq!(
            infer_label_from_path_with_kind(r"C:\Tools\script.bat", "app"),
            "script"
        );
    }

    #[test]
    fn recognizes_supported_photo_thumbnail_extensions() {
        for name in ["photo.jpg", "PHOTO.JPEG", "shot.PNG", "img.bmp", "pic.webp"] {
            assert!(is_thumbnail_image_path(Path::new(name)), "expected {name}");
        }
        for name in ["anim.gif", "logo.svg", "app.ico", "doc.pdf", "noext"] {
            assert!(
                !is_thumbnail_image_path(Path::new(name)),
                "unexpected {name}"
            );
        }
    }

    #[test]
    fn namespaces_icon_and_photo_thumbnail_cache_keys_with_mtime() {
        let icon_k = build_icon_cache_key(r"C:\Foto\Estate.JPG", false, 123, 456);
        let thumb_k1 = build_icon_cache_key(r"C:\Foto\Estate.JPG", true, 123, 456);
        let thumb_k2 = build_icon_cache_key(r"c:\foto\estate.jpg", true, 124, 456);
        assert_eq!(icon_k, r"icon:c:\foto\estate.jpg");
        assert_eq!(thumb_k1, r"thumb:c:\foto\estate.jpg:123:456");
        assert_ne!(icon_k, thumb_k1);
        assert_ne!(thumb_k1, thumb_k2);
    }

    #[test]
    fn encodes_opaque_photos_as_jpeg_and_transparent_images_as_png() {
        let mut opaque_buf = RgbaImage::new(80, 60);
        for px in opaque_buf.pixels_mut() {
            *px = image::Rgba([20, 140, 220, 255]);
        }
        let jpg_url = encode_photo_thumbnail_data_url(DynamicImage::ImageRgba8(opaque_buf))
            .expect("opaque thumbnail");
        assert!(jpg_url.starts_with("data:image/jpeg;base64,"));

        let mut alpha_buf = RgbaImage::new(40, 20);
        for (x, _y, px) in alpha_buf.enumerate_pixels_mut() {
            *px = if x < 10 {
                image::Rgba([0, 0, 0, 0])
            } else {
                image::Rgba([240, 90, 40, 255])
            };
        }
        let png_url = encode_photo_thumbnail_data_url(DynamicImage::ImageRgba8(alpha_buf))
            .expect("transparent thumbnail");
        assert!(png_url.starts_with("data:image/png;base64,"));

        assert!(encode_photo_thumbnail_data_url(DynamicImage::new_rgba8(0, 0)).is_none());
    }

    #[test]
    fn extracts_photo_thumbnail_from_valid_file_and_skips_corrupt_or_missing() {
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let pid = std::process::id();
        let valid_path = std::env::temp_dir().join(format!("wdi_thumb_ok_{pid}_{stamp}.png"));
        let corrupt_path = std::env::temp_dir().join(format!("wdi_thumb_bad_{pid}_{stamp}.jpg"));
        let missing_path = std::env::temp_dir().join(format!("wdi_thumb_miss_{pid}_{stamp}.png"));

        let mut rgb = image::RgbImage::new(32, 32);
        for px in rgb.pixels_mut() {
            *px = image::Rgb([14, 165, 233]);
        }
        DynamicImage::ImageRgb8(rgb)
            .save_with_format(&valid_path, ImageFormat::Png)
            .expect("save temp png");
        let _ = std::fs::write(&corrupt_path, b"not-a-valid-jpeg");

        let ok_url = try_extract_photo_thumbnail(&valid_path);
        assert!(ok_url.is_some_and(|u| u.starts_with("data:image/jpeg;base64,")));
        assert!(try_extract_photo_thumbnail(&corrupt_path).is_none());
        assert!(try_extract_photo_thumbnail(&missing_path).is_none());

        let _ = std::fs::remove_file(&valid_path);
        let _ = std::fs::remove_file(&corrupt_path);
    }
}
