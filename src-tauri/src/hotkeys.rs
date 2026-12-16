use crate::plugins::screenshot::trigger_screenshot_capture;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    RegisterHotKey, UnregisterHotKey, HOT_KEY_MODIFIERS, MOD_ALT, MOD_NOREPEAT, MOD_SHIFT,
};
use windows::Win32::UI::WindowsAndMessaging::{
    PeekMessageW, MSG, PM_REMOVE, WM_HOTKEY,
};

static HOTKEYS_ENABLED: AtomicBool = AtomicBool::new(true);

const HK_CLIPBOARD: i32 = 1001; // Alt + V
const HK_NOTES: i32 = 1002;     // Alt + N
const HK_SCREENSHOT: i32 = 1003; // Alt + Shift + S
const HK_TOGGLE_BAR: i32 = 1004; // Alt + I

pub fn set_hotkeys_enabled(enabled: bool) {
    HOTKEYS_ENABLED.store(enabled, Ordering::SeqCst);
}

pub fn is_hotkeys_enabled() -> bool {
    HOTKEYS_ENABLED.load(Ordering::SeqCst)
}

pub fn spawn_global_hotkeys(app: AppHandle) {
    std::thread::spawn(move || unsafe {
        let mut registered = false;

        let register_all = || -> bool {
            let ok1 = RegisterHotKey(
                None,
                HK_CLIPBOARD,
                HOT_KEY_MODIFIERS((MOD_ALT | MOD_NOREPEAT).0),
                0x56, // 'V'
            )
            .is_ok();
            let ok2 = RegisterHotKey(
                None,
                HK_NOTES,
                HOT_KEY_MODIFIERS((MOD_ALT | MOD_NOREPEAT).0),
                0x4E, // 'N'
            )
            .is_ok();
            let ok3 = RegisterHotKey(
                None,
                HK_SCREENSHOT,
                HOT_KEY_MODIFIERS((MOD_ALT | MOD_SHIFT | MOD_NOREPEAT).0),
                0x53, // 'S'
            )
            .is_ok();
            let ok4 = RegisterHotKey(
                None,
                HK_TOGGLE_BAR,
                HOT_KEY_MODIFIERS((MOD_ALT | MOD_NOREPEAT).0),
                0x49, // 'I'
            )
            .is_ok();
            ok1 || ok2 || ok3 || ok4
        };

        let unregister_all = || {
            let _ = UnregisterHotKey(None, HK_CLIPBOARD);
            let _ = UnregisterHotKey(None, HK_NOTES);
            let _ = UnregisterHotKey(None, HK_SCREENSHOT);
            let _ = UnregisterHotKey(None, HK_TOGGLE_BAR);
        };

        if HOTKEYS_ENABLED.load(Ordering::SeqCst) {
            registered = register_all();
        }

        let mut msg = MSG::default();
        loop {
            let want_enabled = HOTKEYS_ENABLED.load(Ordering::SeqCst);
            if want_enabled && !registered {
                registered = register_all();
            } else if !want_enabled && registered {
                unregister_all();
                registered = false;
            }

            while PeekMessageW(&mut msg, None, 0, 0, PM_REMOVE).as_bool() {
                if msg.message == WM_HOTKEY && want_enabled {
                    match msg.wParam.0 as i32 {
                        HK_CLIPBOARD => {
                            let _ = app.emit("hotkey:open-plugin", "clipboard");
                        }
                        HK_NOTES => {
                            let _ = app.emit("hotkey:open-plugin", "notes");
                        }
                        HK_SCREENSHOT => {
                            trigger_screenshot_capture();
                        }
                        HK_TOGGLE_BAR => {
                            let _ = app.emit("hotkey:toggle-ultra-compact", ());
                        }
                        _ => {}
                    }
                }
            }

            std::thread::sleep(Duration::from_millis(35));
        }
    });
}
