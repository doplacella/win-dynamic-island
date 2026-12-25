mod acrylic;
mod autostart;
mod drag_out;
mod hit_test;
mod hotkeys;
mod http_client;
mod plugins;
mod tray;
mod updater;
mod vibrancy;

use acrylic::{
    get_notch_acrylic_status, shutdown_notch_backdrop, sync_backdrop_window_transform,
    update_notch_backdrop_geometry,
};
use autostart::{is_autostart_enabled, set_autostart_enabled};
use drag_out::start_native_file_drag;
use hit_test::{
    set_hide_in_fullscreen, spawn_cursor_hit_tester, LogicalRect, SharedHitBox,
    SharedWindowTransform, WindowTransform,
};
use hotkeys::{
    get_hotkey_bindings, is_hotkeys_enabled, set_hotkey_bindings, set_hotkeys_enabled,
    spawn_global_hotkeys, HotkeyBindings,
};
use plugins::battery::{
    get_battery_state, init_battery, set_battery_detailed_active, set_battery_live_in_ultra,
    set_monitor_brightness, set_power_profile,
};
use plugins::bt_battery::get_bluetooth_battery_devices;
use plugins::clipboard::{
    clear_clipboard_history, delete_clipboard_item, get_clipboard_state, init_clipboard,
    paste_clipboard_item, set_clipboard_max_items, set_clipboard_save_images,
    set_clipboard_tracking, toggle_pin_clipboard_item,
};
use plugins::dropshelf::{
    add_files_to_drop_shelf, append_paths_internal, clear_drop_shelf, clear_dropshelf_on_exit,
    copy_drop_shelf_to_clipboard, get_drop_shelf_state, init_dropshelf, open_drop_shelf_item,
    pick_files_for_drop_shelf, remove_drop_shelf_item, reveal_drop_shelf_item,
    set_dropshelf_clear_on_exit, zip_drop_shelf_items,
};
use plugins::filetools::{
    batch_rename_files, convert_images_format, create_zip_archive, extract_archive_files,
    extract_pdf_pages, images_to_pdf, inspect_pdf_info, merge_pdf_files, open_folder_path,
    pick_files_for_tool, resize_compress_images,
};
use plugins::google::{
    create_google_calendar_event, delete_google_calendar_event, get_google_contacts_state,
    get_google_state, google_logout, init_google, open_browser_url, refresh_google,
    refresh_google_contacts, reset_google_local_credentials, save_google_credentials,
    set_google_calendar_filter, set_google_live_in_ultra, set_google_shared_drive_filter,
    start_google_oauth, update_google_calendar_event,
};
use plugins::lan_share::{
    get_lan_share_status, init_lan_share, shutdown_lan_share_on_exit, start_lan_share_session,
    stop_lan_share_session,
};
use plugins::launcher::{
    get_launcher_icons, launch_custom_target, list_suggested_launcher_apps, pick_launcher_target,
};
use plugins::meetings::{
    get_meetings_state, init_meetings, launch_meeting_platform, refresh_meetings_state,
    set_meetings_detailed_active, set_meetings_live_in_ultra, set_microphone_volume,
    toggle_microphone_mute,
};
use plugins::network::{
    get_network_state, init_network, reset_network_session, set_network_detailed_active,
    set_network_ping_target,
};
use plugins::news::fetch_news_bundle;
use plugins::notes::{
    add_note_item, clear_completed_notes, delete_note_item, get_notes_state, init_notes,
    set_note_tag, toggle_note_done, toggle_note_pin,
};
use plugins::ocr::{extract_text_from_image, ocr_from_picked_image};
use plugins::quickactions::{
    empty_system_recycle_bin, get_quickactions_state, init_quickactions, refresh_quickactions,
    toggle_airplane_mode, toggle_bluetooth_radio, toggle_wifi_radio, trigger_quick_system_action,
};
use plugins::recent_files::{
    get_recent_files_state, init_recent_files, open_recent_file, open_recent_file_location,
    open_windows_recent_folder, refresh_recent_files, set_recent_files_detailed_active,
};
use plugins::screenshot::{
    copy_screenshot_to_clipboard, delete_screenshot_file, get_screenshot_state, init_screenshot,
    open_screenshot_file, open_screenshots_folder, refresh_screenshots,
    set_screenshot_detailed_active, set_screenshot_folder, trigger_screenshot_capture,
};
use plugins::smtc::{
    get_detected_media_apps, get_media_lyrics, get_media_state, init_smtc, media_next_track,
    media_prev_track, media_seek_ms, media_stop, media_toggle_play_pause, media_toggle_shuffle,
    retry_media_lyrics, scan_media_apps, set_media_app_enabled, set_smtc_live_in_ultra,
};
use plugins::sysmon::{get_sysmon_state, init_sysmon, kill_process, set_sysmon_detailed_active};
use plugins::translator::{
    copy_translation_to_clipboard, detect_translator_language, get_translator_config_status,
    init_translator, save_translator_deepl_key, save_translator_mymemory_email, translate_text,
    trigger_voice_dictation,
};
use plugins::volume::{
    get_volume_spectrum, get_volume_state, init_volume, set_app_audio_volume,
    set_audio_output_device, set_volume_level, set_volume_live_in_ultra,
    set_volume_spectrum_active, toggle_app_audio_mute, toggle_volume_mute,
};
use plugins::weather::{get_weather_state, init_weather, refresh_weather, set_weather_city};
use plugins::webradio::{
    fetch_radio_lyrics, fetch_radio_now_playing, get_radio_proxy_url,
    get_radiobrowser_catalog_cache, get_tvitalia_icons_cache, lookup_italian_radio_streams,
    probe_radio_stream, search_radio_browser_catalog, sync_tvitalia_icons,
};
use plugins::whatsapp::{
    get_whatsapp_state, init_whatsapp, open_contact_action, open_whatsapp_app, refresh_whatsapp,
    set_whatsapp_detailed_active, set_whatsapp_live_in_ultra, whatsapp_clear_all,
    whatsapp_mark_all_read, whatsapp_mark_read,
};
use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use serde::{Deserialize, Serialize};
use std::ffi::c_void;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicI32, AtomicIsize, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{
    AppHandle, DragDropEvent, Emitter, Manager, Monitor, PhysicalPosition, PhysicalSize, RunEvent,
    State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tray::setup_system_tray;
use updater::{check_for_updates, get_updater_status, install_available_update};
use vibrancy::{
    apply_settings_vibrancy_on_window, is_system_dark_mode, set_settings_window_vibrancy,
};
use windows::core::w;
use windows::Win32::Foundation::{
    CloseHandle, GetLastError, ERROR_ALREADY_EXISTS, HANDLE, HWND, LPARAM, LRESULT, WPARAM,
};
use windows::Win32::System::Threading::CreateMutexW;
use windows::Win32::UI::WindowsAndMessaging::{
    CallWindowProcW, DefWindowProcW, GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos,
    GWLP_WNDPROC, GWL_EXSTYLE, GWL_STYLE, HWND_TOPMOST, SWP_FRAMECHANGED, SWP_NOACTIVATE,
    SWP_NOCOPYBITS, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, WINDOWPOS, WM_NCCALCSIZE,
    WM_WINDOWPOSCHANGING, WNDPROC, WS_BORDER, WS_CAPTION, WS_CLIPCHILDREN, WS_CLIPSIBLINGS,
    WS_DLGFRAME, WS_MAXIMIZEBOX, WS_MINIMIZEBOX, WS_POPUP, WS_SYSMENU, WS_THICKFRAME, WS_VISIBLE,
};

const CANVAS_WIDTH_LOGICAL: f64 = 960.0;
const CANVAS_HEIGHT_LOGICAL: f64 = 560.0;
const BAR_ZOOM_MIN: f64 = 0.75;
const BAR_ZOOM_MAX: f64 = 1.5;
const BAR_ZOOM_AUTO_MIN_HIDPI: f64 = 0.85;
const BAR_ZOOM_AUTO_MIN_STD: f64 = 1.0;
const BAR_ZOOM_AUTO_MAX: f64 = 1.35;

fn default_bar_zoom() -> f64 {
    1.0
}

fn clamp_bar_zoom(raw: f64) -> f64 {
    if !raw.is_finite() {
        return 1.0;
    }
    (raw.clamp(BAR_ZOOM_MIN, BAR_ZOOM_MAX) * 100.0).round() / 100.0
}

/// Calcola lo zoom automatico della barra in base alla risoluzione logica del monitor attivo.
/// Sui display a DPI standard (< 125%) mantiene un minimo di 1.0 per preservare nitidi i font
/// da 10px; sui portatili/schermi HiDPI (>= 125%) consente 0.85–0.95 per bilanciare gli ingombri.
fn compute_auto_bar_zoom(width_px: u32, height_px: u32, scale_factor: f64) -> f64 {
    let sf = if scale_factor.is_finite() && scale_factor > 0.0 {
        scale_factor.max(0.5)
    } else {
        1.0
    };
    let lw = (width_px as f64) / sf;
    let lh = (height_px as f64) / sf;
    if !lw.is_finite() || !lh.is_finite() || lw <= 0.0 || lh <= 0.0 {
        return 1.0;
    }
    let raw = (lw / 1920.0).sqrt().min((lh / 1080.0).sqrt());
    let min_auto = if sf >= 1.25 {
        BAR_ZOOM_AUTO_MIN_HIDPI
    } else {
        BAR_ZOOM_AUTO_MIN_STD
    };
    (((raw * 20.0).round() / 20.0).clamp(min_auto, BAR_ZOOM_AUTO_MAX) * 100.0).round() / 100.0
}

fn resolve_effective_bar_zoom(
    bar_zoom: f64,
    bar_zoom_auto: bool,
    width_px: u32,
    height_px: u32,
    scale_factor: f64,
) -> f64 {
    if bar_zoom_auto {
        compute_auto_bar_zoom(width_px, height_px, scale_factor)
    } else {
        clamp_bar_zoom(bar_zoom)
    }
}

static LAST_APPLIED_BAR_ZOOM_BITS: AtomicU64 = AtomicU64::new(0);
static LOCK_ACTIVE: AtomicBool = AtomicBool::new(false);
static LOCKED_X: AtomicI32 = AtomicI32::new(0);
static LOCKED_Y: AtomicI32 = AtomicI32::new(0);
static PREV_WNDPROC: AtomicIsize = AtomicIsize::new(0);
static WIDGETS_PAUSED: AtomicBool = AtomicBool::new(false);
static DROP_TO_FILETOOLS: AtomicBool = AtomicBool::new(false);
static ALLOW_UNCLIP_CLEAR: AtomicBool = AtomicBool::new(false);
static IN_FRAME_GUARD: AtomicBool = AtomicBool::new(false);
static CLEAR_RETRY_REMAINING: AtomicI32 = AtomicI32::new(0);

const WM_DESTROY_MSG: u32 = 0x0002;
const WM_PAINT_MSG: u32 = 0x000F;
const WM_ERASEBKGND_MSG: u32 = 0x0014;
const WM_SYSCOLORCHANGE_MSG: u32 = 0x0015;
const WM_SHOWWINDOW_MSG: u32 = 0x0018;
const WM_SETTINGCHANGE_MSG: u32 = 0x001A;
const WM_WINDOWPOSCHANGED_MSG: u32 = 0x0047;
const WM_STYLECHANGING_MSG: u32 = 0x007C;
const WM_DISPLAYCHANGE_MSG: u32 = 0x007E;
const DCX_WINDOW_FLAG: u32 = 0x0000_0001;
const DCX_CACHE_FLAG: u32 = 0x0000_0002;
const ROP_BLACKNESS: u32 = 0x0000_0042;
const WM_NCHITTEST_MSG: u32 = 0x0084;
const WM_NCPAINT_MSG: u32 = 0x0085;
const WM_NCACTIVATE_MSG: u32 = 0x0086;
const WM_SYNCPAINT_MSG: u32 = 0x0088;
const WM_NCUAHDRAWCAPTION_MSG: u32 = 0x00AE;
const WM_NCUAHDRAWFRAME_MSG: u32 = 0x00AF;
const WM_TIMER_MSG: u32 = 0x0113;
const WM_DPICHANGED_MSG: u32 = 0x02E0;
const WM_THEMECHANGED_MSG: u32 = 0x031A;
const WM_DWMCOMPOSITIONCHANGED_MSG: u32 = 0x031E;
const WM_DWMNCRENDERINGCHANGED_MSG: u32 = 0x031F;
const WM_DWMCOLORIZATIONCOLORCHANGED_MSG: u32 = 0x0320;
const THEME_CLEAR_TIMER_ID: usize = 0x5744_4901;
const HTCLIENT_VAL: isize = 1;
const WS_EX_TOOLWINDOW_BIT: u32 = 0x0000_0080;
const WS_EX_APPWINDOW_BIT: u32 = 0x0004_0000;
const WS_EX_FRAME_MASK: u32 =
    0x0000_0001 | 0x0000_0100 | 0x0000_0200 | 0x0002_0000 | WS_EX_APPWINDOW_BIT;

const DWMWA_NCRENDERING_POLICY: u32 = 2;
const DWMWA_TRANSITIONS_FORCEDISABLED: u32 = 3;
const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
const DWMWA_BORDER_COLOR: u32 = 34;
const DWMNCRP_DISABLED: i32 = 1;
const DWMWCP_DONOTROUND: i32 = 1;
const DWMWA_COLOR_NONE: u32 = 0xFFFF_FFFE;

#[repr(C)]
struct WinStyleStruct {
    _style_old: u32,
    style_new: u32,
}

#[repr(C)]
struct DwmMargins {
    cx_left_width: i32,
    cx_right_width: i32,
    cy_top_height: i32,
    cy_bottom_height: i32,
}

#[repr(C)]
struct WinRect {
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
}

#[repr(C)]
struct PaintStruct {
    hdc: *mut c_void,
    _f_erase: i32,
    rc_paint: WinRect,
    _f_restore: i32,
    _f_inc_update: i32,
    _rgb_reserved: [u8; 32],
}

#[link(name = "dwmapi")]
extern "system" {
    fn DwmSetWindowAttribute(
        hwnd: *mut c_void,
        dw_attribute: u32,
        pv_attribute: *const c_void,
        cb_attribute: u32,
    ) -> i32;
    fn DwmExtendFrameIntoClientArea(hwnd: *mut c_void, p_mar_inset: *const DwmMargins) -> i32;
}

#[link(name = "user32")]
extern "system" {
    fn GetDC(hwnd: *mut c_void) -> *mut c_void;
    fn GetDCEx(hwnd: *mut c_void, hrgn_clip: *mut c_void, flags: u32) -> *mut c_void;
    fn ReleaseDC(hwnd: *mut c_void, hdc: *mut c_void) -> i32;
    fn BeginPaint(hwnd: *mut c_void, lp_paint: *mut PaintStruct) -> *mut c_void;
    fn EndPaint(hwnd: *mut c_void, lp_paint: *const PaintStruct) -> i32;
    fn GetWindowRect(hwnd: *mut c_void, lp_rect: *mut WinRect) -> i32;
    fn GetClientRect(hwnd: *mut c_void, lp_rect: *mut WinRect) -> i32;
    fn SetTimer(
        hwnd: *mut c_void,
        n_id_event: usize,
        u_elapse: u32,
        lp_timer_func: *const c_void,
    ) -> usize;
    fn KillTimer(hwnd: *mut c_void, u_id_event: usize) -> i32;
}

#[link(name = "gdi32")]
extern "system" {
    fn PatBlt(hdc: *mut c_void, x: i32, y: i32, w: i32, h: i32, rop: u32) -> i32;
    fn GdiFlush() -> i32;
}

fn frame_strip_style_mask() -> u32 {
    (WS_CAPTION
        | WS_THICKFRAME
        | WS_MINIMIZEBOX
        | WS_MAXIMIZEBOX
        | WS_SYSMENU
        | WS_BORDER
        | WS_DLGFRAME)
        .0
}

unsafe fn disable_dwm_nc_rendering(hwnd: HWND) {
    let nc_disabled: i32 = DWMNCRP_DISABLED;
    let _ = DwmSetWindowAttribute(
        hwnd.0,
        DWMWA_NCRENDERING_POLICY,
        (&nc_disabled as *const i32).cast(),
        std::mem::size_of::<i32>() as u32,
    );
    let no_transitions: i32 = 1;
    let _ = DwmSetWindowAttribute(
        hwnd.0,
        DWMWA_TRANSITIONS_FORCEDISABLED,
        (&no_transitions as *const i32).cast(),
        std::mem::size_of::<i32>() as u32,
    );
    let no_round: i32 = DWMWCP_DONOTROUND;
    let _ = DwmSetWindowAttribute(
        hwnd.0,
        DWMWA_WINDOW_CORNER_PREFERENCE,
        (&no_round as *const i32).cast(),
        std::mem::size_of::<i32>() as u32,
    );
    let no_border: u32 = DWMWA_COLOR_NONE;
    let _ = DwmSetWindowAttribute(
        hwnd.0,
        DWMWA_BORDER_COLOR,
        (&no_border as *const u32).cast(),
        std::mem::size_of::<u32>() as u32,
    );
    // Garantisce che alpha=0 (0x00000000 scritto da PatBlt BLACKNESS) sia trasparente sotto DWM
    let glass_margins = DwmMargins {
        cx_left_width: -1,
        cx_right_width: -1,
        cy_top_height: -1,
        cy_bottom_height: -1,
    };
    let _ = DwmExtendFrameIntoClientArea(hwnd.0, &glass_margins);
}

/// Azzera l'intero bitmap di ridirezione GDI fisico di `Tauri Window` (es. `2160×1260` a DPI 225%)
/// rimuovendo la banda bianca `SM_CYCAPTION` lasciata da Win32 sotto `WRY_WEBVIEW`.
unsafe fn clear_main_redirection_bitmap(hwnd: HWND, min_w: i32, min_h: i32) {
    let mut rc = WinRect {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };
    let (w, h) = if GetWindowRect(hwnd.0, &mut rc) != 0 {
        (
            (rc.right - rc.left).max(min_w).max(0),
            (rc.bottom - rc.top).max(min_h).max(0),
        )
    } else {
        (min_w.max(0), min_h.max(0))
    };
    if w <= 0 || h <= 0 {
        return;
    }

    let orig_style = GetWindowLongPtrW(hwnd, GWL_STYLE) as u32;
    let had_clip_children = (orig_style & WS_CLIPCHILDREN.0) != 0;
    if had_clip_children {
        ALLOW_UNCLIP_CLEAR.store(true, Ordering::SeqCst);
        let _ = SetWindowLongPtrW(hwnd, GWL_STYLE, (orig_style & !WS_CLIPCHILDREN.0) as isize);
    }

    let win_dc = GetDCEx(
        hwnd.0,
        std::ptr::null_mut(),
        DCX_WINDOW_FLAG | DCX_CACHE_FLAG,
    );
    if !win_dc.is_null() {
        let _ = PatBlt(win_dc, 0, 0, w, h, ROP_BLACKNESS);
        let _ = ReleaseDC(hwnd.0, win_dc);
    }
    let cli_dc = GetDC(hwnd.0);
    if !cli_dc.is_null() {
        let _ = PatBlt(cli_dc, 0, 0, w, h, ROP_BLACKNESS);
        let _ = ReleaseDC(hwnd.0, cli_dc);
    }
    let _ = GdiFlush();

    if had_clip_children {
        let _ = SetWindowLongPtrW(hwnd, GWL_STYLE, orig_style as isize);
        ALLOW_UNCLIP_CLEAR.store(false, Ordering::SeqCst);
    }
}

fn is_dwm_immediate_msg(msg: u32) -> bool {
    msg == WM_DWMCOMPOSITIONCHANGED_MSG || msg == WM_DWMNCRENDERINGCHANGED_MSG
}

fn is_theme_or_frame_refresh_msg(msg: u32) -> bool {
    matches!(
        msg,
        WM_SYSCOLORCHANGE_MSG
            | WM_SETTINGCHANGE_MSG
            | WM_DISPLAYCHANGE_MSG
            | WM_DPICHANGED_MSG
            | WM_THEMECHANGED_MSG
            | WM_DWMCOLORIZATIONCOLORCHANGED_MSG
    )
}

unsafe fn enforce_frameless_and_clear(hwnd: HWND, min_w: i32, min_h: i32) {
    if hwnd.0.is_null() {
        return;
    }
    if IN_FRAME_GUARD.swap(true, Ordering::SeqCst) {
        return;
    }
    disable_dwm_nc_rendering(hwnd);
    clear_main_redirection_bitmap(hwnd, min_w, min_h);
    IN_FRAME_GUARD.store(false, Ordering::SeqCst);
}

unsafe fn schedule_deferred_frame_clear(hwnd: HWND) {
    if hwnd.0.is_null() {
        return;
    }
    CLEAR_RETRY_REMAINING.store(1, Ordering::SeqCst);
    let _ = SetTimer(hwnd.0, THEME_CLEAR_TIMER_ID, 50, std::ptr::null());
}

#[tauri::command]
fn set_active_drop_target(target: String) {
    DROP_TO_FILETOOLS.store(target == "filetools", Ordering::SeqCst);
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UltraCompactLivePillsConfig {
    meetings: bool,
    media: bool,
    #[serde(default)]
    gmail: bool,
    #[serde(default)]
    calendar: bool,
    #[serde(default)]
    whatsapp: bool,
    #[serde(default)]
    battery: bool,
    #[serde(default = "default_true")]
    volume: bool,
}

#[tauri::command]
fn set_ultra_compact_live_pills(config: UltraCompactLivePillsConfig) {
    set_meetings_live_in_ultra(config.meetings);
    set_smtc_live_in_ultra(config.media);
    set_google_live_in_ultra(config.gmail, config.calendar);
    set_whatsapp_live_in_ultra(config.whatsapp);
    set_battery_live_in_ultra(config.battery);
    set_volume_live_in_ultra(config.volume);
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
    if msg == WM_DESTROY_MSG {
        let _ = KillTimer(hwnd.0, THEME_CLEAR_TIMER_ID);
    }

    if msg == WM_TIMER_MSG && wparam.0 == THEME_CLEAR_TIMER_ID {
        enforce_frameless_and_clear(hwnd, 0, 0);
        if CLEAR_RETRY_REMAINING.load(Ordering::SeqCst) > 0 {
            CLEAR_RETRY_REMAINING.store(0, Ordering::SeqCst);
            let _ = SetTimer(hwnd.0, THEME_CLEAR_TIMER_ID, 200, std::ptr::null());
        } else {
            let _ = KillTimer(hwnd.0, THEME_CLEAR_TIMER_ID);
        }
        return LRESULT(0);
    }

    if msg == WM_NCCALCSIZE {
        return LRESULT(0);
    }

    // Impedisce a tao/Windows di reintrodurre bit di barra titolo o bordo su GWL_STYLE/GWL_EXSTYLE
    if msg == WM_STYLECHANGING_MSG {
        let style_ptr = lparam.0 as *mut WinStyleStruct;
        if !style_ptr.is_null() {
            let idx = wparam.0 as i32;
            if idx == GWL_STYLE.0 {
                let vis = (*style_ptr).style_new & WS_VISIBLE.0;
                let base_flags = if ALLOW_UNCLIP_CLEAR.load(Ordering::SeqCst) {
                    (WS_POPUP | WS_CLIPSIBLINGS).0
                } else {
                    (WS_POPUP | WS_CLIPCHILDREN | WS_CLIPSIBLINGS).0
                };
                (*style_ptr).style_new =
                    ((*style_ptr).style_new & !frame_strip_style_mask()) | base_flags | vis;
            } else if idx == GWL_EXSTYLE.0 {
                (*style_ptr).style_new =
                    ((*style_ptr).style_new & !WS_EX_FRAME_MASK) | WS_EX_TOOLWINDOW_BIT;
            }
        }
        return LRESULT(0);
    }

    // Blocca messaggi non-client e UxTheme (inclusi 0x00AE/0x00AF che aggirano WM_NCPAINT)
    if msg == WM_NCACTIVATE_MSG {
        return LRESULT(1);
    }
    if msg == WM_NCPAINT_MSG || msg == WM_NCUAHDRAWCAPTION_MSG || msg == WM_NCUAHDRAWFRAME_MSG {
        return LRESULT(0);
    }
    if msg == WM_SYNCPAINT_MSG {
        enforce_frameless_and_clear(hwnd, 0, 0);
        return LRESULT(0);
    }
    if msg == WM_NCHITTEST_MSG {
        return LRESULT(HTCLIENT_VAL);
    }
    if msg == WM_ERASEBKGND_MSG {
        if wparam.0 != 0 {
            let mut rc = WinRect {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            };
            if GetClientRect(hwnd.0, &mut rc) != 0 {
                let w = (rc.right - rc.left).max(0);
                let h = (rc.bottom - rc.top).max(0);
                if w > 0 && h > 0 {
                    let _ = PatBlt(wparam.0 as *mut c_void, 0, 0, w, h, ROP_BLACKNESS);
                }
            }
        }
        return LRESULT(1);
    }
    if msg == WM_PAINT_MSG {
        let mut ps = PaintStruct {
            hdc: std::ptr::null_mut(),
            _f_erase: 0,
            rc_paint: WinRect {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            },
            _f_restore: 0,
            _f_inc_update: 0,
            _rgb_reserved: [0; 32],
        };
        let hdc = BeginPaint(hwnd.0, &mut ps);
        let mut painted = false;
        if !hdc.is_null() {
            let w = (ps.rc_paint.right - ps.rc_paint.left).max(0);
            let h = (ps.rc_paint.bottom - ps.rc_paint.top).max(0);
            if w > 0 && h > 0 {
                let _ = PatBlt(hdc, ps.rc_paint.left, ps.rc_paint.top, w, h, ROP_BLACKNESS);
                painted = true;
            }
        }
        let _ = EndPaint(hwnd.0, &ps);
        if painted && !IN_FRAME_GUARD.swap(true, Ordering::SeqCst) {
            clear_main_redirection_bitmap(hwnd, 0, 0);
            IN_FRAME_GUARD.store(false, Ordering::SeqCst);
        }
        return LRESULT(0);
    }
    if is_dwm_immediate_msg(msg) {
        enforce_frameless_and_clear(hwnd, 0, 0);
        schedule_deferred_frame_clear(hwnd);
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
    let result = if prev != 0 {
        let proc: WNDPROC = std::mem::transmute(prev);
        CallWindowProcW(proc, hwnd, msg, wparam, lparam)
    } else {
        DefWindowProcW(hwnd, msg, wparam, lparam)
    };

    let frame_changed_pos = msg == WM_WINDOWPOSCHANGED_MSG && {
        let wp = lparam.0 as *const WINDOWPOS;
        !wp.is_null() && ((*wp).flags.0 & SWP_FRAMECHANGED.0) != 0
    };
    if (msg == WM_SHOWWINDOW_MSG && wparam.0 != 0)
        || is_theme_or_frame_refresh_msg(msg)
        || frame_changed_pos
    {
        enforce_frameless_and_clear(hwnd, 0, 0);
        schedule_deferred_frame_clear(hwnd);
    }

    result
}

fn install_top_dock_hook(hwnd_raw: isize) {
    if hwnd_raw == 0 {
        return;
    }
    let hwnd = HWND(hwnd_raw as *mut c_void);
    unsafe {
        let current_style = GetWindowLongPtrW(hwnd, GWL_STYLE) as u32;
        let current_visible = current_style & WS_VISIBLE.0;
        let new_style = (current_style & !frame_strip_style_mask())
            | (WS_POPUP | WS_CLIPCHILDREN | WS_CLIPSIBLINGS).0
            | current_visible;

        let current_ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        let new_ex = (current_ex & !WS_EX_FRAME_MASK) | WS_EX_TOOLWINDOW_BIT;

        let mut frame_dirty = false;
        if new_style != current_style {
            SetWindowLongPtrW(hwnd, GWL_STYLE, new_style as isize);
            frame_dirty = true;
        }
        if new_ex != current_ex {
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, new_ex as isize);
            frame_dirty = true;
        }

        if PREV_WNDPROC.load(Ordering::SeqCst) == 0 {
            let prev =
                SetWindowLongPtrW(hwnd, GWLP_WNDPROC, top_dock_wndproc as *const () as isize);
            PREV_WNDPROC.store(prev, Ordering::SeqCst);
            frame_dirty = true;
        }

        if frame_dirty {
            disable_dwm_nc_rendering(hwnd);
            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE
                    | SWP_NOSIZE
                    | SWP_NOZORDER
                    | SWP_NOACTIVATE
                    | SWP_FRAMECHANGED
                    | SWP_NOCOPYBITS,
            );
            enforce_frameless_and_clear(hwnd, 0, 0);
            schedule_deferred_frame_clear(hwnd);
        }
    }
}

fn default_true() -> bool {
    true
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
    #[serde(default = "default_bar_zoom")]
    bar_zoom: f64,
    #[serde(default)]
    bar_zoom_auto: bool,
}

impl Default for PersistedSettings {
    fn default() -> Self {
        Self {
            preferred_monitor_id: None,
            start_in_ultra_compact: false,
            hide_in_fullscreen: true,
            global_hotkeys_enabled: true,
            hotkey_bindings: HotkeyBindings::default(),
            bar_zoom: 1.0,
            bar_zoom_auto: false,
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
    pub bar_zoom: f64,
    pub bar_zoom_auto: bool,
    pub effective_bar_zoom: f64,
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
                    format!(
                        "Schermo {} ({}×{}) · Principale",
                        idx + 1,
                        sz.width,
                        sz.height
                    )
                } else {
                    format!("Schermo {} ({}×{})", idx + 1, sz.width, sz.height)
                },
                is_primary: *is_prim,
                width: sz.width,
                height: sz.height,
            }
        })
        .collect();

    let effective_bar_zoom = monitors_list
        .iter()
        .find(|(id, _, _)| id == &active_id)
        .or_else(|| monitors_list.first())
        .map(|(_, mon, _)| {
            let sz = mon.size();
            resolve_effective_bar_zoom(
                persisted.bar_zoom,
                persisted.bar_zoom_auto,
                sz.width,
                sz.height,
                mon.scale_factor(),
            )
        })
        .unwrap_or_else(|| clamp_bar_zoom(persisted.bar_zoom));

    SystemSettingsPayload {
        autostart: is_autostart_enabled(),
        start_in_ultra_compact: persisted.start_in_ultra_compact,
        ultra_compact_active: is_widgets_paused(),
        hide_in_fullscreen: persisted.hide_in_fullscreen,
        global_hotkeys_enabled: is_hotkeys_enabled(),
        hotkey_bindings: get_hotkey_bindings(),
        active_monitor_id: active_id,
        monitors: items,
        bar_zoom: clamp_bar_zoom(persisted.bar_zoom),
        bar_zoom_auto: persisted.bar_zoom_auto,
        effective_bar_zoom,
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
    let (bar_zoom, bar_zoom_auto) = {
        let s = state.settings.lock().unwrap();
        (clamp_bar_zoom(s.bar_zoom), s.bar_zoom_auto)
    };
    let monitor_scale = target_mon.scale_factor();
    let mon_pos = target_mon.position();
    let mon_size = target_mon.size();
    let effective_bar_zoom = resolve_effective_bar_zoom(
        bar_zoom,
        bar_zoom_auto,
        mon_size.width,
        mon_size.height,
        monitor_scale,
    );
    let zoom_bits = effective_bar_zoom.to_bits();
    if LAST_APPLIED_BAR_ZOOM_BITS.load(Ordering::Relaxed) != zoom_bits
        && window.set_zoom(effective_bar_zoom).is_ok()
    {
        LAST_APPLIED_BAR_ZOOM_BITS.store(zoom_bits, Ordering::Relaxed);
    }
    let effective_scale = monitor_scale * effective_bar_zoom;

    let canvas_width_px = ((CANVAS_WIDTH_LOGICAL * effective_bar_zoom) * monitor_scale)
        .round()
        .min(mon_size.width as f64)
        .max(320.0) as i32;
    let canvas_height_px = ((CANVAS_HEIGHT_LOGICAL * effective_bar_zoom) * monitor_scale)
        .round()
        .min(mon_size.height as f64)
        .max(120.0) as i32;

    let win_x_px = mon_pos.x + ((mon_size.width as i32) - canvas_width_px).max(0) / 2;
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
            let main_hwnd = HWND(hwnd_raw as *mut c_void);
            let _ = SetWindowPos(
                main_hwnd,
                HWND_TOPMOST,
                win_x_px,
                win_y_px,
                canvas_width_px,
                canvas_height_px,
                SWP_NOACTIVATE,
            );
            enforce_frameless_and_clear(main_hwnd, canvas_width_px, canvas_height_px);
            schedule_deferred_frame_clear(main_hwnd);
        }
    }

    if let Ok(mut tf) = state.transform.lock() {
        *tf = WindowTransform {
            hwnd_raw,
            origin_x_px: win_x_px,
            origin_y_px: win_y_px,
            scale_factor: effective_scale,
        };
    }

    sync_backdrop_window_transform(
        Some(window.app_handle()),
        hwnd_raw,
        win_x_px,
        win_y_px,
        canvas_width_px,
        canvas_height_px,
        effective_scale,
    );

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

    Ok(build_system_payload(&monitors_list, active_id, &persisted))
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

