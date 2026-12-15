use serde::Deserialize;
use std::ffi::c_void;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::WebviewWindow;
use windows::Win32::Foundation::{HWND, POINT};
use windows::Win32::Graphics::Gdi::ClientToScreen;
use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;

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

pub fn spawn_cursor_hit_tester(
    window: WebviewWindow,
    hit_box: SharedHitBox,
    transform: SharedWindowTransform,
) {
    std::thread::spawn(move || {
        let mut currently_ignoring = false;

        loop {
            std::thread::sleep(Duration::from_millis(16));

            let mut cursor = POINT::default();
            if unsafe { GetCursorPos(&mut cursor).is_err() } {
                continue;
            }

            let tf = *transform.lock().unwrap();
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
            let pad = 6.0;
            let inside = rel_x >= (rect.x - pad)
                && rel_x <= (rect.x + rect.width + pad)
                && rel_y >= -2.0
                && rel_y <= (rect.y + rect.height + pad);

            let should_ignore = !inside;
            if should_ignore != currently_ignoring {
                if window.set_ignore_cursor_events(should_ignore).is_ok() {
                    currently_ignoring = should_ignore;
                }
            }
        }
    });
}
