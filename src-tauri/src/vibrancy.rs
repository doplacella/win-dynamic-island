use tauri::{AppHandle, Manager, WebviewWindow};

#[cfg(windows)]
mod win {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    use std::ffi::c_void;
    use tauri::WebviewWindow;
    use windows::core::w;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ, REG_DWORD,
    };

    const DWMWA_USE_IMMERSIVE_DARK_MODE: u32 = 20;
    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    const DWMWA_SYSTEMBACKDROP_TYPE: u32 = 38;

    const DWMWCP_ROUND: i32 = 2;
    const DWMSBT_NONE: i32 = 1;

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

    /// Legge il tema reale di Windows (AppsUseLightTheme: 0 = Scuro, 1 = Chiaro).
    pub fn is_system_dark_mode() -> bool {
        let mut hkey = HKEY::default();
        unsafe {
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                w!("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize"),
                0,
                KEY_READ,
                &mut hkey,
            )
            .is_err()
            {
                return false;
            }

            let mut reg_type = REG_DWORD;
            let mut val: u32 = 1;
            let mut size = std::mem::size_of::<u32>() as u32;
            let res = RegQueryValueExW(
                hkey,
                w!("AppsUseLightTheme"),
                None,
                Some(&mut reg_type),
                Some(&mut val as *mut u32 as *mut u8),
                Some(&mut size),
            );
            let _ = RegCloseKey(hkey);

            if res.is_ok() && size == 4 {
                val == 0
            } else {
                false
            }
        }
    }

    /// Mantiene la finestra Impostazioni solida e allineata al tema del dispositivo
    /// senza estendere la trasparenza DWM (evita artefatti di sfondo all'apertura).
    pub fn apply_window_chrome(window: &WebviewWindow, is_dark: bool) -> bool {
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
        let backdrop_none: i32 = DWMSBT_NONE;
        let reset_margins = DwmMargins {
            cx_left_width: 0,
            cx_right_width: 0,
            cy_top_height: 0,
            cy_bottom_height: 0,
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
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_SYSTEMBACKDROP_TYPE,
                (&backdrop_none as *const i32).cast(),
                std::mem::size_of::<i32>() as u32,
            );
            let _ = DwmExtendFrameIntoClientArea(hwnd, &reset_margins);
        }

        false
    }
}

#[cfg(not(windows))]
mod win {
    use tauri::WebviewWindow;
    pub fn is_system_dark_mode() -> bool {
        false
    }
    pub fn apply_window_chrome(_window: &WebviewWindow, _is_dark: bool) -> bool {
        false
    }
}

pub fn is_system_dark_mode() -> bool {
    win::is_system_dark_mode()
}

pub fn apply_settings_vibrancy_on_window(win: &WebviewWindow, is_dark: bool, _mode: &str) -> bool {
    win::apply_window_chrome(win, is_dark)
}

#[tauri::command]
pub fn set_settings_window_vibrancy(_is_dark: bool, _mode: String, app: AppHandle) -> bool {
    let Some(win) = app.get_webview_window("settings") else {
        return false;
    };
    let sys_dark = win::is_system_dark_mode();
    win::apply_window_chrome(&win, sys_dark)
}
