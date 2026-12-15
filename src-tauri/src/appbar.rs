use std::ffi::c_void;
use std::mem::size_of;
use windows::Win32::Foundation::{HWND, LPARAM, RECT};
use windows::Win32::UI::Shell::{
    SHAppBarMessage, ABE_TOP, ABM_NEW, ABM_QUERYPOS, ABM_REMOVE, ABM_SETPOS, APPBARDATA,
};
use windows::Win32::UI::WindowsAndMessaging::WM_USER;

const APPBAR_CALLBACK_MSG: u32 = WM_USER + 101;

pub struct AppBarManager {
    hwnd_raw: isize,
}

impl AppBarManager {
    pub fn register(
        hwnd_raw: isize,
        monitor_left_px: i32,
        monitor_top_px: i32,
        monitor_width_px: i32,
        reserved_height_px: i32,
    ) -> Self {
        let mut abd = Self::create_appbar_data(hwnd_raw);

        unsafe {
            SHAppBarMessage(ABM_NEW, &mut abd);

            abd.rc = RECT {
                left: monitor_left_px,
                top: monitor_top_px,
                right: monitor_left_px + monitor_width_px,
                bottom: monitor_top_px + reserved_height_px,
            };

            SHAppBarMessage(ABM_QUERYPOS, &mut abd);

            abd.rc.top = monitor_top_px;
            abd.rc.bottom = monitor_top_px + reserved_height_px;

            SHAppBarMessage(ABM_SETPOS, &mut abd);
        }

        Self { hwnd_raw }
    }

    pub fn unregister(&self) {
        if self.hwnd_raw == 0 {
            return;
        }
        let mut abd = Self::create_appbar_data(self.hwnd_raw);
        unsafe {
            SHAppBarMessage(ABM_REMOVE, &mut abd);
        }
    }

    fn create_appbar_data(hwnd_raw: isize) -> APPBARDATA {
        APPBARDATA {
            cbSize: size_of::<APPBARDATA>() as u32,
            hWnd: HWND(hwnd_raw as *mut c_void),
            uCallbackMessage: APPBAR_CALLBACK_MSG,
            uEdge: ABE_TOP,
            rc: RECT::default(),
            lParam: LPARAM(0),
        }
    }
}

impl Drop for AppBarManager {
    fn drop(&mut self) {
        self.unregister();
    }
}
