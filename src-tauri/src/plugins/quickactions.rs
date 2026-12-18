use serde::Serialize;
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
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

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct QuickActionsPayload {
    pub bluetooth_available: bool,
    pub bluetooth_enabled: bool,
    pub recycle_bin_items: u64,
    pub recycle_bin_size_mb: f64,
}

pub struct QuickActionsState {
    pub current: Arc<Mutex<QuickActionsPayload>>,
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

fn query_bluetooth_radio() -> (bool, bool) {
    unsafe {
        let com_ok = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let res = (|| {
            let op = Radio::GetRadiosAsync().ok()?;
            let radios = op.get().ok()?;
            let count = radios.Size().unwrap_or(0);
            for i in 0..count {
                if let Ok(radio) = radios.GetAt(i) {
                    if radio.Kind() == Ok(RadioKind::Bluetooth) {
                        let is_on = radio.State() == Ok(RadioState::On);
                        return Some((true, is_on));
                    }
                }
            }
            Some((false, false))
        })();
        if com_ok {
            CoUninitialize();
        }
        res.unwrap_or((false, false))
    }
}

fn read_quick_actions_payload() -> QuickActionsPayload {
    let (bluetooth_available, bluetooth_enabled) = query_bluetooth_radio();
    let (recycle_bin_items, recycle_bin_size_mb) = query_recycle_bin_info();
    QuickActionsPayload {
        bluetooth_available,
        bluetooth_enabled,
        recycle_bin_items,
        recycle_bin_size_mb,
    }
}

pub fn init_quickactions(app: AppHandle) -> QuickActionsState {
    let current = Arc::new(Mutex::new(QuickActionsPayload::default()));
    let current_clone = current.clone();

    std::thread::spawn(move || {
        // Esegue una sola scansione iniziale in background dopo l'avvio
        std::thread::sleep(Duration::from_millis(800));
        if !crate::is_widgets_paused() {
            let initial = read_quick_actions_payload();
            *current_clone.lock().unwrap() = initial.clone();
            let _ = app.emit("quickactions:update", &initial);
        }
    });

    QuickActionsState { current }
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
    let next = read_quick_actions_payload();
    *state.current.lock().unwrap() = next.clone();
    let _ = app.emit("quickactions:update", &next);
    next
}

#[tauri::command]
pub fn toggle_bluetooth_radio(
    app: AppHandle,
    state: State<'_, QuickActionsState>,
) -> Result<QuickActionsPayload, String> {
    let toggle_res: Result<bool, String> = unsafe {
        let com_ok = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let inner = (|| -> Result<bool, String> {
            let op = Radio::GetRadiosAsync()
                .map_err(|e| format!("Impossibile accedere alle radio di sistema: {e}"))?;
            let radios = op
                .get()
                .map_err(|e| format!("Errore lettura adattatori radio: {e}"))?;
            let count = radios.Size().unwrap_or(0);
            let mut toggled = false;

            for i in 0..count {
                if let Ok(radio) = radios.GetAt(i) {
                    if radio.Kind() == Ok(RadioKind::Bluetooth) {
                        let currently_on = radio.State() == Ok(RadioState::On);
                        let target = if currently_on {
                            RadioState::Off
                        } else {
                            RadioState::On
                        };
                        if let Ok(set_op) = radio.SetStateAsync(target) {
                            let _ = set_op.get();
                            toggled = true;
                        }
                    }
                }
            }
            Ok(toggled)
        })();
        if com_ok {
            CoUninitialize();
        }
        inner
    };

    if !toggle_res? {
        return Err("Nessun adattatore Bluetooth rilevato sul PC".to_string());
    }

    let next = read_quick_actions_payload();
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
    let next = read_quick_actions_payload();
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
