use image::imageops::FilterType;
use image::ImageReader;
use serde::Serialize;
use std::ffi::{c_void, OsStr};
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};
use tauri::{AppHandle, Emitter, State};
use windows::core::PCWSTR;
use windows::Win32::System::Registry::{
    RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ, REG_DWORD,
    REG_SZ, REG_VALUE_TYPE,
};
use windows::Win32::UI::WindowsAndMessaging::{
    SystemParametersInfoW, SPI_GETDESKWALLPAPER, SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS,
};

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DesktopAccentPayload {
    pub wallpaper_accent: String,
    pub system_accent: String,
    pub palette: Vec<String>,
    pub source_label: String,
}

pub struct ThemeState {
    pub current: Arc<Mutex<DesktopAccentPayload>>,
}

fn to_wide_null(s: &str) -> Vec<u16> {
    OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
}

fn read_registry_string(subkey_str: &str, value_str: &str) -> Option<String> {
    let subkey = to_wide_null(subkey_str);
    let value_name = to_wide_null(value_str);
    let mut hkey = HKEY::default();

    unsafe {
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(subkey.as_ptr()),
            0,
            KEY_READ,
            &mut hkey,
        )
        .is_err()
        {
            return None;
        }

        let mut data_type = REG_VALUE_TYPE(0);
        let mut byte_len: u32 = 0;

        let ok = RegQueryValueExW(
            hkey,
            PCWSTR(value_name.as_ptr()),
            None,
            Some(&mut data_type),
            None,
            Some(&mut byte_len),
        )
        .is_ok();

        if !ok || byte_len == 0 || data_type != REG_SZ {
            let _ = RegCloseKey(hkey);
            return None;
        }

        let mut buf = vec![0u16; (byte_len as usize + 1) / 2];
        let ok2 = RegQueryValueExW(
            hkey,
            PCWSTR(value_name.as_ptr()),
            None,
            None,
            Some(buf.as_mut_ptr() as *mut u8),
            Some(&mut byte_len),
        )
        .is_ok();

        let _ = RegCloseKey(hkey);

        if !ok2 {
            return None;
        }

        let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        let s = String::from_utf16_lossy(&buf[..end]).trim().to_string();
        if s.is_empty() {
            None
        } else {
            Some(s)
        }
    }
}

fn read_registry_dword(subkey_str: &str, value_str: &str) -> Option<u32> {
    let subkey = to_wide_null(subkey_str);
    let value_name = to_wide_null(value_str);
    let mut hkey = HKEY::default();

    unsafe {
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(subkey.as_ptr()),
            0,
            KEY_READ,
            &mut hkey,
        )
        .is_err()
        {
            return None;
        }

        let mut data_type = REG_VALUE_TYPE(0);
        let mut val: u32 = 0;
        let mut byte_len: u32 = std::mem::size_of::<u32>() as u32;

        let ok = RegQueryValueExW(
            hkey,
            PCWSTR(value_name.as_ptr()),
            None,
            Some(&mut data_type),
            Some(&mut val as *mut u32 as *mut u8),
            Some(&mut byte_len),
        )
        .is_ok();

        let _ = RegCloseKey(hkey);

        if ok && data_type == REG_DWORD {
            Some(val)
        } else {
            None
        }
    }
}

fn read_windows_system_accent() -> String {
    // Windows DWM AccentColor e Explorer AccentColorMenu sono salvati in formato little-endian 0xAABBGGRR
    let raw = read_registry_dword(r"Software\Microsoft\Windows\DWM", "AccentColor").or_else(|| {
        read_registry_dword(
            r"Software\Microsoft\Windows\CurrentVersion\Explorer\Accent",
            "AccentColorMenu",
        )
    });

    if let Some(abgr) = raw {
        let r = (abgr & 0xFF) as u8;
        let g = ((abgr >> 8) & 0xFF) as u8;
        let b = ((abgr >> 16) & 0xFF) as u8;
        return format!("#{:02x}{:02x}{:02x}", r, g, b);
    }

    "#0ea5e9".to_string()
}

fn get_wallpaper_path() -> Option<PathBuf> {
    // 1. Win32 SystemParametersInfoW(SPI_GETDESKWALLPAPER)
    let mut buf = vec![0u16; 520];
    let ok = unsafe {
        SystemParametersInfoW(
            SPI_GETDESKWALLPAPER,
            buf.len() as u32,
            Some(buf.as_mut_ptr() as *mut c_void),
            SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
        )
        .is_ok()
    };

    if ok {
        let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        let path_str = String::from_utf16_lossy(&buf[..end]).trim().to_string();
        if !path_str.is_empty() {
            let p = PathBuf::from(&path_str);
            if p.exists() {
                return Some(p);
            }
        }
    }

    // 2. Fallback Registro Control Panel\Desktop\WallPaper
    if let Some(reg_path) = read_registry_string(r"Control Panel\Desktop", "WallPaper") {
        let p = PathBuf::from(&reg_path);
        if p.exists() {
            return Some(p);
        }
    }

    // 3. Fallback TranscodedWallpaper (usato da Windows Spotlight / Presentazione)
    if let Ok(appdata) = std::env::var("APPDATA") {
        let transcoded = Path::new(&appdata)
            .join("Microsoft")
            .join("Windows")
            .join("Themes")
            .join("TranscodedWallpaper");
        if transcoded.exists() {
            return Some(transcoded);
        }
    }

    None
}

