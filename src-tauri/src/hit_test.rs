use serde::Deserialize;
use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::WebviewWindow;
use windows::Win32::Foundation::{HWND, POINT, RECT};
use windows::Win32::Graphics::Gdi::{
    ClientToScreen, GetMonitorInfoW, MonitorFromPoint, MonitorFromWindow, MONITORINFO,
    MONITOR_DEFAULTTONEAREST, MONITOR_DEFAULTTONULL,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
use windows::Win32::UI::WindowsAndMessaging::{
    GetClassNameW, GetCursorPos, GetForegroundWindow, GetWindowRect, GetWindowThreadProcessId,
    IsIconic, IsWindowVisible,
};

static HIDE_IN_FULLSCREEN: AtomicBool = AtomicBool::new(true);

pub fn set_hide_in_fullscreen(enabled: bool) {
    HIDE_IN_FULLSCREEN.store(enabled, Ordering::SeqCst);
}

#[derive(Debug, Clone, Copy, Default, Deserialize)]
pub struct LogicalRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Copy)]
pub struct WindowTransform {
    pub hwnd_raw: isize,
    pub origin_x_px: i32,
    pub origin_y_px: i32,
    pub scale_factor: f64,
}

pub type SharedHitBox = Arc<Mutex<LogicalRect>>;
pub type SharedWindowTransform = Arc<Mutex<WindowTransform>>;

fn is_shell_window_class(class_name: &str) -> bool {
    matches!(
        class_name,
        "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd"
    )
}

fn is_rect_covering_monitor(win: RECT, mon: RECT, tolerance: i32) -> bool {
    win.left <= mon.left + tolerance
        && win.top <= mon.top + tolerance
        && win.right >= mon.right - tolerance
        && win.bottom >= mon.bottom - tolerance
}

fn evaluate_cursor_hit(
    rel_x: f64,
    rel_y: f64,
    rect: LogicalRect,
    is_left_button_down: bool,
) -> (bool, u64) {
    let pad_x = if is_left_button_down { 48.0 } else { 6.0 };
    let pad_y = if is_left_button_down { 36.0 } else { 6.0 };
    let effective_h = if is_left_button_down {
        rect.height.max(76.0)
    } else {
        rect.height
    };
    let inside = rel_x >= (rect.x - pad_x)
        && rel_x <= (rect.x + rect.width + pad_x)
        && rel_y >= -4.0
        && rel_y <= (rect.y + effective_h + pad_y);
    let near_top_zone = rel_y <= (rect.y + effective_h + 140.0);
    let sleep_ms = if inside || near_top_zone || is_left_button_down {
        16
    } else {
        48
    };
    (inside, sleep_ms)
}

unsafe fn is_foreground_fullscreen_on_monitor(
    own_hwnd_raw: isize,
    origin_x_px: i32,
    origin_y_px: i32,
) -> bool {
    let fg = GetForegroundWindow();
    if fg.0.is_null() || (fg.0 as isize) == own_hwnd_raw {
        return false;
    }
    if !IsWindowVisible(fg).as_bool() || IsIconic(fg).as_bool() {
        return false;
    }

    // Esclude le finestre di sistema della shell Windows (Desktop e Taskbar)
    let mut class_buf = [0u16; 64];
    let len = GetClassNameW(fg, &mut class_buf) as usize;
    if len > 0 {
        let cls = String::from_utf16_lossy(&class_buf[..len]);
        if is_shell_window_class(&cls) {
            return false;
        }
    }

    // Esclude altre finestre appartenenti allo stesso processo (es. finestra Impostazioni)
    if own_hwnd_raw != 0 {
        let mut own_pid = 0u32;
        let mut fg_pid = 0u32;
        GetWindowThreadProcessId(HWND(own_hwnd_raw as *mut c_void), Some(&mut own_pid));
        GetWindowThreadProcessId(fg, Some(&mut fg_pid));
        if own_pid != 0 && own_pid == fg_pid {
            return false;
        }
    }

    let our_mon = MonitorFromPoint(
        POINT {
            x: origin_x_px + 20,
            y: origin_y_px + 10,
        },
        MONITOR_DEFAULTTONEAREST,
    );
    let fg_mon = MonitorFromWindow(fg, MONITOR_DEFAULTTONULL);
    if fg_mon.is_invalid() || fg_mon != our_mon {
        return false;
    }

    let mut win_rect = RECT::default();
    if GetWindowRect(fg, &mut win_rect).is_err() {
        return false;
    }

    let mut mon_info = MONITORINFO {
        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
        ..Default::default()
    };
    if !GetMonitorInfoW(our_mon, &mut mon_info).as_bool() {
        return false;
    }

    is_rect_covering_monitor(win_rect, mon_info.rcMonitor, 2)
}

