mod autostart;
mod hit_test;
mod hotkeys;
mod plugins;
mod tray;

use autostart::{is_autostart_enabled, set_autostart_enabled};
use hit_test::{
    set_hide_in_fullscreen, spawn_cursor_hit_tester, LogicalRect, SharedHitBox,
    SharedWindowTransform, WindowTransform,
};
use hotkeys::{
    get_hotkey_bindings, is_hotkeys_enabled, set_hotkey_bindings, set_hotkeys_enabled,
    spawn_global_hotkeys, HotkeyBindings,
};
use plugins::battery::{
    get_battery_state, init_battery, restore_neutral_gamma, set_monitor_brightness,
    set_power_profile,
};
use plugins::clipboard::{
    clear_clipboard_history, delete_clipboard_item, get_clipboard_state, init_clipboard,
    paste_clipboard_item, set_clipboard_max_items, set_clipboard_tracking,
    toggle_pin_clipboard_item,
};
use plugins::dropshelf::{
    add_files_to_drop_shelf, append_paths_internal, clear_drop_shelf,
    copy_drop_shelf_to_clipboard, get_drop_shelf_state, init_dropshelf, open_drop_shelf_item,
    pick_files_for_drop_shelf, remove_drop_shelf_item, reveal_drop_shelf_item,
    zip_drop_shelf_items,
};
use plugins::meetings::{
    get_meetings_state, init_meetings, launch_meeting_platform, refresh_meetings_state,
    set_microphone_volume, toggle_microphone_mute,
};
use plugins::google::{
    create_google_calendar_event, get_google_state, google_logout, init_google, open_browser_url,
    refresh_google, save_google_credentials, set_google_shared_drive_filter, start_google_oauth,
};
use plugins::network::{
    get_network_state, init_network, reset_network_session, set_network_ping_target,
};
use plugins::notes::{
    add_note_item, clear_completed_notes, delete_note_item, get_notes_state, init_notes,
    toggle_note_done, toggle_note_pin,
};
use plugins::quickactions::{
    empty_system_recycle_bin, get_quickactions_state, init_quickactions, refresh_quickactions,
    toggle_bluetooth_radio, trigger_quick_system_action,
};
use plugins::recent_files::{
    get_recent_files_state, init_recent_files, open_recent_file, open_recent_file_location,
    open_windows_recent_folder, refresh_recent_files,
};
use plugins::screenshot::{
    copy_screenshot_to_clipboard, get_screenshot_state, init_screenshot, open_screenshot_file,
    open_screenshots_folder, refresh_screenshots, set_screenshot_folder,
    trigger_screenshot_capture,
};
use plugins::smtc::{
    get_detected_media_apps, get_media_lyrics, get_media_state, init_smtc, media_next_track,
    media_prev_track, media_seek_ms, media_toggle_play_pause, retry_media_lyrics,
    scan_media_apps, set_media_app_enabled,
};
use plugins::sysmon::{
    get_sysmon_state, init_sysmon, kill_process, set_sysmon_detailed_active,
};
use plugins::volume::{
    get_volume_spectrum, get_volume_state, init_volume, set_app_audio_volume,
    set_audio_output_device, set_volume_level, set_volume_spectrum_active, toggle_app_audio_mute,
    toggle_volume_mute,
};
use plugins::weather::{get_weather_state, init_weather, refresh_weather, set_weather_city};
use plugins::whatsapp::{
    get_whatsapp_state, init_whatsapp, open_whatsapp_app, refresh_whatsapp, whatsapp_clear_all,
    whatsapp_mark_all_read, whatsapp_mark_read,
};
use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use serde::{Deserialize, Serialize};
use std::ffi::c_void;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicI32, AtomicIsize, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{
    AppHandle, DragDropEvent, Emitter, LogicalSize, Manager, Monitor, PhysicalPosition,
    PhysicalSize, RunEvent, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tray::setup_system_tray;
use std::sync::OnceLock;
use std::time::Instant;
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, WPARAM};
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromPoint, MONITORINFO, MONITOR_DEFAULTTONEAREST,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
use windows::Win32::UI::WindowsAndMessaging::{
    CallWindowProcW, DefWindowProcW, GetCursorPos, GetWindowLongPtrW, SetWindowLongPtrW,
    SetWindowPos, GWLP_WNDPROC, GWL_STYLE, HWND_TOPMOST, SWP_FRAMECHANGED, SWP_NOACTIVATE,
    SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, WINDOWPOS, WM_NCCALCSIZE, WM_WINDOWPOSCHANGING,
    WNDPROC, WS_BORDER, WS_CAPTION, WS_CLIPCHILDREN, WS_CLIPSIBLINGS, WS_DLGFRAME,
    WS_MAXIMIZEBOX, WS_MINIMIZEBOX, WS_POPUP, WS_SYSMENU, WS_THICKFRAME, WS_VISIBLE,
};

const CANVAS_WIDTH_LOGICAL: f64 = 960.0;
const CANVAS_HEIGHT_LOGICAL: f64 = 560.0;

static LOCK_ACTIVE: AtomicBool = AtomicBool::new(false);
static LOCKED_X: AtomicI32 = AtomicI32::new(0);
static LOCKED_Y: AtomicI32 = AtomicI32::new(0);
static PREV_WNDPROC: AtomicIsize = AtomicIsize::new(0);
static WIDGETS_PAUSED: AtomicBool = AtomicBool::new(false);

