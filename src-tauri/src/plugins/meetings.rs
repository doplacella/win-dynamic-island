use serde::Serialize;
use std::collections::HashSet;
use std::ffi::{c_void, OsStr};
use std::os::windows::ffi::OsStrExt;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};

use std::sync::atomic::AtomicU32;

static MEETINGS_LIVE_IN_ULTRA: AtomicBool = AtomicBool::new(true);
static MEETINGS_DETAILED_CONSUMERS: AtomicU32 = AtomicU32::new(0);

pub fn set_meetings_live_in_ultra(enabled: bool) {
    MEETINGS_LIVE_IN_ULTRA.store(enabled, Ordering::SeqCst);
}
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};
use windows::core::{w, HSTRING, PCWSTR};
use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{
    eCapture, eCommunications, eConsole, eMultimedia, IMMDeviceEnumerator, MMDeviceEnumerator,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
};
use windows::Win32::System::Registry::{
    RegCloseKey, RegEnumKeyExW, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
    REG_QWORD,
};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetWindowTextW, IsIconic, IsWindowVisible, SetForegroundWindow, ShowWindow,
    SW_RESTORE, SW_SHOWNORMAL,
};

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct MeetingsStatePayload {
    pub mic_in_use: bool,
    pub mic_apps: Vec<String>,
    pub camera_in_use: bool,
    pub camera_apps: Vec<String>,
    pub mic_available: bool,
    pub mic_muted: bool,
    pub mic_volume_percent: u32,
}

pub enum MeetingsCommand {
    ToggleMicMute,
    SetMicVolume(u32),
    RefreshNow,
}

pub struct MeetingsState {
    pub current: Arc<Mutex<MeetingsStatePayload>>,
    pub cmd_tx: Sender<MeetingsCommand>,
}

fn to_wide_null(s: &str) -> Vec<u16> {
    OsStr::new(s)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect()
}

fn prettify_consent_subkey(raw_key: &str) -> String {
    let clean = raw_key.replace('#', "\\");
    let stem = if clean.contains('\\') || clean.to_ascii_lowercase().ends_with(".exe") {
        Path::new(&clean)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or(&clean)
            .to_string()
    } else if let Some((pkg_prefix, _)) = clean.split_once('_') {
        // Es. "MSTeams_8wekyb3d8bbwe" o "5319275A.WhatsAppDesktop_cv1g1gvanyjgm"
        pkg_prefix
            .split('.')
            .next_back()
            .unwrap_or(pkg_prefix)
            .to_string()
    } else {
        clean
    };

    let lower = stem.trim().to_ascii_lowercase();
    match lower.as_str() {
        "zoom" | "zoom.us" | "cpthost" => "Zoom".to_string(),
        "teams" | "ms-teams" | "msteams" => "Microsoft Teams".to_string(),
        "chrome" => "Google Chrome".to_string(),
        "msedge" => "Microsoft Edge".to_string(),
        "firefox" => "Mozilla Firefox".to_string(),
        "brave" => "Brave".to_string(),
        "opera" => "Opera".to_string(),
        "discord" => "Discord".to_string(),
        "whatsapp" | "whatsappdesktop" => "WhatsApp".to_string(),
        "telegram" => "Telegram".to_string(),
        "obs64" | "obs32" => "OBS Studio".to_string(),
        "skype" | "skypeapp" => "Skype".to_string(),
        "webex" | "ptoneclk" | "ciscocollabhost" => "Cisco Webex".to_string(),
        _ => {
            let trimmed = stem.trim();
            let mut chars = trimmed.chars();
            match chars.next() {
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                None => "Applicazione".to_string(),
            }
        }
    }
}

unsafe fn read_reg_u64(hkey: HKEY, value_name: &str) -> Option<u64> {
    let wname = to_wide_null(value_name);
    let mut reg_type = REG_QWORD;
    let mut val: u64 = 0;
    let mut size = std::mem::size_of::<u64>() as u32;
    let res = RegQueryValueExW(
        hkey,
        PCWSTR(wname.as_ptr()),
        None,
        Some(&mut reg_type),
        Some(&mut val as *mut u64 as *mut u8),
        Some(&mut size),
    );
    if res.is_ok() && size == 8 {
        Some(val)
    } else {
        None
    }
}

