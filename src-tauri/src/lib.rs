mod appbar;
mod autostart;
mod hit_test;
mod plugins;

use appbar::{AppBarManager, APPBAR_CALLBACK_MSG};
use autostart::{is_autostart_enabled, set_autostart_enabled};
use hit_test::{
    spawn_cursor_hit_tester, LogicalRect, SharedHitBox, SharedWindowTransform, WindowTransform,
};
use plugins::google::{
    get_google_state, google_logout, init_google, open_browser_url, refresh_google,
    start_google_oauth,
};
use plugins::smtc::{
    get_media_state, init_smtc, media_next_track, media_prev_track, media_toggle_play_pause,
};
use plugins::weather::{get_weather_state, init_weather, refresh_weather, set_weather_city};
use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use serde::{Deserialize, Serialize};
use std::ffi::c_void;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicI32, AtomicIsize, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{
    AppHandle, Emitter, Manager, Monitor, PhysicalPosition, PhysicalSize, RunEvent, State,
    WebviewWindow, WindowEvent,
};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::UI::Shell::ABN_POSCHANGED;
use windows::Win32::UI::WindowsAndMessaging::{
    CallWindowProcW, DefWindowProcW, GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos,
    GWLP_WNDPROC, GWL_STYLE, HWND_TOPMOST, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE,
    SWP_NOSIZE, SWP_NOZORDER, WINDOWPOS, WM_NCCALCSIZE, WM_WINDOWPOSCHANGING, WNDPROC,
    WS_BORDER, WS_CAPTION, WS_CLIPCHILDREN, WS_CLIPSIBLINGS, WS_DLGFRAME, WS_MAXIMIZEBOX,
    WS_MINIMIZEBOX, WS_POPUP, WS_SYSMENU, WS_THICKFRAME, WS_VISIBLE,
};

const RESERVED_BAR_HEIGHT_LOGICAL: f64 = 38.0;
const CANVAS_WIDTH_LOGICAL: f64 = 920.0;
const CANVAS_HEIGHT_LOGICAL: f64 = 440.0;

