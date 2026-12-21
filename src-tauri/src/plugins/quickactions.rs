use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};
use windows::core::w;
use windows::Devices::Radios::{Radio, RadioKind, RadioState};
use windows::Win32::Foundation::{LPARAM, WPARAM};
use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};
use windows::Win32::System::Power::SetSuspendState;
use windows::Win32::System::Shutdown::LockWorkStation;
use windows::Win32::UI::Shell::{
    SHEmptyRecycleBinW, SHQueryRecycleBinW, SHERB_NOCONFIRMATION, SHERB_NOPROGRESSUI,
    SHERB_NOSOUND, SHQUERYRBINFO,
};
use windows::Win32::UI::WindowsAndMessaging::{
    SendMessageW, HWND_BROADCAST, SC_MONITORPOWER, WM_SYSCOMMAND,
};

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
struct SavedAirplaneSnapshot {
    active: bool,
    restore_wifi: bool,
    restore_bluetooth: bool,
    restore_mobile: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct QuickActionsPayload {
    pub bluetooth_available: bool,
    pub bluetooth_enabled: bool,
    pub wifi_available: bool,
    pub wifi_enabled: bool,
    pub airplane_mode_active: bool,
    pub airplane_restore_hint: Option<String>,
    pub recycle_bin_items: u64,
    pub recycle_bin_size_mb: f64,
}

pub struct QuickActionsState {
    pub current: Arc<Mutex<QuickActionsPayload>>,
    airplane_snapshot: Arc<Mutex<SavedAirplaneSnapshot>>,
    radio_state_path: PathBuf,
}

fn load_airplane_snapshot(path: &Path) -> SavedAirplaneSnapshot {
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

fn save_airplane_snapshot(path: &Path, snap: &SavedAirplaneSnapshot) {
    if let Ok(json) = serde_json::to_string_pretty(snap) {
        let _ = fs::write(path, json);
    }
}

fn format_restore_hint(snap: &SavedAirplaneSnapshot) -> Option<String> {
    if !snap.active {
        return None;
    }
    let mut parts: Vec<&str> = Vec::new();
    if snap.restore_wifi {
        parts.push("Wi-Fi");
    }
    if snap.restore_bluetooth {
        parts.push("Bluetooth");
    }
    if snap.restore_mobile {
        parts.push("Rete mobile");
    }
    if parts.is_empty() {
        None
    } else {
        Some(format!("Ripristina: {}", parts.join(", ")))
    }
}

fn query_recycle_bin_info() -> (u64, f64) {
    let mut info = SHQUERYRBINFO {
        cbSize: std::mem::size_of::<SHQUERYRBINFO>() as u32,
        ..Default::default()
    };
    let ok = unsafe { SHQueryRecycleBinW(None, &mut info).is_ok() };
    if ok {
        let items = info.i64NumItems.max(0) as u64;
        let mb = ((info.i64Size.max(0) as f64 / (1024.0 * 1024.0)) * 10.0).round() / 10.0;
        (items, mb)
    } else {
        (0, 0.0)
    }
}

fn query_radios_state() -> (bool, bool, bool, bool, bool) {
    unsafe {
        let com_ok = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let res = (|| {
            let op = Radio::GetRadiosAsync().ok()?;
            let radios = op.get().ok()?;
            let count = radios.Size().unwrap_or(0);
            let mut bt_avail = false;
            let mut bt_on = false;
            let mut wifi_avail = false;
            let mut wifi_on = false;
            let mut any_radio = false;
            let mut any_on = false;

            for i in 0..count {
                if let Ok(radio) = radios.GetAt(i) {
                    let is_on = radio.State() == Ok(RadioState::On);
                    if let Ok(kind) = radio.Kind() {
                        if kind == RadioKind::Bluetooth {
                            bt_avail = true;
                            if is_on {
                                bt_on = true;
                            }
                            any_radio = true;
                            if is_on {
                                any_on = true;
                            }
                        } else if kind == RadioKind::WiFi {
                            wifi_avail = true;
                            if is_on {
                                wifi_on = true;
                            }
                            any_radio = true;
                            if is_on {
                                any_on = true;
                            }
                        } else if kind == RadioKind::MobileBroadband {
                            any_radio = true;
                            if is_on {
                                any_on = true;
                            }
                        }
                    }
                }
            }
            let airplane = any_radio && !any_on;
            Some((bt_avail, bt_on, wifi_avail, wifi_on, airplane))
        })();
        if com_ok {
            CoUninitialize();
        }
        res.unwrap_or((false, false, false, false, false))
    }
}

fn read_quick_actions_payload(snapshot: &SavedAirplaneSnapshot) -> QuickActionsPayload {
    let (
        bluetooth_available,
        bluetooth_enabled,
        wifi_available,
        wifi_enabled,
        airplane_mode_active,
    ) = query_radios_state();
    let (recycle_bin_items, recycle_bin_size_mb) = query_recycle_bin_info();
    let airplane_restore_hint = if airplane_mode_active {
        format_restore_hint(snapshot)
    } else {
        None
    };
    QuickActionsPayload {
        bluetooth_available,
        bluetooth_enabled,
        wifi_available,
        wifi_enabled,
        airplane_mode_active,
        airplane_restore_hint,
        recycle_bin_items,
        recycle_bin_size_mb,
    }
}

fn toggle_single_radio_kind(kind: RadioKind) -> Result<(bool, bool), String> {
    unsafe {
        let com_ok = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let inner = (|| -> Result<(bool, bool), String> {
            let op = Radio::GetRadiosAsync()
                .map_err(|e| format!("Impossibile accedere alle radio di sistema: {e}"))?;
            let radios = op
                .get()
                .map_err(|e| format!("Errore lettura adattatori radio: {e}"))?;
            let count = radios.Size().unwrap_or(0);
            let mut toggled = false;
            let mut turned_on = false;

            for i in 0..count {
                if let Ok(radio) = radios.GetAt(i) {
                    if radio.Kind() == Ok(kind) {
                        let currently_on = radio.State() == Ok(RadioState::On);
                        let target = if currently_on {
                            RadioState::Off
                        } else {
                            RadioState::On
                        };
                        if let Ok(set_op) = radio.SetStateAsync(target) {
                            let _ = set_op.get();
                            toggled = true;
                            if target == RadioState::On {
                                turned_on = true;
                            }
                        }
                    }
                }
            }
            Ok((toggled, turned_on))
        })();
        if com_ok {
            CoUninitialize();
        }
        inner
    }
}

fn clear_snapshot_if_active(state: &QuickActionsState) -> SavedAirplaneSnapshot {
    let mut guard = state.airplane_snapshot.lock().unwrap();
    if guard.active {
        *guard = SavedAirplaneSnapshot::default();
        save_airplane_snapshot(&state.radio_state_path, &guard);
    }
    guard.clone()
}

pub fn init_quickactions(app: AppHandle) -> QuickActionsState {
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&data_dir);
    let radio_state_path = data_dir.join("quickactions_radio_state.json");
    let initial_snapshot = load_airplane_snapshot(&radio_state_path);

    let current = Arc::new(Mutex::new(QuickActionsPayload::default()));
    let airplane_snapshot = Arc::new(Mutex::new(initial_snapshot));
    let current_clone = current.clone();
    let snap_clone = airplane_snapshot.clone();
    let path_clone = radio_state_path.clone();

    std::thread::spawn(move || {
        // Esegue una sola scansione iniziale in background dopo l'avvio
        std::thread::sleep(Duration::from_millis(800));
        if !crate::is_widgets_paused() {
            let mut snap_val = snap_clone.lock().unwrap().clone();
            let initial = read_quick_actions_payload(&snap_val);
            if !initial.airplane_mode_active && snap_val.active {
                snap_val = SavedAirplaneSnapshot::default();
                *snap_clone.lock().unwrap() = snap_val.clone();
                save_airplane_snapshot(&path_clone, &snap_val);
            }
            *current_clone.lock().unwrap() = initial.clone();
            let _ = app.emit("quickactions:update", &initial);
        }
    });

    QuickActionsState {
        current,
        airplane_snapshot,
        radio_state_path,
    }
}

#[tauri::command]
pub fn get_quickactions_state(state: State<'_, QuickActionsState>) -> QuickActionsPayload {
    state.current.lock().unwrap().clone()
}

#[tauri::command]
pub fn refresh_quickactions(
    app: AppHandle,
    state: State<'_, QuickActionsState>,
) -> QuickActionsPayload {
    let mut snap = state.airplane_snapshot.lock().unwrap().clone();
    let next = read_quick_actions_payload(&snap);
    if !next.airplane_mode_active && snap.active {
        snap = SavedAirplaneSnapshot::default();
        *state.airplane_snapshot.lock().unwrap() = snap;
        save_airplane_snapshot(&state.radio_state_path, &SavedAirplaneSnapshot::default());
    }
    *state.current.lock().unwrap() = next.clone();
    let _ = app.emit("quickactions:update", &next);
    next
}

#[tauri::command]
pub fn toggle_bluetooth_radio(
    app: AppHandle,
    state: State<'_, QuickActionsState>,
) -> Result<QuickActionsPayload, String> {
    let (toggled, turned_on) = toggle_single_radio_kind(RadioKind::Bluetooth)?;
    if !toggled {
        return Err("Nessun adattatore Bluetooth rilevato sul PC".to_string());
    }

    let snap = if turned_on {
        clear_snapshot_if_active(&state)
    } else {
        state.airplane_snapshot.lock().unwrap().clone()
    };

    let next = read_quick_actions_payload(&snap);
    *state.current.lock().unwrap() = next.clone();
    let _ = app.emit("quickactions:update", &next);
    Ok(next)
}

#[tauri::command]
pub fn toggle_wifi_radio(
    app: AppHandle,
    state: State<'_, QuickActionsState>,
) -> Result<QuickActionsPayload, String> {
    let (toggled, turned_on) = toggle_single_radio_kind(RadioKind::WiFi)?;
    if !toggled {
        return Err("Nessun adattatore Wi-Fi rilevato sul PC".to_string());
    }

    let snap = if turned_on {
        clear_snapshot_if_active(&state)
    } else {
        state.airplane_snapshot.lock().unwrap().clone()
    };

    let next = read_quick_actions_payload(&snap);
    *state.current.lock().unwrap() = next.clone();
    let _ = app.emit("quickactions:update", &next);
    Ok(next)
}

#[tauri::command]
pub fn toggle_airplane_mode(
    app: AppHandle,
    state: State<'_, QuickActionsState>,
) -> Result<QuickActionsPayload, String> {
    let prev_snapshot = state.airplane_snapshot.lock().unwrap().clone();

    let outcome: Result<(bool, SavedAirplaneSnapshot), String> = unsafe {
        let com_ok = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let inner = (|| -> Result<(bool, SavedAirplaneSnapshot), String> {
            let op = Radio::GetRadiosAsync()
                .map_err(|e| format!("Impossibile accedere alle radio di sistema: {e}"))?;
            let radios = op
                .get()
                .map_err(|e| format!("Errore lettura adattatori radio: {e}"))?;
            let count = radios.Size().unwrap_or(0);
            let mut list: Vec<(Radio, RadioKind, bool)> = Vec::new();
            let mut wifi_on = false;
            let mut bt_on = false;
            let mut mobile_on = false;

            for i in 0..count {
                if let Ok(radio) = radios.GetAt(i) {
                    if let Ok(kind) = radio.Kind() {
                        if kind == RadioKind::WiFi
                            || kind == RadioKind::Bluetooth
                            || kind == RadioKind::MobileBroadband
                        {
                            let is_on = radio.State() == Ok(RadioState::On);
                            if is_on {
                                if kind == RadioKind::WiFi {
                                    wifi_on = true;
                                } else if kind == RadioKind::Bluetooth {
                                    bt_on = true;
                                } else if kind == RadioKind::MobileBroadband {
                                    mobile_on = true;
                                }
                            }
                            list.push((radio, kind, is_on));
                        }
                    }
                }
            }

            if list.is_empty() {
                return Ok((false, prev_snapshot.clone()));
            }

            let any_on = wifi_on || bt_on || mobile_on;
            let mut changed = false;

            if any_on {
                // Salva esattamente quali radio erano attive prima di spegnerle
                let next_snap = SavedAirplaneSnapshot {
                    active: true,
                    restore_wifi: wifi_on,
                    restore_bluetooth: bt_on,
                    restore_mobile: mobile_on,
                };
                for (radio, _, is_on) in list {
                    if is_on {
                        if let Ok(set_op) = radio.SetStateAsync(RadioState::Off) {
                            let _ = set_op.get();
                            changed = true;
                        }
                    }
                }
                Ok((changed, next_snap))
            } else {
                // Uscita da Modalità Aereo: ripristina solo le radio salvate (fallback: tutte se assente)
                let use_saved = prev_snapshot.active
                    && (prev_snapshot.restore_wifi
                        || prev_snapshot.restore_bluetooth
                        || prev_snapshot.restore_mobile);
                for (radio, kind, _) in list {
                    let should_enable = if use_saved {
                        (kind == RadioKind::WiFi && prev_snapshot.restore_wifi)
                            || (kind == RadioKind::Bluetooth && prev_snapshot.restore_bluetooth)
                            || (kind == RadioKind::MobileBroadband && prev_snapshot.restore_mobile)
                    } else {
                        true
                    };
                    if should_enable {
                        if let Ok(set_op) = radio.SetStateAsync(RadioState::On) {
                            let _ = set_op.get();
                            changed = true;
                        }
                    }
                }
                Ok((changed, SavedAirplaneSnapshot::default()))
            }
        })();
        if com_ok {
            CoUninitialize();
        }
        inner
    };

    let (changed, next_snap) = outcome?;
    if !changed {
        return Err("Nessun adattatore wireless controllabile rilevato sul PC".to_string());
    }

    *state.airplane_snapshot.lock().unwrap() = next_snap.clone();
    save_airplane_snapshot(&state.radio_state_path, &next_snap);

    let next = read_quick_actions_payload(&next_snap);
    *state.current.lock().unwrap() = next.clone();
    let _ = app.emit("quickactions:update", &next);
    Ok(next)
}

#[tauri::command]
pub fn empty_system_recycle_bin(
    app: AppHandle,
    state: State<'_, QuickActionsState>,
) -> Result<QuickActionsPayload, String> {
    let flags = SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND;
    unsafe {
        let _ = SHEmptyRecycleBinW(None, None, flags);
    }
    let snap = state.airplane_snapshot.lock().unwrap().clone();
    let next = read_quick_actions_payload(&snap);
    *state.current.lock().unwrap() = next.clone();
    let _ = app.emit("quickactions:update", &next);
    Ok(next)
}

#[tauri::command]
pub fn trigger_quick_system_action(action: String) -> Result<(), String> {
    match action.as_str() {
        "lock" => unsafe {
            LockWorkStation().map_err(|e| format!("Impossibile bloccare la sessione: {e}"))
        },
        "display_off" => {
            std::thread::spawn(|| {
                std::thread::sleep(Duration::from_millis(280));
                unsafe {
                    let _ = SendMessageW(
                        HWND_BROADCAST,
                        WM_SYSCOMMAND,
                        WPARAM(SC_MONITORPOWER as usize),
                        LPARAM(2),
                    );
                }
            });
            Ok(())
        }
        "sleep" => {
            std::thread::spawn(|| {
                std::thread::sleep(Duration::from_millis(200));
                unsafe {
                    let _ = SetSuspendState(false, false, false);
                }
            });
            Ok(())
        }
        "restart" => {
            Command::new("shutdown")
                .args(["/r", "/t", "0"])
                .spawn()
                .map_err(|e| format!("Errore riavvio sistema: {e}"))?;
            Ok(())
        }
        "settings_network" => {
            let wide = w!("ms-settings:network");
            unsafe {
                windows::Win32::UI::Shell::ShellExecuteW(
                    None,
                    w!("open"),
                    wide,
                    None,
                    None,
                    windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL,
                );
            }
            Ok(())
        }
        "settings_sound" => {
            let wide = w!("ms-settings:sound");
            unsafe {
                windows::Win32::UI::Shell::ShellExecuteW(
                    None,
                    w!("open"),
                    wide,
                    None,
                    None,
                    windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL,
                );
            }
            Ok(())
        }
        "settings_focus" => {
            let wide = w!("ms-settings:quiethours");
            unsafe {
                windows::Win32::UI::Shell::ShellExecuteW(
                    None,
                    w!("open"),
                    wide,
                    None,
                    None,
                    windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL,
                );
            }
            Ok(())
        }
        _ => Err("Azione di sistema non riconosciuta".to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_airplane_restore_hint_only_when_active() {
        let inactive = SavedAirplaneSnapshot {
            active: false,
            restore_wifi: true,
            restore_bluetooth: true,
            restore_mobile: false,
        };
        assert_eq!(format_restore_hint(&inactive), None);

        let active_empty = SavedAirplaneSnapshot {
            active: true,
            ..Default::default()
        };
        assert_eq!(format_restore_hint(&active_empty), None);

        let active = SavedAirplaneSnapshot {
            active: true,
            restore_wifi: true,
            restore_bluetooth: false,
            restore_mobile: true,
        };
        assert_eq!(
            format_restore_hint(&active),
            Some("Ripristina: Wi-Fi, Rete mobile".to_string())
        );
    }

    #[test]
    fn round_trips_airplane_snapshot_json() {
        let orig = SavedAirplaneSnapshot {
            active: true,
            restore_wifi: true,
            restore_bluetooth: true,
            restore_mobile: false,
        };
        let raw = serde_json::to_string(&orig).unwrap();
        let parsed: SavedAirplaneSnapshot = serde_json::from_str(&raw).unwrap();
        assert_eq!(parsed, orig);
    }
}
