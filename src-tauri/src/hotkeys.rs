use crate::plugins::screenshot::trigger_screenshot_capture;
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    RegisterHotKey, UnregisterHotKey, HOT_KEY_MODIFIERS, MOD_ALT, MOD_CONTROL, MOD_NOREPEAT,
    MOD_SHIFT, MOD_WIN,
};
use windows::Win32::UI::WindowsAndMessaging::{PeekMessageW, MSG, PM_REMOVE, WM_HOTKEY};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct HotkeyBindings {
    pub spotlight: String,
    pub clipboard: String,
    pub notes: String,
    pub screenshot: String,
    pub ultra_compact: String,
}

impl Default for HotkeyBindings {
    fn default() -> Self {
        Self {
            spotlight: "Alt+Space".to_string(),
            clipboard: "Alt+V".to_string(),
            notes: "Alt+N".to_string(),
            screenshot: "Alt+Shift+S".to_string(),
            ultra_compact: "Alt+I".to_string(),
        }
    }
}

static HOTKEYS_ENABLED: AtomicBool = AtomicBool::new(true);
static HOTKEYS_DIRTY: AtomicBool = AtomicBool::new(true);
static BINDINGS_STORE: OnceLock<Mutex<HotkeyBindings>> = OnceLock::new();

fn bindings_mutex() -> &'static Mutex<HotkeyBindings> {
    BINDINGS_STORE.get_or_init(|| Mutex::new(HotkeyBindings::default()))
}

const HK_SPOTLIGHT: i32 = 1000;
const HK_CLIPBOARD: i32 = 1001;
const HK_NOTES: i32 = 1002;
const HK_SCREENSHOT: i32 = 1003;
const HK_TOGGLE_BAR: i32 = 1004;

pub fn set_hotkeys_enabled(enabled: bool) {
    HOTKEYS_ENABLED.store(enabled, Ordering::SeqCst);
    HOTKEYS_DIRTY.store(true, Ordering::SeqCst);
}

pub fn is_hotkeys_enabled() -> bool {
    HOTKEYS_ENABLED.load(Ordering::SeqCst)
}

pub fn get_hotkey_bindings() -> HotkeyBindings {
    bindings_mutex().lock().unwrap().clone()
}

pub fn set_hotkey_bindings(bindings: HotkeyBindings) {
    *bindings_mutex().lock().unwrap() = bindings;
    HOTKEYS_DIRTY.store(true, Ordering::SeqCst);
}

fn parse_key_token(token: &str) -> Option<u32> {
    let up = token.trim().to_ascii_uppercase();
    if up.is_empty() {
        return None;
    }
    if up.len() == 1 {
        let ch = up.as_bytes()[0];
        if ch.is_ascii_alphanumeric() {
            return Some(ch as u32);
        }
    }
    if let Some(num_str) = up.strip_prefix('F') {
        if let Ok(fnum) = num_str.parse::<u32>() {
            if (1..=12).contains(&fnum) {
                return Some(0x70 + (fnum - 1));
            }
        }
    }
    match up.as_str() {
        "SPACE" | "SPAZIO" => Some(0x20),
        "TAB" => Some(0x09),
        "ENTER" | "RETURN" | "INVIO" => Some(0x0D),
        "ESC" | "ESCAPE" => Some(0x1B),
        "BACKSPACE" => Some(0x08),
        "DELETE" | "CANC" => Some(0x2E),
        "INSERT" | "INS" => Some(0x2D),
        "HOME" => Some(0x24),
        "END" | "FINE" => Some(0x23),
        "PAGEUP" | "PGUP" => Some(0x21),
        "PAGEDOWN" | "PGDN" => Some(0x22),
        "UP" | "ARROWUP" => Some(0x26),
        "DOWN" | "ARROWDOWN" => Some(0x28),
        "LEFT" | "ARROWLEFT" => Some(0x25),
        "RIGHT" | "ARROWRIGHT" => Some(0x27),
        _ => None,
    }
}

pub fn parse_shortcut_combo(combo: &str) -> Option<(HOT_KEY_MODIFIERS, u32)> {
    let mut mods = MOD_NOREPEAT;
    let mut has_modifier = false;
    let mut vk: Option<u32> = None;

    for raw_part in combo.split('+') {
        let part = raw_part.trim();
        if part.is_empty() {
            continue;
        }
        match part.to_ascii_lowercase().as_str() {
            "alt" => {
                mods |= MOD_ALT;
                has_modifier = true;
            }
            "ctrl" | "control" => {
                mods |= MOD_CONTROL;
                has_modifier = true;
            }
            "shift" | "maiusc" => {
                mods |= MOD_SHIFT;
                has_modifier = true;
            }
            "win" | "meta" | "super" => {
                mods |= MOD_WIN;
                has_modifier = true;
            }
            other => {
                vk = parse_key_token(other);
            }
        }
    }

    if !has_modifier {
        return None;
    }

    vk.map(|code| (HOT_KEY_MODIFIERS(mods.0), code))
}