unsafe fn check_subkey_in_use(parent: HKEY, subkey_name: &str) -> bool {
    let wsub = to_wide_null(subkey_name);
    let mut hsub = HKEY::default();
    if RegOpenKeyExW(parent, PCWSTR(wsub.as_ptr()), 0, KEY_READ, &mut hsub).is_err() {
        return false;
    }

    let start = read_reg_u64(hsub, "LastUsedTimeStart").unwrap_or(0);
    let stop = read_reg_u64(hsub, "LastUsedTimeStop").unwrap_or(1);
    let _ = RegCloseKey(hsub);

    start > 0 && stop == 0
}

unsafe fn scan_consent_store_branch(
    branch_path: &str,
    out_apps: &mut Vec<String>,
    seen: &mut HashSet<String>,
) {
    let wpath = to_wide_null(branch_path);
    let mut hkey = HKEY::default();
    if RegOpenKeyExW(
        HKEY_CURRENT_USER,
        PCWSTR(wpath.as_ptr()),
        0,
        KEY_READ,
        &mut hkey,
    )
    .is_err()
    {
        return;
    }

    let mut index = 0u32;
    let mut name_buf = [0u16; 512];

    loop {
        let mut name_len = name_buf.len() as u32;
        let enum_res = RegEnumKeyExW(
            hkey,
            index,
            windows::core::PWSTR(name_buf.as_mut_ptr()),
            &mut name_len,
            None,
            windows::core::PWSTR::null(),
            None,
            None,
        );
        if enum_res.is_err() {
            break;
        }
        index += 1;

        let sub_name = String::from_utf16_lossy(&name_buf[..name_len as usize]);
        if sub_name.eq_ignore_ascii_case("NonPackaged") {
            let nested = format!("{branch_path}\\NonPackaged");
            scan_consent_store_branch(&nested, out_apps, seen);
            continue;
        }

        if check_subkey_in_use(hkey, &sub_name) {
            let friendly = prettify_consent_subkey(&sub_name);
            if seen.insert(friendly.to_ascii_lowercase()) {
                out_apps.push(friendly);
            }
        }
    }

    let _ = RegCloseKey(hkey);
}

fn scan_active_capability_apps(capability: &str) -> Vec<String> {
    let base = format!(
        r"SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\{capability}"
    );
    let mut apps = Vec::new();
    let mut seen = HashSet::new();
    unsafe {
        scan_consent_store_branch(&base, &mut apps, &mut seen);
    }
    apps
}

unsafe fn get_default_capture_endpoint_cached(
    cached_enum: &mut Option<IMMDeviceEnumerator>,
) -> windows::core::Result<IAudioEndpointVolume> {
    if cached_enum.is_none() {
        *cached_enum = Some(CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?);
    }
    let enumerator = cached_enum.as_ref().unwrap();
    let device = enumerator
        .GetDefaultAudioEndpoint(eCapture, eCommunications)
        .or_else(|_| enumerator.GetDefaultAudioEndpoint(eCapture, eMultimedia))
        .or_else(|_| enumerator.GetDefaultAudioEndpoint(eCapture, eConsole));
    let device = match device {
        Ok(d) => d,
        Err(err) => {
            *cached_enum = None;
            return Err(err);
        }
    };
    match device.Activate(CLSCTX_ALL, None) {
        Ok(ep) => Ok(ep),
        Err(err) => {
            *cached_enum = None;
            Err(err)
        }
    }
}

unsafe fn read_meetings_payload(
    cached_enum: &mut Option<IMMDeviceEnumerator>,
) -> MeetingsStatePayload {
    let mic_apps = scan_active_capability_apps("microphone");
    let camera_apps = scan_active_capability_apps("webcam");

    let (mic_available, mic_muted, mic_volume_percent) =
        if let Ok(ep) = get_default_capture_endpoint_cached(cached_enum) {
            let muted = ep.GetMute().ok().map(|b| b.as_bool()).unwrap_or(false);
            let scalar = ep.GetMasterVolumeLevelScalar().unwrap_or(1.0);
            let pct = (scalar.clamp(0.0, 1.0) * 100.0).round() as u32;
            (true, muted, pct)
        } else {
            (false, false, 100)
        };

    MeetingsStatePayload {
        mic_in_use: !mic_apps.is_empty(),
        mic_apps,
        camera_in_use: !camera_apps.is_empty(),
        camera_apps,
        mic_available,
        mic_muted,
        mic_volume_percent,
    }
}

