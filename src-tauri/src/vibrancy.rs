use tauri::{AppHandle, Manager, WebviewWindow};

#[cfg(windows)]
mod win {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    use std::ffi::c_void;
    use tauri::WebviewWindow;

    const DWMWA_USE_IMMERSIVE_DARK_MODE: u32 = 20;
    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    const DWMWA_SYSTEMBACKDROP_TYPE: u32 = 38;

    const DWMWCP_ROUND: i32 = 2;

    const DWMSBT_AUTO: i32 = 0;
    const DWMSBT_NONE: i32 = 1;
    const DWMSBT_MAINWINDOW: i32 = 2; // Mica
    const DWMSBT_TRANSIENTWINDOW: i32 = 3; // Acrylic

    #[repr(C)]
    struct DwmMargins {
        cx_left_width: i32,
        cx_right_width: i32,
        cy_top_height: i32,
        cy_bottom_height: i32,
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

    pub fn apply_window_vibrancy(window: &WebviewWindow, is_dark: bool, mode: &str) -> bool {
        let Ok(handle) = window.window_handle() else {
            return false;
        };
        let RawWindowHandle::Win32(win32_handle) = handle.as_raw() else {
            return false;
        };
        let hwnd = win32_handle.hwnd.get() as *mut c_void;
        if hwnd.is_null() {
            return false;
        }

        let dark_val: i32 = if is_dark { 1 } else { 0 };
        let corner_val: i32 = DWMWCP_ROUND;

        let backdrop_val: i32 = match mode.trim().to_ascii_lowercase().as_str() {
            "mica" => DWMSBT_MAINWINDOW,
            "acrylic" => DWMSBT_TRANSIENTWINDOW,
            "solid" | "none" => DWMSBT_NONE,
            _ => DWMSBT_AUTO,
        };

        unsafe {
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_USE_IMMERSIVE_DARK_MODE,
                (&dark_val as *const i32).cast(),
                std::mem::size_of::<i32>() as u32,
            );
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                (&corner_val as *const i32).cast(),
                std::mem::size_of::<i32>() as u32,
            );

            if backdrop_val == DWMSBT_NONE {
                let reset_margins = DwmMargins {
                    cx_left_width: 0,
                    cx_right_width: 0,
                    cy_top_height: 0,
                    cy_bottom_height: 0,
                };
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_SYSTEMBACKDROP_TYPE,
                    (&backdrop_val as *const i32).cast(),
                    std::mem::size_of::<i32>() as u32,
                );
                let _ = DwmExtendFrameIntoClientArea(hwnd, &reset_margins);
                return false;
            }

            let hr_backdrop = DwmSetWindowAttribute(
                hwnd,
                DWMWA_SYSTEMBACKDROP_TYPE,
                (&backdrop_val as *const i32).cast(),
                std::mem::size_of::<i32>() as u32,
            );
            if hr_backdrop != 0 {
                // Windows 10 o build precedente a Win11 22H2: fallback pulito solido
                return false;
            }

            let full_glass = DwmMargins {
                cx_left_width: -1,
                cx_right_width: -1,
                cy_top_height: -1,
                cy_bottom_height: -1,
            };
            let hr_margins = DwmExtendFrameIntoClientArea(hwnd, &full_glass);
            hr_margins == 0
        }
    }
}

#[cfg(not(windows))]
mod win {
    use tauri::WebviewWindow;
    pub fn apply_window_vibrancy(_window: &WebviewWindow, _is_dark: bool, _mode: &str) -> bool {
        false
    }
}

pub fn apply_settings_vibrancy_on_window(win: &WebviewWindow, is_dark: bool, mode: &str) -> bool {
    win::apply_window_vibrancy(win, is_dark, mode)
}

#[tauri::command]
pub fn set_settings_window_vibrancy(is_dark: bool, mode: String, app: AppHandle) -> bool {
    let Some(win) = app.get_webview_window("settings") else {
        return false;
    };
    win::apply_window_vibrancy(&win, is_dark, &mode)
}