fn read_solid_desktop_background_color() -> Option<String> {
    let raw = read_registry_string(r"Control Panel\Colors", "Background")?;
    let parts: Vec<u8> = raw
        .split_whitespace()
        .filter_map(|s| s.parse::<u8>().ok())
        .collect();
    if parts.len() >= 3 {
        Some(format!("#{:02x}{:02x}{:02x}", parts[0], parts[1], parts[2]))
    } else {
        None
    }
}

fn rgb_to_hsl(r: u8, g: u8, b: u8) -> (f64, f64, f64) {
    let rf = r as f64 / 255.0;
    let gf = g as f64 / 255.0;
    let bf = b as f64 / 255.0;

    let max = rf.max(gf).max(bf);
    let min = rf.min(gf).min(bf);
    let l = (max + min) / 2.0;

    if (max - min).abs() < 1e-6 {
        return (0.0, 0.0, l);
    }

    let d = max - min;
    let s = if l > 0.5 {
        d / (2.0 - max - min)
    } else {
        d / (max + min)
    };

    let h = if (max - rf).abs() < 1e-6 {
        ((gf - bf) / d + if gf < bf { 6.0 } else { 0.0 }) / 6.0
    } else if (max - gf).abs() < 1e-6 {
        ((bf - rf) / d + 2.0) / 6.0
    } else {
        ((rf - gf) / d + 4.0) / 6.0
    };

    (h, s, l)
}

fn hsl_to_rgb(h: f64, s: f64, l: f64) -> (u8, u8, u8) {
    if s <= 1e-6 {
        let v = (l * 255.0).round().clamp(0.0, 255.0) as u8;
        return (v, v, v);
    }

    let hue2rgb = |p: f64, q: f64, mut t: f64| -> f64 {
        if t < 0.0 {
            t += 1.0;
        }
        if t > 1.0 {
            t -= 1.0;
        }
        if t < 1.0 / 6.0 {
            return p + (q - p) * 6.0 * t;
        }
        if t < 0.5 {
            return q;
        }
        if t < 2.0 / 3.0 {
            return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
        }
        p
    };

    let q = if l < 0.5 {
        l * (1.0 + s)
    } else {
        l + s - l * s
    };
    let p = 2.0 * l - q;

    let r = (hue2rgb(p, q, h + 1.0 / 3.0) * 255.0)
        .round()
        .clamp(0.0, 255.0) as u8;
    let g = (hue2rgb(p, q, h) * 255.0).round().clamp(0.0, 255.0) as u8;
    let b = (hue2rgb(p, q, h - 1.0 / 3.0) * 255.0)
        .round()
        .clamp(0.0, 255.0) as u8;

    (r, g, b)
}

fn normalize_for_ui_accent(r: u8, g: u8, b: u8) -> String {
    let (h, s, l) = rgb_to_hsl(r, g, b);
    // Garantisce che il colore estratto dallo sfondo sia leggibile e brillante come accento UI
    let tuned_s = if s < 0.12 { s } else { s.clamp(0.45, 0.88) };
    let tuned_l = l.clamp(0.40, 0.62);
    let (nr, ng, nb) = hsl_to_rgb(h, tuned_s, tuned_l);
    format!("#{:02x}{:02x}{:02x}", nr, ng, nb)
}