static PENDING_DOCK_HOVER: OnceLock<Mutex<Option<(String, f64)>>> = OnceLock::new();
static LAST_DOCK_EMIT: OnceLock<Mutex<Instant>> = OnceLock::new();

fn pending_dock_mutex() -> &'static Mutex<Option<(String, f64)>> {
    PENDING_DOCK_HOVER.get_or_init(|| Mutex::new(None))
}

fn last_dock_emit_mutex() -> &'static Mutex<Instant> {
    LAST_DOCK_EMIT.get_or_init(|| Mutex::new(Instant::now()))
}

pub fn take_pending_dock_hover() -> Option<(String, f64)> {
    pending_dock_mutex().lock().unwrap().take()
}

pub fn is_widgets_paused() -> bool {
    WIDGETS_PAUSED.load(Ordering::SeqCst)
}

pub fn set_widgets_paused_state(app: &AppHandle, enabled: bool) {
    WIDGETS_PAUSED.store(enabled, Ordering::SeqCst);
    let _ = app.emit("system:ultra-compact", enabled);
    if let Some(state) = app.try_state::<AppState>() {
        if let Ok(payload) = get_system_settings(app.clone(), state) {
            let _ = app.emit("system:settings", &payload);
        }
    }
}

unsafe extern "system" fn top_dock_wndproc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    if msg == WM_NCCALCSIZE && wparam.0 != 0 {
        return LRESULT(0);
    }

    if msg == WM_WINDOWPOSCHANGING && LOCK_ACTIVE.load(Ordering::SeqCst) {
        let wp = lparam.0 as *mut WINDOWPOS;
        if !wp.is_null() {
            (*wp).x = LOCKED_X.load(Ordering::SeqCst);
            (*wp).y = LOCKED_Y.load(Ordering::SeqCst);
            (*wp).flags &= !SWP_NOMOVE;
        }
    }

    let prev = PREV_WNDPROC.load(Ordering::SeqCst);
    if prev != 0 {
        let proc: WNDPROC = std::mem::transmute(prev);
        CallWindowProcW(proc, hwnd, msg, wparam, lparam)
    } else {
        DefWindowProcW(hwnd, msg, wparam, lparam)
    }
}