static LOCK_ACTIVE: AtomicBool = AtomicBool::new(false);
static LOCKED_X: AtomicI32 = AtomicI32::new(0);
static LOCKED_Y: AtomicI32 = AtomicI32::new(0);
static PREV_WNDPROC: AtomicIsize = AtomicIsize::new(0);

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

    if msg == APPBAR_CALLBACK_MSG
        && (wparam.0 as u32) == ABN_POSCHANGED
        && LOCK_ACTIVE.load(Ordering::SeqCst)
    {
        let x = LOCKED_X.load(Ordering::SeqCst);
        let y = LOCKED_Y.load(Ordering::SeqCst);
        let _ = SetWindowPos(
            hwnd,
            HWND_TOPMOST,
            x,
            y,
            0,
            0,
            SWP_NOSIZE | SWP_NOACTIVATE,
        );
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

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct PersistedSettings {
    preferred_monitor_id: Option<String>,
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
    pub active_monitor_id: String,
    pub monitors: Vec<MonitorItem>,
}

struct AppState {
    hit_box: SharedHitBox,
    transform: SharedWindowTransform,
    appbar: Mutex<Option<AppBarManager>>,
    settings: Mutex<PersistedSettings>,
    settings_path: PathBuf,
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
    let reserved_height_px = (RESERVED_BAR_HEIGHT_LOGICAL * scale_factor).round() as i32;

    let win_x_px = mon_pos.x + ((mon_size.width as i32) - canvas_width_px) / 2;
    let win_y_px = mon_pos.y;

    LOCKED_X.store(win_x_px, Ordering::SeqCst);
    LOCKED_Y.store(win_y_px, Ordering::SeqCst);
    LOCK_ACTIVE.store(true, Ordering::SeqCst);

    if let Ok(mut guard) = state.appbar.lock() {
        *guard = None;
    }

    let mut hwnd_raw: isize = 0;
    if let Ok(handle) = window.window_handle() {
        if let RawWindowHandle::Win32(win32_handle) = handle.as_raw() {
            hwnd_raw = win32_handle.hwnd.get();
            install_top_dock_hook(hwnd_raw);

            let manager = AppBarManager::register(
                hwnd_raw,
                mon_pos.x,
                mon_pos.y,
                mon_size.width as i32,
                reserved_height_px,
            );
            *state.appbar.lock().unwrap() = Some(manager);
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

    Ok(SystemSettingsPayload {
        autostart: is_autostart_enabled(),
        active_monitor_id: active_id.clone(),
        monitors: items,
    })
}

#[tauri::command]
fn get_system_settings(
    window: WebviewWindow,
    state: State<'_, AppState>,
) -> Result<SystemSettingsPayload, String> {
    let preferred = state.settings.lock().unwrap().preferred_monitor_id.clone();
    let monitors_list = list_monitors(&window);
    let active_id = preferred
        .and_then(|target| {
            monitors_list
                .iter()
                .find(|(id, _, _)| id == &target)
                .map(|(id, _, _)| id.clone())
        })
        .or_else(|| {
            monitors_list
                .iter()
                .find(|(_, _, prim)| *prim)
                .map(|(id, _, _)| id.clone())
        })
        .unwrap_or_default();

    let items = monitors_list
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

    Ok(SystemSettingsPayload {
        autostart: is_autostart_enabled(),
        active_monitor_id: active_id,
        monitors: items,
    })
}

#[tauri::command]
fn toggle_autostart(
    enabled: bool,
    window: WebviewWindow,
    state: State<'_, AppState>,
) -> Result<SystemSettingsPayload, String> {
    set_autostart_enabled(enabled)?;
    let payload = get_system_settings(window.clone(), state)?;
    let _ = window.emit("system:settings", &payload);
    Ok(payload)
}

#[tauri::command]
fn set_target_monitor(
    monitor_id: String,
    window: WebviewWindow,
    state: State<'_, AppState>,
) -> Result<SystemSettingsPayload, String> {
    {
        let mut settings = state.settings.lock().unwrap();
        settings.preferred_monitor_id = Some(monitor_id.clone());
        if let Ok(json) = serde_json::to_string_pretty(&*settings) {
            let _ = fs::write(&state.settings_path, json);
        }
    }

    let payload = apply_monitor_layout(&window, &state, Some(&monitor_id))?;
    let _ = window.emit("system:settings", &payload);
    Ok(payload)
}

#[tauri::command]
fn update_interactive_bounds(rect: LogicalRect, state: State<'_, AppState>) {
    if let Ok(mut bounds) = state.hit_box.lock() {
        *bounds = rect;
    }
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    LOCK_ACTIVE.store(false, Ordering::SeqCst);
    if let Some(state) = app.try_state::<AppState>() {
        if let Ok(mut guard) = state.appbar.lock() {
            *guard = None;
        }
    }
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_hit_box: SharedHitBox = Arc::new(Mutex::new(LogicalRect {
        x: (CANVAS_WIDTH_LOGICAL - 270.0) / 2.0,
        y: 0.0,
        width: 270.0,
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
            update_interactive_bounds,
            quit_app,
            get_system_settings,
            toggle_autostart,
            set_target_monitor,
            get_media_state,
            media_toggle_play_pause,
            media_next_track,
            media_prev_track,
            get_weather_state,
            set_weather_city,
            refresh_weather,
            get_google_state,
            start_google_oauth,
            google_logout,
            refresh_google,
            open_browser_url,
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

            app.manage(AppState {
                hit_box: initial_hit_box.clone(),
                transform: initial_transform.clone(),
                appbar: Mutex::new(None),
                settings: Mutex::new(saved_settings),
                settings_path,
            });

            let smtc_state = init_smtc(app.handle().clone());
            app.manage(smtc_state);

            let weather_state = init_weather(app.handle().clone());
            app.manage(weather_state);

            let google_state = init_google(app.handle());
            app.manage(google_state);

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

            window.show()?;
            let _ = apply_monitor_layout(&window, &state, preferred_id.as_deref());

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::ScaleFactorChanged { .. } = event {
                if let Some(webview) = window.app_handle().get_webview_window("main") {
                    let state = window.app_handle().state::<AppState>();
                    let preferred = state.settings.lock().unwrap().preferred_monitor_id.clone();
                    let _ = apply_monitor_layout(&webview, &state, preferred.as_deref());
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("Errore durante la build dell'applicazione Tauri");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            LOCK_ACTIVE.store(false, Ordering::SeqCst);
            if let Some(state) = app_handle.try_state::<AppState>() {
                if let Ok(mut guard) = state.appbar.lock() {
                    *guard = None;
                }
            }
        }
    });
}