pub fn init_meetings(app: AppHandle) -> MeetingsState {
    let current = Arc::new(Mutex::new(MeetingsStatePayload::default()));
    let current_clone = current.clone();
    let (cmd_tx, cmd_rx) = mpsc::channel::<MeetingsCommand>();

    std::thread::spawn(move || unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let mut cached_enum: Option<IMMDeviceEnumerator> = None;
        let mut last_poll = Instant::now() - Duration::from_secs(10);

        loop {
            let paused = crate::is_widgets_paused();
            if paused && !MEETINGS_LIVE_IN_ULTRA.load(Ordering::SeqCst) {
                std::thread::sleep(Duration::from_millis(700));
                continue;
            }

            let detailed = MEETINGS_DETAILED_CONSUMERS.load(Ordering::SeqCst) > 0;
            let wait_ms = if paused {
                350
            } else if detailed {
                120
            } else {
                250
            };
            if let Ok(cmd) = cmd_rx.recv_timeout(Duration::from_millis(wait_ms)) {
                match cmd {
                    MeetingsCommand::ToggleMicMute => {
                        if let Ok(ep) = get_default_capture_endpoint_cached(&mut cached_enum) {
                            if let Ok(muted) = ep.GetMute() {
                                let _ = ep.SetMute(!muted.as_bool(), std::ptr::null());
                            }
                        }
                    }
                    MeetingsCommand::SetMicVolume(percent) => {
                        if let Ok(ep) = get_default_capture_endpoint_cached(&mut cached_enum) {
                            let clamped = percent.min(100);
                            let scalar = (clamped as f32) / 100.0;
                            let _ = ep.SetMasterVolumeLevelScalar(scalar, std::ptr::null());
                            if clamped > 0 {
                                let _ = ep.SetMute(false, std::ptr::null());
                            }
                        }
                    }
                    MeetingsCommand::RefreshNow => {}
                }
                last_poll = Instant::now() - Duration::from_secs(10);
            }

            let poll_every = if paused {
                Duration::from_millis(3000)
            } else if detailed {
                Duration::from_millis(1000)
            } else {
                Duration::from_millis(2000)
            };
            if last_poll.elapsed() >= poll_every {
                last_poll = Instant::now();
                let next_payload = read_meetings_payload(&mut cached_enum);
                let mut guard = current_clone.lock().unwrap();
                if *guard != next_payload {
                    *guard = next_payload.clone();
                    let _ = app.emit("meetings:update", &next_payload);
                }
            }
        }

        #[allow(unreachable_code)]
        CoUninitialize();
    });

    MeetingsState { current, cmd_tx }
}

struct WindowSearchCtx {
    keywords: &'static [&'static str],
    found_hwnd: Option<isize>,
}

unsafe extern "system" fn find_meeting_window_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
    if lparam.0 == 0 {
        return BOOL(0);
    }
    let ctx = &mut *(lparam.0 as *mut WindowSearchCtx);
    if !IsWindowVisible(hwnd).as_bool() {
        return BOOL(1);
    }

    let mut buf = [0u16; 256];
    let len = GetWindowTextW(hwnd, &mut buf) as usize;
    if len == 0 {
        return BOOL(1);
    }

    let title = String::from_utf16_lossy(&buf[..len]).to_ascii_lowercase();
    for kw in ctx.keywords {
        if title.contains(kw) {
            ctx.found_hwnd = Some(hwnd.0 as isize);
            return BOOL(0);
        }
    }

    BOOL(1)
}

fn focus_window_by_keywords(keywords: &'static [&'static str]) -> bool {
    let mut ctx = WindowSearchCtx {
        keywords,
        found_hwnd: None,
    };
    let ptr = &mut ctx as *mut WindowSearchCtx as isize;
    unsafe {
        let _ = EnumWindows(Some(find_meeting_window_proc), LPARAM(ptr));
        if let Some(hwnd_raw) = ctx.found_hwnd {
            let hwnd = HWND(hwnd_raw as *mut c_void);
            if IsIconic(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_RESTORE);
            }
            let _ = SetForegroundWindow(hwnd);
            return true;
        }
    }
    false
}