fn install_top_dock_hook(hwnd_raw: isize) {
    if hwnd_raw == 0 {
        return;
    }
    let hwnd = HWND(hwnd_raw as *mut c_void);
    unsafe {
        let current_style = GetWindowLongPtrW(hwnd, GWL_STYLE) as u32;
        let strip_mask = (WS_CAPTION
            | WS_THICKFRAME
            | WS_MINIMIZEBOX
            | WS_MAXIMIZEBOX
            | WS_SYSMENU
            | WS_BORDER
            | WS_DLGFRAME)
            .0;
        let new_style = (current_style & !strip_mask)
            | (WS_POPUP | WS_VISIBLE | WS_CLIPCHILDREN | WS_CLIPSIBLINGS).0;
        SetWindowLongPtrW(hwnd, GWL_STYLE, new_style as isize);

        if PREV_WNDPROC.load(Ordering::SeqCst) == 0 {
            let prev = SetWindowLongPtrW(hwnd, GWLP_WNDPROC, top_dock_wndproc as *const () as isize);
            PREV_WNDPROC.store(prev, Ordering::SeqCst);
        }

        let _ = SetWindowPos(
            hwnd,
            HWND_TOPMOST,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        );
    }
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DetachedWidgetConfig {
    pub plugin_id: String,
    pub x_px: i32,
    pub y_px: i32,
    #[serde(default = "default_true")]
    pub always_on_top: bool,
    #[serde(default)]
    pub collapsed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PersistedSettings {
    preferred_monitor_id: Option<String>,
    #[serde(default)]
    start_in_ultra_compact: bool,
    #[serde(default = "default_true")]
    hide_in_fullscreen: bool,
    #[serde(default = "default_true")]
    global_hotkeys_enabled: bool,
    #[serde(default)]
    hotkey_bindings: HotkeyBindings,
    #[serde(default)]
    detached_widgets: Vec<DetachedWidgetConfig>,
}

impl Default for PersistedSettings {
    fn default() -> Self {
        Self {
            preferred_monitor_id: None,
            start_in_ultra_compact: false,
            hide_in_fullscreen: true,
            global_hotkeys_enabled: true,
            hotkey_bindings: HotkeyBindings::default(),
            detached_widgets: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorItem {
    pub id: String,
    pub label: String,
    pub is_primary: bool,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemSettingsPayload {
    pub autostart: bool,
    pub start_in_ultra_compact: bool,
    pub ultra_compact_active: bool,
    pub hide_in_fullscreen: bool,
    pub global_hotkeys_enabled: bool,
    pub hotkey_bindings: HotkeyBindings,
    pub active_monitor_id: String,
    pub monitors: Vec<MonitorItem>,
}

struct AppState {
    hit_box: SharedHitBox,
    transform: SharedWindowTransform,
    settings: Mutex<PersistedSettings>,
    settings_path: PathBuf,
}

fn persist_settings_to_disk(state: &AppState, settings: &PersistedSettings) {
    if let Ok(json) = serde_json::to_string_pretty(settings) {
        let _ = fs::write(&state.settings_path, json);
    }
}

fn monitor_identifier(m: &Monitor, index: usize) -> String {
    m.name()
        .cloned()
        .unwrap_or_else(|| format!("monitor-{index}"))
}

fn list_monitors(window: &WebviewWindow) -> Vec<(String, Monitor, bool)> {
    let primary_name = window
        .primary_monitor()
        .ok()
        .flatten()
        .and_then(|m| m.name().cloned());

    window
        .available_monitors()
        .unwrap_or_default()
        .into_iter()
        .enumerate()
        .map(|(idx, mon)| {
            let id = monitor_identifier(&mon, idx);
            let is_primary = match (&primary_name, mon.name()) {
                (Some(p), Some(n)) => p == n,
                _ => mon.position().x == 0 && mon.position().y == 0,
            };
            (id, mon, is_primary)
        })
        .collect()
}

fn build_system_payload(
    monitors_list: &[(String, Monitor, bool)],
    active_id: String,
    persisted: &PersistedSettings,
) -> SystemSettingsPayload {
    let items: Vec<MonitorItem> = monitors_list
        .iter()
        .enumerate()
        .map(|(idx, (id, mon, is_prim))| {
            let sz = mon.size();
            MonitorItem {
                id: id.clone(),
                label: if *is_prim {
                    format!("Schermo {} ({}×{}) · Principale", idx + 1, sz.width, sz.height)
                } else {
                    format!("Schermo {} ({}×{})", idx + 1, sz.width, sz.height)
                },
                is_primary: *is_prim,
                width: sz.width,
                height: sz.height,
            }
        })
        .collect();

    SystemSettingsPayload {
        autostart: is_autostart_enabled(),
        start_in_ultra_compact: persisted.start_in_ultra_compact,
        ultra_compact_active: is_widgets_paused(),
        hide_in_fullscreen: persisted.hide_in_fullscreen,
        global_hotkeys_enabled: is_hotkeys_enabled(),
        hotkey_bindings: get_hotkey_bindings(),
        active_monitor_id: active_id,
        monitors: items,
    }
}

fn apply_monitor_layout(
    window: &WebviewWindow,
    state: &AppState,
    preferred_id: Option<&str>,
) -> Result<SystemSettingsPayload, String> {
    let monitors_list = list_monitors(window);
    if monitors_list.is_empty() {
        return Err("Nessun monitor disponibile".to_string());
    }

    let selected_idx = preferred_id
        .and_then(|target| monitors_list.iter().position(|(id, _, _)| id == target))
        .or_else(|| monitors_list.iter().position(|(_, _, prim)| *prim))
        .unwrap_or(0);

    let (active_id, target_mon, _) = &monitors_list[selected_idx];
    let scale_factor = target_mon.scale_factor();
    let mon_pos = target_mon.position();
    let mon_size = target_mon.size();

    let canvas_width_px = (CANVAS_WIDTH_LOGICAL * scale_factor).round() as i32;
    let canvas_height_px = (CANVAS_HEIGHT_LOGICAL * scale_factor).round() as i32;

    let win_x_px = mon_pos.x + ((mon_size.width as i32) - canvas_width_px) / 2;
    let win_y_px = mon_pos.y;

    LOCKED_X.store(win_x_px, Ordering::SeqCst);
    LOCKED_Y.store(win_y_px, Ordering::SeqCst);
    LOCK_ACTIVE.store(true, Ordering::SeqCst);

    let mut hwnd_raw: isize = 0;
    if let Ok(handle) = window.window_handle() {
        if let RawWindowHandle::Win32(win32_handle) = handle.as_raw() {
            hwnd_raw = win32_handle.hwnd.get();
            install_top_dock_hook(hwnd_raw);
        }
    }

    let _ = window.set_size(PhysicalSize::new(
        canvas_width_px as u32,
        canvas_height_px as u32,
    ));
    let _ = window.set_position(PhysicalPosition::new(win_x_px, win_y_px));

    if hwnd_raw != 0 {
        unsafe {
            let _ = SetWindowPos(
                HWND(hwnd_raw as *mut c_void),
                HWND_TOPMOST,
                win_x_px,
                win_y_px,
                canvas_width_px,
                canvas_height_px,
                SWP_NOACTIVATE | SWP_FRAMECHANGED,
            );
        }
    }

    if let Ok(mut tf) = state.transform.lock() {
        *tf = WindowTransform {
            hwnd_raw,
            origin_x_px: win_x_px,
            origin_y_px: win_y_px,
            scale_factor,
        };
    }

    let persisted = state.settings.lock().unwrap().clone();
    Ok(build_system_payload(
        &monitors_list,
        active_id.clone(),
        &persisted,
    ))
}

#[tauri::command]
fn get_system_settings(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<SystemSettingsPayload, String> {
    let main_win = app
        .get_webview_window("main")
        .ok_or_else(|| "Finestra principale non trovata".to_string())?;
    let persisted = state.settings.lock().unwrap().clone();
    let monitors_list = list_monitors(&main_win);
    let active_id = persisted
        .preferred_monitor_id
        .as_ref()
        .and_then(|target| {
            monitors_list
                .iter()
                .find(|(id, _, _)| id == target)
                .map(|(id, _, _)| id.clone())
        })
        .or_else(|| {
            monitors_list
                .iter()
                .find(|(_, _, prim)| *prim)
                .map(|(id, _, _)| id.clone())
        })
        .unwrap_or_default();

    Ok(build_system_payload(
        &monitors_list,
        active_id,
        &persisted,
    ))
}

#[tauri::command]
fn toggle_autostart(
    enabled: bool,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<SystemSettingsPayload, String> {
    set_autostart_enabled(enabled)?;
    let payload = get_system_settings(app.clone(), state)?;
    let _ = app.emit("system:settings", &payload);
    Ok(payload)
}

#[tauri::command]
fn set_start_in_ultra_compact(
    enabled: bool,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<SystemSettingsPayload, String> {
    {
        let mut settings = state.settings.lock().unwrap();
        settings.start_in_ultra_compact = enabled;
        persist_settings_to_disk(&state, &settings);
    }
    let payload = get_system_settings(app.clone(), state)?;
    let _ = app.emit("system:settings", &payload);
    Ok(payload)
}

#[tauri::command]
fn set_ultra_compact_mode(
    enabled: bool,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<SystemSettingsPayload, String> {
    WIDGETS_PAUSED.store(enabled, Ordering::SeqCst);
    let _ = app.emit("system:ultra-compact", enabled);
    let payload = get_system_settings(app.clone(), state)?;
    let _ = app.emit("system:settings", &payload);
    Ok(payload)
}

#[tauri::command]
fn set_hide_in_fullscreen_mode(
    enabled: bool,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<SystemSettingsPayload, String> {
    set_hide_in_fullscreen(enabled);
    {
        let mut settings = state.settings.lock().unwrap();
        settings.hide_in_fullscreen = enabled;
        persist_settings_to_disk(&state, &settings);
    }
    let payload = get_system_settings(app.clone(), state)?;
    let _ = app.emit("system:settings", &payload);
    Ok(payload)
}

#[tauri::command]
fn set_global_hotkeys_mode(
    enabled: bool,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<SystemSettingsPayload, String> {
    set_hotkeys_enabled(enabled);
    {
        let mut settings = state.settings.lock().unwrap();
        settings.global_hotkeys_enabled = enabled;
        persist_settings_to_disk(&state, &settings);
    }
    let payload = get_system_settings(app.clone(), state)?;
    let _ = app.emit("system:settings", &payload);
    Ok(payload)
}

#[tauri::command]
fn update_hotkey_bindings(
    bindings: HotkeyBindings,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<SystemSettingsPayload, String> {
    set_hotkey_bindings(bindings.clone());
    {
        let mut settings = state.settings.lock().unwrap();
        settings.hotkey_bindings = bindings;
        persist_settings_to_disk(&state, &settings);
    }
    let payload = get_system_settings(app.clone(), state)?;
    let _ = app.emit("system:settings", &payload);
    Ok(payload)
}

#[tauri::command]
fn set_target_monitor(
    monitor_id: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<SystemSettingsPayload, String> {
    let main_win = app
        .get_webview_window("main")
        .ok_or_else(|| "Finestra principale non trovata".to_string())?;
    {
        let mut settings = state.settings.lock().unwrap();
        settings.preferred_monitor_id = Some(monitor_id.clone());
        persist_settings_to_disk(&state, &settings);
    }

    let payload = apply_monitor_layout(&main_win, &state, Some(&monitor_id))?;
    let _ = app.emit("system:settings", &payload);
    Ok(payload)
}

pub fn show_settings_window(section: Option<String>, app: &AppHandle) -> Result<(), String> {
    let target_section = section.unwrap_or_else(|| "bar".to_string());

    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        let _ = app.emit("settings:select-section", &target_section);
        return Ok(());
    }

    let url = WebviewUrl::App(format!("index.html?window=settings&section={target_section}").into());
    let win = WebviewWindowBuilder::new(app, "settings", url)
        .title("Impostazioni · Dynamic Island")
        .inner_size(790.0, 570.0)
        .min_inner_size(660.0, 460.0)
        .resizable(true)
        .decorations(true)
        .center()
        .build()
        .map_err(|e| format!("Impossibile aprire la finestra impostazioni: {e}"))?;

    let _ = win.show();
    let _ = win.set_focus();
    let _ = app.emit("settings:select-section", &target_section);
    Ok(())
}

#[tauri::command]
fn open_settings_window(section: Option<String>, app: AppHandle) -> Result<(), String> {
    show_settings_window(section, &app)
}

fn detached_widget_logical_size(plugin_id: &str) -> (f64, f64) {
    match plugin_id {
        "spotlight" => (460.0, 336.0),
        "media" => (476.0, 234.0),
        "volume" => (360.0, 348.0),
        "meetings" => (420.0, 292.0),
        "calendar" => (470.0, 332.0),
        "drive" => (480.0, 286.0),
        "dropshelf" => (420.0, 304.0),
        "whatsapp" => (420.0, 304.0),
        "screenshot" => (380.0, 286.0),
        "clipboard" => (380.0, 306.0),
        "notes" => (370.0, 306.0),
        "weather" => (460.0, 292.0),
        "pomodoro" => (350.0, 246.0),
        "network" => (360.0, 266.0),
        "battery" => (360.0, 302.0),
        "quickactions" => (380.0, 256.0),
        "sysmon" => (370.0, 336.0),
        _ => (380.0, 280.0),
    }
}

fn detached_widget_title(plugin_id: &str) -> &'static str {
    match plugin_id {
        "spotlight" => "Ricerca Spotlight",
        "media" => "Media Control",
        "volume" => "Controlli Volume",
        "meetings" => "Riunioni & Privacy",
        "calendar" => "Google Calendar",
        "drive" => "File Recenti & Drive",
        "dropshelf" => "Area di Appoggio File",
        "whatsapp" => "Notifiche WhatsApp",
        "screenshot" => "Screenshot",
        "clipboard" => "Cronologia Appunti",
        "notes" => "Note Rapide / To-Do",
        "weather" => "Meteo Locale",
        "pomodoro" => "Timer Pomodoro",
        "network" => "Rete & Velocità Live",
        "battery" => "Batteria & Energia",
        "quickactions" => "Azioni Rapide",
        "sysmon" => "Monitoraggio CPU/RAM",
        _ => "Widget Dynamic Island",
    }
}

fn clamp_widget_position_to_work_area(
    desired_x_px: i32,
    desired_y_px: i32,
    win_w_px: i32,
    win_h_px: i32,
) -> (i32, i32) {
    unsafe {
        let mon = MonitorFromPoint(
            POINT {
                x: desired_x_px + win_w_px / 2,
                y: desired_y_px + 20,
            },
            MONITOR_DEFAULTTONEAREST,
        );
        let mut info = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if GetMonitorInfoW(mon, &mut info).as_bool() {
            let wa = info.rcWork;
            let min_x = wa.left + 8;
            let max_x = (wa.right - win_w_px - 8).max(min_x);
            let min_y = wa.top + 46;
            let max_y = (wa.bottom - win_h_px - 8).max(min_y);
            return (
                desired_x_px.clamp(min_x, max_x),
                desired_y_px.clamp(min_y, max_y),
            );
        }
    }
    (desired_x_px.max(12), desired_y_px.max(52))
}

fn spawn_or_focus_detached_widget(
    app: &AppHandle,
    plugin_id: &str,
    pos_px: Option<(i32, i32)>,
    always_on_top: bool,
    collapsed: bool,
) -> Result<(i32, i32), String> {
    let label = format!("widget-{plugin_id}");
    let (log_w, full_log_h) = detached_widget_logical_size(plugin_id);
    let log_h = if collapsed { 32.0 } else { full_log_h };

    if let Some(existing) = app.get_webview_window(&label) {
        let _ = existing.unminimize();
        let _ = existing.set_always_on_top(always_on_top);
        if let Some((x, y)) = pos_px {
            let scale = existing.scale_factor().unwrap_or(1.0);
            let (cx, cy) = clamp_widget_position_to_work_area(
                x,
                y,
                (log_w * scale).round() as i32,
                (log_h * scale).round() as i32,
            );
            let _ = existing.set_position(PhysicalPosition::new(cx, cy));
        }
        let _ = existing.show();
        let _ = existing.set_focus();
        let cur_pos = existing
            .outer_position()
            .map(|p| (p.x, p.y))
            .unwrap_or((160, 120));
        return Ok(cur_pos);
    }

    let scale_factor = app
        .get_webview_window("main")
        .and_then(|w| w.scale_factor().ok())
        .unwrap_or(1.0);

    let win_w_px = (log_w * scale_factor).round() as i32;
    let win_h_px = (log_h * scale_factor).round() as i32;

    let raw_pos = pos_px.unwrap_or_else(|| {
        let mut cursor = POINT::default();
        if unsafe { GetCursorPos(&mut cursor).is_ok() } {
            (cursor.x - win_w_px / 2, cursor.y - 14)
        } else {
            (220, 110)
        }
    });

    let (clamped_x, clamped_y) =
        clamp_widget_position_to_work_area(raw_pos.0, raw_pos.1, win_w_px, win_h_px);

    let url = WebviewUrl::App(format!("index.html?window=widget&id={plugin_id}").into());
    let win = WebviewWindowBuilder::new(app, &label, url)
        .title(detached_widget_title(plugin_id))
        .inner_size(log_w, log_h)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .always_on_top(always_on_top)
        .skip_taskbar(true)
        .shadow(false)
        .visible(false)
        .build()
        .map_err(|e| format!("Impossibile creare widget desktop: {e}"))?;

    let _ = win.set_position(PhysicalPosition::new(clamped_x, clamped_y));
    let _ = win.show();
    let _ = win.set_focus();

    Ok((clamped_x, clamped_y))
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DockHoverPayload {
    plugin_id: String,
    rel_x: f64,
    active: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct WidgetDockedPayload {
    plugin_id: String,
    rel_x: Option<f64>,
}

pub fn complete_dock_from_drag(app: &AppHandle, plugin_id: &str, rel_x: Option<f64>) {
    let _ = app.emit(
        "widget:dock-hover",
        DockHoverPayload {
            plugin_id: plugin_id.to_string(),
            rel_x: 0.0,
            active: false,
        },
    );

    if is_widgets_paused() {
        set_widgets_paused_state(app, false);
    }

    if let Some(state) = app.try_state::<AppState>() {
        let mut settings = state.settings.lock().unwrap();
        settings
            .detached_widgets
            .retain(|w| w.plugin_id != plugin_id);
        persist_settings_to_disk(&state, &settings);
    }

    let label = format!("widget-{plugin_id}");
    if let Some(win) = app.get_webview_window(&label) {
        let _ = win.close();
    }

    let _ = app.emit(
        "widget:docked",
        WidgetDockedPayload {
            plugin_id: plugin_id.to_string(),
            rel_x,
        },
    );
}

#[tauri::command]
fn get_detached_widgets(state: State<'_, AppState>) -> Vec<String> {
    state
        .settings
        .lock()
        .unwrap()
        .detached_widgets
        .iter()
        .map(|w| w.plugin_id.clone())
        .collect()
}

#[tauri::command]
fn detach_widget_to_desktop(
    plugin_id: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<String>, String> {
    let existing_cfg = state
        .settings
        .lock()
        .unwrap()
        .detached_widgets
        .iter()
        .find(|w| w.plugin_id == plugin_id)
        .cloned();

    let always_on_top = existing_cfg.as_ref().map(|c| c.always_on_top).unwrap_or(true);
    let collapsed = existing_cfg.as_ref().map(|c| c.collapsed).unwrap_or(false);
    let (fx, fy) =
        spawn_or_focus_detached_widget(&app, &plugin_id, None, always_on_top, collapsed)?;

    let list: Vec<String> = {
        let mut settings = state.settings.lock().unwrap();
        if let Some(entry) = settings
            .detached_widgets
            .iter_mut()
            .find(|w| w.plugin_id == plugin_id)
        {
            entry.x_px = fx;
            entry.y_px = fy;
        } else {
            settings.detached_widgets.push(DetachedWidgetConfig {
                plugin_id: plugin_id.clone(),
                x_px: fx,
                y_px: fy,
                always_on_top,
                collapsed,
            });
        }
        persist_settings_to_disk(&state, &settings);
        settings
            .detached_widgets
            .iter()
            .map(|w| w.plugin_id.clone())
            .collect()
    };

    let _ = app.emit("widget:detached", &plugin_id);
    Ok(list)
}

#[tauri::command]
fn dock_widget_to_bar(plugin_id: String, app: AppHandle) {
    complete_dock_from_drag(&app, &plugin_id, None);
}

#[tauri::command]
fn set_detached_widget_topmost(
    plugin_id: String,
    always_on_top: bool,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let label = format!("widget-{plugin_id}");
    if let Some(win) = app.get_webview_window(&label) {
        win.set_always_on_top(always_on_top)
            .map_err(|e| e.to_string())?;
    }
    let mut settings = state.settings.lock().unwrap();
    if let Some(entry) = settings
        .detached_widgets
        .iter_mut()
        .find(|w| w.plugin_id == plugin_id)
    {
        entry.always_on_top = always_on_top;
        persist_settings_to_disk(&state, &settings);
    }
    Ok(())
}

#[tauri::command]
fn set_detached_widget_collapsed(
    plugin_id: String,
    collapsed: bool,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let (log_w, full_log_h) = detached_widget_logical_size(&plugin_id);
    let target_h = if collapsed { 32.0 } else { full_log_h };
    let label = format!("widget-{plugin_id}");
    if let Some(win) = app.get_webview_window(&label) {
        win.set_size(LogicalSize::new(log_w, target_h))
            .map_err(|e| e.to_string())?;
    }
    let mut settings = state.settings.lock().unwrap();
    if let Some(entry) = settings
        .detached_widgets
        .iter_mut()
        .find(|w| w.plugin_id == plugin_id)
    {
        entry.collapsed = collapsed;
        persist_settings_to_disk(&state, &settings);
    }
    Ok(())
}

#[tauri::command]
fn get_detached_widget_config(
    plugin_id: String,
    state: State<'_, AppState>,
) -> Option<DetachedWidgetConfig> {
    state
        .settings
        .lock()
        .unwrap()
        .detached_widgets
        .iter()
        .find(|w| w.plugin_id == plugin_id)
        .cloned()
}

#[tauri::command]
fn update_interactive_bounds(rect: LogicalRect, state: State<'_, AppState>) {
    if let Ok(mut bounds) = state.hit_box.lock() {
        *bounds = rect;
    }
}

pub fn exit_application(app: &AppHandle) {
    LOCK_ACTIVE.store(false, Ordering::SeqCst);
    restore_neutral_gamma();
    app.exit(0);
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    exit_application(&app);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_hit_box: SharedHitBox = Arc::new(Mutex::new(LogicalRect {
        x: (CANVAS_WIDTH_LOGICAL - 460.0) / 2.0,
        y: 0.0,
        width: 460.0,
        height: 36.0,
    }));

    let initial_transform: SharedWindowTransform = Arc::new(Mutex::new(WindowTransform {
        hwnd_raw: 0,
        origin_x_px: 0,
        origin_y_px: 0,
        scale_factor: 1.0,
    }));

    let app = tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            open_settings_window,
            update_interactive_bounds,
            quit_app,
            get_detached_widgets,
            detach_widget_to_desktop,
            dock_widget_to_bar,
            set_detached_widget_topmost,
            set_detached_widget_collapsed,
            get_detached_widget_config,
            get_system_settings,
            toggle_autostart,
            set_start_in_ultra_compact,
            set_ultra_compact_mode,
            set_hide_in_fullscreen_mode,
            set_global_hotkeys_mode,
            update_hotkey_bindings,
            set_target_monitor,
            get_media_state,
            get_media_lyrics,
            retry_media_lyrics,
            get_detected_media_apps,
            scan_media_apps,
            set_media_app_enabled,
            media_toggle_play_pause,
            media_next_track,
            media_prev_track,
            media_seek_ms,
            get_sysmon_state,
            set_sysmon_detailed_active,
            kill_process,
            get_network_state,
            set_network_ping_target,
            reset_network_session,
            get_battery_state,
            set_power_profile,
            set_monitor_brightness,
            get_quickactions_state,
            refresh_quickactions,
            toggle_bluetooth_radio,
            empty_system_recycle_bin,
            trigger_quick_system_action,
            get_notes_state,
            add_note_item,
            toggle_note_done,
            toggle_note_pin,
            delete_note_item,
            clear_completed_notes,
            get_recent_files_state,
            refresh_recent_files,
            open_recent_file,
            open_recent_file_location,
            open_windows_recent_folder,
            get_volume_state,
            get_volume_spectrum,
            set_volume_spectrum_active,
            set_volume_level,
            toggle_volume_mute,
            set_audio_output_device,
            set_app_audio_volume,
            toggle_app_audio_mute,
            get_weather_state,
            set_weather_city,
            refresh_weather,
            get_meetings_state,
            refresh_meetings_state,
            toggle_microphone_mute,
            set_microphone_volume,
            launch_meeting_platform,
            get_whatsapp_state,
            refresh_whatsapp,
            whatsapp_mark_read,
            whatsapp_mark_all_read,
            whatsapp_clear_all,
            open_whatsapp_app,
            get_google_state,
            save_google_credentials,
            start_google_oauth,
            google_logout,
            refresh_google,
            set_google_shared_drive_filter,
            create_google_calendar_event,
            open_browser_url,
            get_drop_shelf_state,
            add_files_to_drop_shelf,
            pick_files_for_drop_shelf,
            remove_drop_shelf_item,
            clear_drop_shelf,
            open_drop_shelf_item,
            reveal_drop_shelf_item,
            copy_drop_shelf_to_clipboard,
            zip_drop_shelf_items,
            get_screenshot_state,
            refresh_screenshots,
            set_screenshot_folder,
            trigger_screenshot_capture,
            open_screenshot_file,
            open_screenshots_folder,
            copy_screenshot_to_clipboard,
            get_clipboard_state,
            paste_clipboard_item,
            toggle_pin_clipboard_item,
            delete_clipboard_item,
            clear_clipboard_history,
            set_clipboard_tracking,
            set_clipboard_max_items,
        ])
        .setup(move |app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir());
            let _ = fs::create_dir_all(&data_dir);
            let settings_path = data_dir.join("settings.json");

            let saved_settings: PersistedSettings = fs::read_to_string(&settings_path)
                .ok()
                .and_then(|raw| serde_json::from_str(&raw).ok())
                .unwrap_or_default();

            let preferred_id = saved_settings.preferred_monitor_id.clone();
            let initial_detached = if saved_settings.start_in_ultra_compact {
                Vec::new()
            } else {
                saved_settings.detached_widgets.clone()
            };

            WIDGETS_PAUSED.store(saved_settings.start_in_ultra_compact, Ordering::SeqCst);
            set_hide_in_fullscreen(saved_settings.hide_in_fullscreen);
            set_hotkey_bindings(saved_settings.hotkey_bindings.clone());
            set_hotkeys_enabled(saved_settings.global_hotkeys_enabled);

            app.manage(AppState {
                hit_box: initial_hit_box.clone(),
                transform: initial_transform.clone(),
                settings: Mutex::new(saved_settings),
                settings_path,
            });

            let smtc_state = init_smtc(app.handle());
            app.manage(smtc_state);

            let sysmon_state = init_sysmon(app.handle().clone());
            app.manage(sysmon_state);

            let network_state = init_network(app.handle().clone());
            app.manage(network_state);

            let battery_state = init_battery(app.handle().clone());
            app.manage(battery_state);

            let quickactions_state = init_quickactions(app.handle().clone());
            app.manage(quickactions_state);

            let notes_state = init_notes(app.handle());
            app.manage(notes_state);

            let recent_files_state = init_recent_files(app.handle().clone());
            app.manage(recent_files_state);

            let volume_state = init_volume(app.handle().clone());
            app.manage(volume_state);

            let weather_state = init_weather(app.handle().clone());
            app.manage(weather_state);

            let meetings_state = init_meetings(app.handle().clone());
            app.manage(meetings_state);

            let whatsapp_state = init_whatsapp(app.handle().clone());
            app.manage(whatsapp_state);

            let google_state = init_google(app.handle());
            app.manage(google_state);

            let dropshelf_state = init_dropshelf(app.handle());
            app.manage(dropshelf_state);

            let screenshot_state = init_screenshot(app.handle());
            app.manage(screenshot_state);

            let clipboard_state = init_clipboard(app.handle());
            app.manage(clipboard_state);

            let _ = setup_system_tray(app.handle());

            let window = app
                .get_webview_window("main")
                .expect("Finestra 'main' non trovata");

            let state = app.state::<AppState>();
            let _ = apply_monitor_layout(&window, &state, preferred_id.as_deref());

            spawn_cursor_hit_tester(
                window.clone(),
                initial_hit_box.clone(),
                initial_transform.clone(),
            );
            spawn_global_hotkeys(app.handle().clone());

            window.show()?;
            let _ = apply_monitor_layout(&window, &state, preferred_id.as_deref());

            for cfg in initial_detached {
                let _ = spawn_or_focus_detached_widget(
                    app.handle(),
                    &cfg.plugin_id,
                    Some((cfg.x_px, cfg.y_px)),
                    cfg.always_on_top,
                    cfg.collapsed,
                );
            }

            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::ScaleFactorChanged { .. } if window.label() == "main" => {
                if let Some(webview) = window.app_handle().get_webview_window("main") {
                    let state = window.app_handle().state::<AppState>();
                    let preferred = state.settings.lock().unwrap().preferred_monitor_id.clone();
                    let _ = apply_monitor_layout(&webview, &state, preferred.as_deref());
                }
            }
            WindowEvent::Moved(pos) if window.label().starts_with("widget-") => {
                let plugin_id = window
                    .label()
                    .strip_prefix("widget-")
                    .unwrap_or("")
                    .to_string();
                if !plugin_id.is_empty() {
                    let app = window.app_handle();
                    if let Some(state) = app.try_state::<AppState>() {
                        if let Ok(mut settings) = state.settings.lock() {
                            if let Some(entry) = settings
                                .detached_widgets
                                .iter_mut()
                                .find(|w| w.plugin_id == plugin_id)
                            {
                                entry.x_px = pos.x;
                                entry.y_px = pos.y;
                                persist_settings_to_disk(&state, &settings);
                            }
                        }

                        let is_lbutton_down = unsafe {
                            (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0
                        };
                        if is_lbutton_down {
                            let mut cursor = POINT::default();
                            if unsafe { GetCursorPos(&mut cursor).is_ok() } {
                                let tf = *state.transform.lock().unwrap();
                                let rect = *state.hit_box.lock().unwrap();
                                let rel_x =
                                    (cursor.x - tf.origin_x_px) as f64 / tf.scale_factor;
                                let rel_y =
                                    (cursor.y - tf.origin_y_px) as f64 / tf.scale_factor;

                                let over_bar = rel_x >= (rect.x - 28.0)
                                    && rel_x <= (rect.x + rect.width + 28.0)
                                    && rel_y >= -12.0
                                    && rel_y <= (rect.y + rect.height + 38.0);

                                if over_bar {
                                    *pending_dock_mutex().lock().unwrap() =
                                        Some((plugin_id.clone(), rel_x));
                                    let mut last_t = last_dock_emit_mutex().lock().unwrap();
                                    if last_t.elapsed().as_millis() >= 28 {
                                        *last_t = Instant::now();
                                        let _ = app.emit(
                                            "widget:dock-hover",
                                            DockHoverPayload {
                                                plugin_id,
                                                rel_x,
                                                active: true,
                                            },
                                        );
                                    }
                                } else {
                                    let had_hover =
                                        pending_dock_mutex().lock().unwrap().take().is_some();
                                    if had_hover {
                                        let _ = app.emit(
                                            "widget:dock-hover",
                                            DockHoverPayload {
                                                plugin_id,
                                                rel_x: 0.0,
                                                active: false,
                                            },
                                        );
                                    }
                                }
                            }
                        }
                    }
                }
            }
            WindowEvent::DragDrop(drag_event)
                if window.label() == "main" || window.label() == "widget-dropshelf" =>
            {
                let app = window.app_handle();
                let is_main = window.label() == "main";
                match drag_event {
                    DragDropEvent::Enter { .. } => {
                        if is_main && is_widgets_paused() {
                            set_widgets_paused_state(app, false);
                        }
                        let _ = app.emit("dropshelf:drag-over", true);
                    }
                    DragDropEvent::Over { .. } => {}
                    DragDropEvent::Drop { paths, .. } => {
                        let _ = app.emit("dropshelf:drag-over", false);
                        if !paths.is_empty() {
                            let _ = append_paths_internal(app, paths);
                            if is_main {
                                let _ = app.emit("dropshelf:open", ());
                            }
                        }
                    }
                    DragDropEvent::Leave => {
                        let _ = app.emit("dropshelf:drag-over", false);
                    }
                    _ => {}
                }
            }
            WindowEvent::CloseRequested { api, .. } if window.label() == "settings" => {
                api.prevent_close();
                let _ = window.hide();
            }
            _ => {}
        })
        .build(tauri::generate_context!())
        .expect("Errore durante la build dell'applicazione Tauri");

    app.run(|_app_handle, event| {
        if let RunEvent::Exit = event {
            LOCK_ACTIVE.store(false, Ordering::SeqCst);
            restore_neutral_gamma();
        }
    });
}
