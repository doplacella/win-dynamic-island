use serde::Deserialize;
use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{Manager, WebviewWindow};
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
        if matches!(
            cls.as_str(),
            "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd"
        ) {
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

    let m = mon_info.rcMonitor;
    let tol = 2;
    win_rect.left <= m.left + tol
        && win_rect.top <= m.top + tol
        && win_rect.right >= m.right - tol
        && win_rect.bottom >= m.bottom - tol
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

                if want_hide && !hidden_for_fullscreen {
                    if window.hide().is_ok() {
                        hidden_for_fullscreen = true;
                    }
                } else if !want_hide && hidden_for_fullscreen {
                    if window.show().is_ok() {
                        hidden_for_fullscreen = false;
                    }
                }
            }

            if hidden_for_fullscreen {
                continue;
            }

            let is_lbutton_down =
                unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 };

            if !is_lbutton_down {
                if let Some((dock_plugin_id, dock_rel_x)) = crate::take_pending_dock_hover() {
                    crate::complete_dock_from_drag(
                        window.app_handle(),
                        &dock_plugin_id,
                        Some(dock_rel_x),
                    );
                }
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
            let is_left_button_down = unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 };
            let pad = if is_left_button_down { 24.0 } else { 6.0 };
            let effective_h = if is_left_button_down {
                rect.height.max(54.0)
            } else {
                rect.height
            };
            let inside = rel_x >= (rect.x - pad)
                && rel_x <= (rect.x + rect.width + pad)
                && rel_y >= -2.0
                && rel_y <= (rect.y + effective_h + pad);

            let should_ignore = !inside;
            if should_ignore != currently_ignoring
                && window.set_ignore_cursor_events(should_ignore).is_ok()
            {
                currently_ignoring = should_ignore;
            }

            // Cadenza adattiva: 16ms vicino alla barra superiore o durante trascinamenti, 48ms altrove
            let near_top_zone = rel_y <= (rect.y + rect.height + 90.0);
            sleep_ms = if !should_ignore || near_top_zone || is_lbutton_down {
                16
            } else {
                48
            };
        }
    });
}