fn extract_palette_from_image(path: &Path) -> Option<(String, Vec<String>)> {
    let reader = ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let dyn_img = reader.decode().ok()?;
    let small = dyn_img.resize_exact(48, 48, FilterType::Nearest).to_rgb8();

    const BINS: usize = 24;
    let mut bin_weight = [0.0f64; BINS];
    let mut bin_r = [0.0f64; BINS];
    let mut bin_g = [0.0f64; BINS];
    let mut bin_b = [0.0f64; BINS];

    let mut sum_r = 0.0f64;
    let mut sum_g = 0.0f64;
    let mut sum_b = 0.0f64;
    let mut count = 0.0f64;

    for pixel in small.pixels() {
        let [r, g, b] = pixel.0;
        sum_r += r as f64;
        sum_g += g as f64;
        sum_b += b as f64;
        count += 1.0;

        let (h, s, l) = rgb_to_hsl(r, g, b);
        if l < 0.12 || l > 0.92 || s < 0.14 {
            continue;
        }

        let lightness_factor = (1.0 - ((l - 0.52).abs() * 1.4)).max(0.15);
        let weight = s.powf(1.5) * lightness_factor;
        let bin = ((h * BINS as f64).floor() as usize) % BINS;

        bin_weight[bin] += weight;
        bin_r[bin] += (r as f64) * weight;
        bin_g[bin] += (g as f64) * weight;
        bin_b[bin] += (b as f64) * weight;
    }

    let mut ranked_bins: Vec<(usize, f64)> = bin_weight
        .iter()
        .copied()
        .enumerate()
        .filter(|(_, w)| *w > 0.0)
        .collect();
    ranked_bins.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

    if ranked_bins.is_empty() {
        if count > 0.0 {
            let avg_r = (sum_r / count).round() as u8;
            let avg_g = (sum_g / count).round() as u8;
            let avg_b = (sum_b / count).round() as u8;
            let hex = normalize_for_ui_accent(avg_r, avg_g, avg_b);
            return Some((hex.clone(), vec![hex]));
        }
        return None;
    }

    let mut chosen_bins: Vec<usize> = Vec::new();
    let mut palette: Vec<String> = Vec::new();

    for (bin, w) in &ranked_bins {
        let too_close = chosen_bins.iter().any(|&prev| {
            let diff = (*bin as isize - prev as isize).abs();
            let wrap_diff = diff.min(BINS as isize - diff);
            wrap_diff < 2
        });
        if too_close {
            continue;
        }

        let r = (bin_r[*bin] / *w).round().clamp(0.0, 255.0) as u8;
        let g = (bin_g[*bin] / *w).round().clamp(0.0, 255.0) as u8;
        let b = (bin_b[*bin] / *w).round().clamp(0.0, 255.0) as u8;

        chosen_bins.push(*bin);
        palette.push(normalize_for_ui_accent(r, g, b));
        if palette.len() >= 5 {
            break;
        }
    }

    let primary = palette.first()?.clone();
    Some((primary, palette))
}

fn compute_desktop_accent() -> DesktopAccentPayload {
    let system_accent = read_windows_system_accent();

    if let Some(wp_path) = get_wallpaper_path() {
        let file_label = wp_path
            .file_name()
            .and_then(|n| n.to_str())
            .map(|n| {
                if n.eq_ignore_ascii_case("TranscodedWallpaper") {
                    "Sfondo Windows (Spotlight/Tema)".to_string()
                } else {
                    format!("Sfondo desktop ({n})")
                }
            })
            .unwrap_or_else(|| "Sfondo desktop".to_string());

        if let Some((wallpaper_accent, palette)) = extract_palette_from_image(&wp_path) {
            return DesktopAccentPayload {
                wallpaper_accent,
                system_accent,
                palette,
                source_label: file_label,
            };
        }
    }

    if let Some(solid_bg) = read_solid_desktop_background_color() {
        return DesktopAccentPayload {
            wallpaper_accent: solid_bg.clone(),
            system_accent,
            palette: vec![solid_bg],
            source_label: "Sfondo desktop a tinta unita".to_string(),
        };
    }

    DesktopAccentPayload {
        wallpaper_accent: system_accent.clone(),
        system_accent: system_accent.clone(),
        palette: vec![system_accent],
        source_label: "Colore sistema Windows".to_string(),
    }
}

fn wallpaper_fingerprint() -> (Option<PathBuf>, Option<SystemTime>, String) {
    let path = get_wallpaper_path();
    let mtime = path
        .as_ref()
        .and_then(|p| std::fs::metadata(p).ok())
        .and_then(|m| m.modified().ok());
    let sys_acc = read_windows_system_accent();
    (path, mtime, sys_acc)
}

pub fn init_theme(app: AppHandle) -> ThemeState {
    let initial = compute_desktop_accent();
    let current = Arc::new(Mutex::new(initial));
    let current_clone = current.clone();

    std::thread::spawn(move || {
        let mut last_fp = wallpaper_fingerprint();

        loop {
            std::thread::sleep(Duration::from_secs(4));
            let fp = wallpaper_fingerprint();
            if fp != last_fp {
                last_fp = fp;
                let updated = compute_desktop_accent();
                let mut guard = current_clone.lock().unwrap();
                if *guard != updated {
                    *guard = updated.clone();
                    let _ = app.emit("theme:accent-update", &updated);
                }
            }
        }
    });

    ThemeState { current }
}

#[tauri::command]
pub fn get_desktop_accent_state(state: State<'_, ThemeState>) -> DesktopAccentPayload {
    state.current.lock().unwrap().clone()
}

#[tauri::command]
pub fn refresh_desktop_accent(
    app: AppHandle,
    state: State<'_, ThemeState>,
) -> DesktopAccentPayload {
    let updated = compute_desktop_accent();
    *state.current.lock().unwrap() = updated.clone();
    let _ = app.emit("theme:accent-update", &updated);
    updated
}