pub fn spawn_global_hotkeys(app: AppHandle) {
    std::thread::spawn(move || unsafe {
        let unregister_all = || {
            let _ = UnregisterHotKey(None, HK_SPOTLIGHT);
            let _ = UnregisterHotKey(None, HK_CLIPBOARD);
            let _ = UnregisterHotKey(None, HK_NOTES);
            let _ = UnregisterHotKey(None, HK_SCREENSHOT);
            let _ = UnregisterHotKey(None, HK_TOGGLE_BAR);
        };

        let register_from_bindings = |b: &HotkeyBindings| {
            unregister_all();
            let items = [
                (HK_SPOTLIGHT, b.spotlight.as_str()),
                (HK_CLIPBOARD, b.clipboard.as_str()),
                (HK_NOTES, b.notes.as_str()),
                (HK_SCREENSHOT, b.screenshot.as_str()),
                (HK_TOGGLE_BAR, b.ultra_compact.as_str()),
            ];
            for (id, combo) in items {
                if let Some((mods, vk)) = parse_shortcut_combo(combo) {
                    let _ = RegisterHotKey(None, id, mods, vk);
                }
            }
        };

        let mut msg = MSG::default();
        loop {
            if HOTKEYS_DIRTY.swap(false, Ordering::SeqCst) {
                if HOTKEYS_ENABLED.load(Ordering::SeqCst) {
                    let snapshot = get_hotkey_bindings();
                    register_from_bindings(&snapshot);
                } else {
                    unregister_all();
                }
            }

            while PeekMessageW(&mut msg, None, 0, 0, PM_REMOVE).as_bool() {
                if msg.message == WM_HOTKEY && HOTKEYS_ENABLED.load(Ordering::SeqCst) {
                    match msg.wParam.0 as i32 {
                        HK_SPOTLIGHT => {
                            let _ = app.emit("hotkey:open-plugin", "spotlight");
                        }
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_standard_and_italian_key_tokens() {
        assert_eq!(parse_key_token("a"), Some(u32::from(b'A')));
        assert_eq!(parse_key_token(" 9 "), Some(u32::from(b'9')));
        assert_eq!(parse_key_token("F1"), Some(0x70));
        assert_eq!(parse_key_token("f12"), Some(0x7B));
        assert_eq!(parse_key_token("F13"), None);
        assert_eq!(parse_key_token("spazio"), Some(0x20));
        assert_eq!(parse_key_token("invio"), Some(0x0D));
        assert_eq!(parse_key_token("canc"), Some(0x2E));
        assert_eq!(parse_key_token("fine"), Some(0x23));
        assert_eq!(parse_key_token("arrowup"), Some(0x26));
        assert_eq!(parse_key_token(""), None);
        assert_eq!(parse_key_token("sconosciuto"), None);
    }

    #[test]
    fn parses_shortcut_combos_with_required_modifiers() {
        let (mods, vk) = parse_shortcut_combo("Alt+Space").expect("valid Alt+Space");
        assert_eq!(mods.0, MOD_NOREPEAT.0 | MOD_ALT.0);
        assert_eq!(vk, 0x20);

        let (mods, vk) = parse_shortcut_combo("Ctrl + Maiusc + s").expect("valid Ctrl+Shift+S");
        assert_eq!(mods.0, MOD_NOREPEAT.0 | MOD_CONTROL.0 | MOD_SHIFT.0);
        assert_eq!(vk, u32::from(b'S'));

        let (mods, vk) = parse_shortcut_combo("Win+F5").expect("valid Win+F5");
        assert_eq!(mods.0, MOD_NOREPEAT.0 | MOD_WIN.0);
        assert_eq!(vk, 0x74);
    }

    #[test]
    fn rejects_combos_without_modifier_or_valid_key() {
        assert!(parse_shortcut_combo("Space").is_none());
        assert!(parse_shortcut_combo("Alt+Ctrl").is_none());
        assert!(parse_shortcut_combo("Alt+NonEsiste").is_none());
        assert!(parse_shortcut_combo("   ").is_none());
    }
}