pub fn spawn_cursor_hit_tester(
    window: WebviewWindow,
    hit_box: SharedHitBox,
    transform: SharedWindowTransform,
) {
    std::thread::spawn(move || {
        let mut currently_ignoring = false;
        let mut hidden_for_fullscreen = false;
        let mut last_fs_check = Instant::now();
        let mut sleep_ms = 16u64;

        loop {
            std::thread::sleep(Duration::from_millis(sleep_ms));

            let tf = *transform.lock().unwrap();

            // Controllo schermo intero ogni ~220ms
            if last_fs_check.elapsed() >= Duration::from_millis(220) {
                last_fs_check = Instant::now();
                let want_hide = HIDE_IN_FULLSCREEN.load(Ordering::SeqCst)
                    && unsafe {
                        is_foreground_fullscreen_on_monitor(
                            tf.hwnd_raw,
                            tf.origin_x_px,
                            tf.origin_y_px,
                        )
                    };

                if want_hide && !hidden_for_fullscreen && window.hide().is_ok() {
                    hidden_for_fullscreen = true;
                    crate::acrylic::set_backdrop_fullscreen_hidden(true);
                } else if !want_hide && hidden_for_fullscreen && window.show().is_ok() {
                    hidden_for_fullscreen = false;
                    crate::acrylic::set_backdrop_fullscreen_hidden(false);
                }
            }

            if hidden_for_fullscreen {
                continue;
            }

            let mut cursor = POINT::default();
            if unsafe { GetCursorPos(&mut cursor).is_err() } {
                continue;
            }

            let (origin_x, origin_y) = if tf.hwnd_raw != 0 {
                let mut client_pt = POINT { x: 0, y: 0 };
                let ok = unsafe {
                    ClientToScreen(HWND(tf.hwnd_raw as *mut c_void), &mut client_pt).as_bool()
                };
                if ok {
                    (client_pt.x, client_pt.y)
                } else {
                    (tf.origin_x_px, tf.origin_y_px)
                }
            } else {
                (tf.origin_x_px, tf.origin_y_px)
            };

            let rel_x = (cursor.x - origin_x) as f64 / tf.scale_factor;
            let rel_y = (cursor.y - origin_y) as f64 / tf.scale_factor;

            let rect = *hit_box.lock().unwrap();
            let is_left_button_down =
                unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 };
            let (inside, next_sleep_ms) =
                evaluate_cursor_hit(rel_x, rel_y, rect, is_left_button_down);

            let should_ignore = !inside;
            if should_ignore != currently_ignoring
                && window.set_ignore_cursor_events(should_ignore).is_ok()
            {
                currently_ignoring = should_ignore;
            }

            // Cadenza adattiva: 16ms vicino alla barra superiore o durante trascinamenti di file
            sleep_ms = next_sleep_ms;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn excludes_known_windows_shell_classes_from_fullscreen_detection() {
        for cls in [
            "Progman",
            "WorkerW",
            "Shell_TrayWnd",
            "Shell_SecondaryTrayWnd",
        ] {
            assert!(is_shell_window_class(cls));
        }
        assert!(!is_shell_window_class("Chrome_WidgetWin_1"));
        assert!(!is_shell_window_class("CabinetWClass"));
        assert!(!is_shell_window_class(""));
    }

    #[test]
    fn detects_monitor_fullscreen_coverage_within_tolerance() {
        let mon = RECT {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
        };
        assert!(is_rect_covering_monitor(mon, mon, 2));
        assert!(is_rect_covering_monitor(
            RECT {
                left: 2,
                top: 1,
                right: 1918,
                bottom: 1079,
            },
            mon,
            2
        ));
        assert!(!is_rect_covering_monitor(
            RECT {
                left: 0,
                top: 0,
                right: 1920,
                bottom: 1040,
            },
            mon,
            2
        ));
    }

    #[test]
    fn evaluates_hit_box_padding_drag_expansion_and_polling_cadence() {
        let rect = LogicalRect {
            x: 200.0,
            y: 0.0,
            width: 400.0,
            height: 36.0,
        };
        // Dentro la barra normale -> hit e polling veloce 16ms
        assert_eq!(evaluate_cursor_hit(350.0, 18.0, rect, false), (true, 16));
        // Leggermente sotto la barra -> fuori ma in zona alta (16ms)
        assert_eq!(evaluate_cursor_hit(350.0, 100.0, rect, false), (false, 16));
        // Lontano in basso -> fuori e polling ridotto 48ms
        assert_eq!(evaluate_cursor_hit(350.0, 300.0, rect, false), (false, 48));
        // Durante drag (tasto sinistro premuto): padding e altezza minima 76px
        assert_eq!(evaluate_cursor_hit(160.0, 90.0, rect, true), (true, 16));
        assert_eq!(evaluate_cursor_hit(160.0, 90.0, rect, false), (false, 16));
        // Sopra il margine negativo consentito (-4px)
        assert_eq!(evaluate_cursor_hit(300.0, -5.0, rect, false), (false, 16));
    }
}
