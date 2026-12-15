use std::ffi::c_void;
use std::mem::size_of;
use windows::Win32::Foundation::{HWND, LPARAM, RECT};
use windows::Win32::UI::Shell::{
    SHAppBarMessage, ABE_TOP, ABM_NEW, ABM_QUERYPOS, ABM_REMOVE, ABM_SETPOS, APPBARDATA,
};
use windows::Win32::UI::WindowsAndMessaging::WM_USER;

pub const APPBAR_CALLBACK_MSG: u32 = WM_USER + 101;

pub struct AppBarManager {
    hwnd_raw: isize,
    monitor_left_px: i32,
    monitor_top_px: i32,
    monitor_width_px: i32,
    reserved_height_px: i32,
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
        }

        let manager = Self {
            hwnd_raw,
            monitor_left_px,
            monitor_top_px,
            monitor_width_px,
            reserved_height_px,
        };
        manager.apply_pos();
        manager
    }

    pub fn apply_pos(&self) {
        if self.hwnd_raw == 0 {
            return;
        }
        let mut abd = Self::create_appbar_data(self.hwnd_raw);
        abd.rc = RECT {
            left: self.monitor_left_px,
            top: self.monitor_top_px,
            right: self.monitor_left_px + self.monitor_width_px,
            bottom: self.monitor_top_px + self.reserved_height_px,
        };

        unsafe {
            SHAppBarMessage(ABM_QUERYPOS, &mut abd);
            abd.rc.top = self.monitor_top_px;
            abd.rc.bottom = self.monitor_top_px + self.reserved_height_px;
            SHAppBarMessage(ABM_SETPOS, &mut abd);
        }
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