#[tauri::command]
pub fn set_meetings_detailed_active(active: bool) {
    if active {
        MEETINGS_DETAILED_CONSUMERS.fetch_add(1, Ordering::SeqCst);
    } else {
        let _ = MEETINGS_DETAILED_CONSUMERS.try_update(Ordering::SeqCst, Ordering::SeqCst, |v| {
            Some(v.saturating_sub(1))
        });
    }
}

#[tauri::command]
pub fn get_meetings_state(state: State<'_, MeetingsState>) -> MeetingsStatePayload {
    state.current.lock().unwrap().clone()
}

#[tauri::command]
pub fn refresh_meetings_state(state: State<'_, MeetingsState>) {
    let _ = state.cmd_tx.send(MeetingsCommand::RefreshNow);
}

#[tauri::command]
pub fn toggle_microphone_mute(state: State<'_, MeetingsState>) {
    let _ = state.cmd_tx.send(MeetingsCommand::ToggleMicMute);
}

#[tauri::command]
pub fn set_microphone_volume(percent: u32, state: State<'_, MeetingsState>) {
    let _ = state.cmd_tx.send(MeetingsCommand::SetMicVolume(percent));
}

#[tauri::command]
pub fn launch_meeting_platform(platform: String, custom_url: Option<String>) {
    if let Some(url) = custom_url.filter(|u| u.starts_with("https://") || u.starts_with("http://"))
    {
        let wide = HSTRING::from(url);
        unsafe {
            ShellExecuteW(None, w!("open"), &wide, None, None, SW_SHOWNORMAL);
        }
        return;
    }

    match platform.as_str() {
        "zoom" => {
            if focus_window_by_keywords(&["zoom workplace", "zoom meeting", "zoom"]) {
                return;
            }
            unsafe {
                let res = ShellExecuteW(
                    None,
                    w!("open"),
                    w!("zoommtg://"),
                    None,
                    None,
                    SW_SHOWNORMAL,
                );
                if (res.0 as isize) <= 32 {
                    ShellExecuteW(
                        None,
                        w!("open"),
                        w!("https://zoom.us/join"),
                        None,
                        None,
                        SW_SHOWNORMAL,
                    );
                }
            }
        }
        "teams" => {
            if focus_window_by_keywords(&["microsoft teams"]) {
                return;
            }
            unsafe {
                let res = ShellExecuteW(
                    None,
                    w!("open"),
                    w!("msteams://"),
                    None,
                    None,
                    SW_SHOWNORMAL,
                );
                if (res.0 as isize) <= 32 {
                    ShellExecuteW(
                        None,
                        w!("open"),
                        w!("https://teams.microsoft.com"),
                        None,
                        None,
                        SW_SHOWNORMAL,
                    );
                }
            }
        }
        "meet" => unsafe {
            ShellExecuteW(
                None,
                w!("open"),
                w!("https://meet.google.com/new"),
                None,
                None,
                SW_SHOWNORMAL,
            );
        },
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prettifies_desktop_paths_and_uwp_package_consent_keys() {
        assert_eq!(
            prettify_consent_subkey(r"C:#Program Files#Zoom#bin#Zoom.exe"),
            "Zoom"
        );
        assert_eq!(
            prettify_consent_subkey("MSTeams_8wekyb3d8bbwe"),
            "Microsoft Teams"
        );
        assert_eq!(
            prettify_consent_subkey("5319275A.WhatsAppDesktop_cv1g1gvanyjgm"),
            "WhatsApp"
        );
        assert_eq!(prettify_consent_subkey(r"C:\Tools\obs64.exe"), "OBS Studio");
        assert_eq!(prettify_consent_subkey("msedge"), "Microsoft Edge");
        assert_eq!(prettify_consent_subkey("ptoneclk"), "Cisco Webex");
    }

    #[test]
    fn capitalizes_unknown_app_names_with_safe_empty_fallback() {
        assert_eq!(prettify_consent_subkey("audacity"), "Audacity");
        assert_eq!(prettify_consent_subkey("   "), "Applicazione");
    }
}