#[tauri::command]
fn set_bar_zoom(
    zoom: f64,
    auto_mode: Option<bool>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<SystemSettingsPayload, String> {
    let safe_zoom = clamp_bar_zoom(zoom);
    let main_win = app
        .get_webview_window("main")
        .ok_or_else(|| "Finestra principale non trovata".to_string())?;
    let preferred_id = {
        let mut settings = state.settings.lock().unwrap();
        let mut changed = false;
        let next_auto = auto_mode.unwrap_or(settings.bar_zoom_auto);
        if settings.bar_zoom_auto != next_auto {
            settings.bar_zoom_auto = next_auto;
            changed = true;
        }
        if !next_auto && (settings.bar_zoom - safe_zoom).abs() >= 0.001 {
            settings.bar_zoom = safe_zoom;
            changed = true;
        }
        if changed {
            persist_settings_to_disk(&state, &settings);
        }
        settings.preferred_monitor_id.clone()
    };

    let payload = apply_monitor_layout(&main_win, &state, preferred_id.as_deref())?;
    let _ = app.emit("system:settings", &payload);
    Ok(payload)
}

pub fn show_settings_window(section: Option<String>, app: &AppHandle) -> Result<(), String> {
    let target_section = section.unwrap_or_else(|| "bar".to_string());

    let sys_dark = is_system_dark_mode();

    if let Some(win) = app.get_webview_window("settings") {
        let _ = apply_settings_vibrancy_on_window(&win, sys_dark, "solid");
        if let Err(err) = win.unminimize() {
            eprintln!("[Settings] unminimize fallito: {err}");
        }
        let _ = win.set_always_on_top(false);
        win.show()
            .map_err(|e| format!("Impossibile mostrare la finestra impostazioni: {e}"))?;
        if let Err(err) = win.set_focus() {
            eprintln!("[Settings] set_focus fallito: {err}");
        }
        let _ = app.emit("settings:select-section", &target_section);
        return Ok(());
    }

    let url =
        WebviewUrl::App(format!("index.html?window=settings&section={target_section}").into());
    let win = WebviewWindowBuilder::new(app, "settings", url)
        .title("Impostazioni · Dynamic Island")
        .inner_size(790.0, 570.0)
        .min_inner_size(660.0, 460.0)
        .resizable(true)
        .decorations(true)
        .transparent(false)
        .disable_drag_drop_handler()
        .center()
        .visible(false)
        .build()
        .map_err(|e| format!("Impossibile aprire la finestra impostazioni: {e}"))?;

    let _ = apply_settings_vibrancy_on_window(&win, sys_dark, "solid");
    win.show()
        .map_err(|e| format!("Impossibile mostrare la finestra impostazioni: {e}"))?;

    if let Err(err) = win.set_focus() {
        eprintln!("[Settings] set_focus fallito: {err}");
    }
    Ok(())
}

// Comando asincrono per evitare qualsiasi deadlock WebView2 se la finestra deve essere ricreata
#[tauri::command]
async fn open_settings_window(section: Option<String>, app: AppHandle) -> Result<(), String> {
    show_settings_window(section, &app)
}

#[tauri::command]
fn update_interactive_bounds(rect: LogicalRect, state: State<'_, AppState>) {
    if let Ok(mut bounds) = state.hit_box.lock() {
        *bounds = rect;
    }
}

pub fn exit_application(app: &AppHandle) {
    LOCK_ACTIVE.store(false, Ordering::SeqCst);
    shutdown_notch_backdrop();
    app.exit(0);
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    exit_application(&app);
}

struct SingleInstanceGuard(isize);

impl Drop for SingleInstanceGuard {
    fn drop(&mut self) {
        if self.0 != 0 {
            unsafe {
                let _ = CloseHandle(HANDLE(self.0 as *mut c_void));
            }
        }
    }
}

/// Impedisce l'avvio di istanze duplicate sovrapposte di `win-dynamic-island.exe`.
fn acquire_single_instance_guard() -> Option<SingleInstanceGuard> {
    unsafe {
        match CreateMutexW(None, false, w!("Local\\WinDynamicIsland_SingleInstance_v1")) {
            Ok(handle) => {
                if GetLastError() == ERROR_ALREADY_EXISTS {
                    let _ = CloseHandle(handle);
                    None
                } else {
                    Some(SingleInstanceGuard(handle.0 as isize))
                }
            }
            Err(_) => Some(SingleInstanceGuard(0)),
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let Some(_single_instance_guard) = acquire_single_instance_guard() else {
        eprintln!("[WDI] Un'altra istanza di Win Dynamic Island è già in esecuzione.");
        return;
    };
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
            set_settings_window_vibrancy,
            get_notch_acrylic_status,
            update_notch_backdrop_geometry,
            update_interactive_bounds,
            start_native_file_drag,
            quit_app,
            get_system_settings,
            toggle_autostart,
            set_start_in_ultra_compact,
            set_ultra_compact_mode,
            set_hide_in_fullscreen_mode,
            set_global_hotkeys_mode,
            update_hotkey_bindings,
            set_target_monitor,
            set_bar_zoom,
            get_media_state,
            get_media_lyrics,
            retry_media_lyrics,
            get_tvitalia_icons_cache,
            sync_tvitalia_icons,
            get_radiobrowser_catalog_cache,
            search_radio_browser_catalog,
            lookup_italian_radio_streams,
            get_radio_proxy_url,
            probe_radio_stream,
            fetch_radio_now_playing,
            fetch_radio_lyrics,
            get_detected_media_apps,
            scan_media_apps,
            set_media_app_enabled,
            media_toggle_play_pause,
            media_next_track,
            media_prev_track,
            media_stop,
            media_toggle_shuffle,
            media_seek_ms,
            get_sysmon_state,
            set_sysmon_detailed_active,
            kill_process,
            get_network_state,
            set_network_detailed_active,
            set_network_ping_target,
            reset_network_session,
            get_battery_state,
            set_battery_detailed_active,
            set_power_profile,
            set_monitor_brightness,
            get_quickactions_state,
            refresh_quickactions,
            toggle_bluetooth_radio,
            toggle_wifi_radio,
            toggle_airplane_mode,
            empty_system_recycle_bin,
            trigger_quick_system_action,
            get_notes_state,
            add_note_item,
            toggle_note_done,
            toggle_note_pin,
            set_note_tag,
            delete_note_item,
            clear_completed_notes,
            get_recent_files_state,
            set_recent_files_detailed_active,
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
            set_meetings_detailed_active,
            refresh_meetings_state,
            toggle_microphone_mute,
            set_microphone_volume,
            launch_meeting_platform,
            get_whatsapp_state,
            set_whatsapp_detailed_active,
            refresh_whatsapp,
            whatsapp_mark_read,
            whatsapp_mark_all_read,
            whatsapp_clear_all,
            open_whatsapp_app,
            open_contact_action,
            get_google_state,
            get_google_contacts_state,
            refresh_google_contacts,
            save_google_credentials,
            reset_google_local_credentials,
            start_google_oauth,
            google_logout,
            refresh_google,
            set_google_shared_drive_filter,
            set_google_calendar_filter,
            create_google_calendar_event,
            update_google_calendar_event,
            delete_google_calendar_event,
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
            set_dropshelf_clear_on_exit,
            get_lan_share_status,
            start_lan_share_session,
            stop_lan_share_session,
            set_active_drop_target,
            set_ultra_compact_live_pills,
            pick_files_for_tool,
            open_folder_path,
            resize_compress_images,
            convert_images_format,
            images_to_pdf,
            batch_rename_files,
            inspect_pdf_info,
            merge_pdf_files,
            extract_pdf_pages,
            create_zip_archive,
            extract_archive_files,
            get_screenshot_state,
            refresh_screenshots,
            set_screenshot_folder,
            trigger_screenshot_capture,
            open_screenshot_file,
            open_screenshots_folder,
            set_screenshot_detailed_active,
            delete_screenshot_file,
            copy_screenshot_to_clipboard,
            get_clipboard_state,
            paste_clipboard_item,
            toggle_pin_clipboard_item,
            delete_clipboard_item,
            clear_clipboard_history,
            set_clipboard_tracking,
            set_clipboard_save_images,
            set_clipboard_max_items,
            extract_text_from_image,
            ocr_from_picked_image,
            get_bluetooth_battery_devices,
            pick_launcher_target,
            launch_custom_target,
            list_suggested_launcher_apps,
            get_launcher_icons,
            get_translator_config_status,
            save_translator_deepl_key,
            save_translator_mymemory_email,
            detect_translator_language,
            translate_text,
            copy_translation_to_clipboard,
            trigger_voice_dictation,
            fetch_news_bundle,
            get_updater_status,
            check_for_updates,
            install_available_update,
        ])
        .setup(move |app| {
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_updater::Builder::new().build())?;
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

            let lan_share_state = init_lan_share();
            app.manage(lan_share_state);

            let screenshot_state = init_screenshot(app.handle());
            app.manage(screenshot_state);

            let clipboard_state = init_clipboard(app.handle());
            app.manage(clipboard_state);

            let translator_state = init_translator(app.handle());
            app.manage(translator_state);

            let _ = setup_system_tray(app.handle());

            let window = app
                .get_webview_window("main")
                .expect("Finestra 'main' non trovata");

            let state = app.state::<AppState>();
            let _ = apply_monitor_layout(&window, &state, preferred_id.as_deref());
            // Azzerato dopo l'hook WNDPROC e prima di show() così nessun percorso Win32 può disegnare il titolo
            let _ = window.set_title("");

            spawn_cursor_hit_tester(
                window.clone(),
                initial_hit_box.clone(),
                initial_transform.clone(),
            );
            spawn_global_hotkeys(app.handle().clone());

            window.show()?;
            let _ = apply_monitor_layout(&window, &state, preferred_id.as_deref());

            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::ScaleFactorChanged { .. } if window.label() == "main" => {
                if let Some(webview) = window.app_handle().get_webview_window("main") {
                    let state = window.app_handle().state::<AppState>();
                    let preferred = state.settings.lock().unwrap().preferred_monitor_id.clone();
                    if let Ok(payload) =
                        apply_monitor_layout(&webview, &state, preferred.as_deref())
                    {
                        let _ = window.app_handle().emit("system:settings", &payload);
                    }
                }
            }
            WindowEvent::ThemeChanged(_) if window.label() == "main" => {
                if let Ok(handle) = window.window_handle() {
                    if let RawWindowHandle::Win32(win32_handle) = handle.as_raw() {
                        let hwnd = HWND(win32_handle.hwnd.get() as *mut c_void);
                        unsafe {
                            enforce_frameless_and_clear(hwnd, 0, 0);
                            schedule_deferred_frame_clear(hwnd);
                        }
                    }
                }
            }
            WindowEvent::DragDrop(drag_event) if window.label() == "main" => {
                let app = window.app_handle();
                let to_filetools = DROP_TO_FILETOOLS.load(Ordering::SeqCst);
                match drag_event {
                    DragDropEvent::Enter { .. } => {
                        if is_widgets_paused() {
                            set_widgets_paused_state(app, false);
                        }
                        if to_filetools {
                            let _ = app.emit("filetools:drag-over", true);
                        } else {
                            let _ = app.emit("dropshelf:drag-over", true);
                        }
                    }
                    DragDropEvent::Over { .. } => {}
                    DragDropEvent::Drop { paths, .. } => {
                        let _ = app.emit("filetools:drag-over", false);
                        let _ = app.emit("dropshelf:drag-over", false);
                        if !paths.is_empty() {
                            if to_filetools {
                                let str_paths: Vec<String> = paths
                                    .iter()
                                    .map(|p| p.to_string_lossy().to_string())
                                    .collect();
                                let _ = app.emit("filetools:files-dropped", str_paths);
                            } else {
                                let _ = append_paths_internal(app, paths);
                                let _ = app.emit("dropshelf:open", ());
                            }
                        }
                    }
                    DragDropEvent::Leave => {
                        let _ = app.emit("filetools:drag-over", false);
                        let _ = app.emit("dropshelf:drag-over", false);
                    }
                    _ => {}
                }
            }
            _ => {}
        })
        .build(tauri::generate_context!())
        .expect("Errore durante la build dell'applicazione Tauri");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            LOCK_ACTIVE.store(false, Ordering::SeqCst);
            shutdown_notch_backdrop();
            clear_dropshelf_on_exit(app_handle);
            shutdown_lan_share_on_exit(app_handle);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::clamp_bar_zoom;

    #[test]
    fn clamps_and_rounds_bar_zoom_safely() {
        assert_eq!(clamp_bar_zoom(f64::NAN), 1.0);
        assert_eq!(clamp_bar_zoom(f64::INFINITY), 1.0);
        assert_eq!(clamp_bar_zoom(0.2), 0.75);
        assert_eq!(clamp_bar_zoom(2.4), 1.5);
        assert_eq!(clamp_bar_zoom(1.154), 1.15);
        assert_eq!(clamp_bar_zoom(1.25), 1.25);
    }

    #[test]
    fn computes_auto_bar_zoom_for_standard_hidpi_and_4k_monitors() {
        use super::{compute_auto_bar_zoom, resolve_effective_bar_zoom};

        // Display standard 100% DPI: mai sotto 1.0 per preservare la nitidezza dei font >= 10px
        assert_eq!(compute_auto_bar_zoom(1366, 768, 1.0), 1.0);
        assert_eq!(compute_auto_bar_zoom(1920, 1080, 1.0), 1.0);
        assert_eq!(compute_auto_bar_zoom(2560, 1440, 1.0), 1.15);
        assert_eq!(compute_auto_bar_zoom(3440, 1440, 1.0), 1.15);
        assert_eq!(compute_auto_bar_zoom(3840, 2160, 1.0), 1.35);

        // Portatili e schermi HiDPI (>= 125%): riduzione controllata 0.85-0.95
        assert_eq!(compute_auto_bar_zoom(1920, 1080, 1.25), 0.9);
        assert_eq!(compute_auto_bar_zoom(1920, 1080, 1.5), 0.85);
        assert_eq!(compute_auto_bar_zoom(2880, 1800, 2.0), 0.85);
        assert_eq!(compute_auto_bar_zoom(3840, 2160, 1.5), 1.15);
        assert_eq!(compute_auto_bar_zoom(3840, 2160, 2.0), 1.0);
        assert_eq!(compute_auto_bar_zoom(3840, 2160, 2.25), 0.95);

        // Valori degeneri
        assert_eq!(compute_auto_bar_zoom(0, 1080, 1.0), 1.0);
        assert_eq!(compute_auto_bar_zoom(1920, 1080, f64::NAN), 1.0);

        // Risoluzione effettiva in modalità manuale vs auto
        assert_eq!(
            resolve_effective_bar_zoom(1.25, false, 1920, 1080, 1.25),
            1.25
        );
        assert_eq!(
            resolve_effective_bar_zoom(1.25, true, 1920, 1080, 1.25),
            0.9
        );
    }

    #[test]
    fn classifies_theme_and_dwm_refresh_messages_accurately() {
        use super::{is_dwm_immediate_msg, is_theme_or_frame_refresh_msg};

        assert!(is_dwm_immediate_msg(0x031E));
        assert!(is_dwm_immediate_msg(0x031F));
        assert!(!is_dwm_immediate_msg(0x031A));

        for msg in [0x0015, 0x001A, 0x007E, 0x02E0, 0x031A, 0x0320] {
            assert!(
                is_theme_or_frame_refresh_msg(msg),
                "expected refresh msg 0x{msg:X}"
            );
        }
        assert!(!is_theme_or_frame_refresh_msg(0x000F));
        assert!(!is_theme_or_frame_refresh_msg(0x0084));
        assert!(!is_theme_or_frame_refresh_msg(0x0113));
    }
}
