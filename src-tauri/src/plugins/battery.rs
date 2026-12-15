use serde::Serialize;
use std::ffi::c_void;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use windows::core::GUID;
use windows::Win32::Foundation::{LocalFree, HLOCAL};
use windows::Win32::System::Power::{
    GetSystemPowerStatus, PowerGetActiveScheme, PowerSetActiveScheme, SYSTEM_POWER_STATUS,
};

// GUID ufficiali dei piani di alimentazione Windows
const GUID_POWER_SAVER: GUID = GUID::from_values(
    0xa1841308,
    0x3541,
    0x4fab,
    [0xbc, 0x81, 0xf7, 0x15, 0x56, 0xf2, 0x0b, 0x4a],
);

const GUID_BALANCED: GUID = GUID::from_values(
    0x381b4222,
    0xf694,
    0x41f0,
    [0x96, 0x85, 0xff, 0x5b, 0xb2, 0x60, 0xdf, 0x2e],
);

const GUID_HIGH_PERFORMANCE: GUID = GUID::from_values(
    0x8c5e7fda,
    0xe8bf,
    0x4a96,
    [0x9a, 0x85, 0xa6, 0xe2, 0x3a, 0x8c, 0x63, 0x5c],
);

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BatteryPayload {
    pub has_battery: bool,
    pub percent: u8,
    pub is_charging: bool,
    pub is_plugged_in: bool,
    pub battery_saver_active: bool,
    pub remaining_minutes: Option<u32>,
    pub power_profile: String, // "power-saver" | "balanced" | "high-performance" | "custom"
    pub power_profile_label: String,
}

pub struct BatteryState {
    pub current: Arc<Mutex<Option<BatteryPayload>>>,
}

unsafe fn read_active_power_profile() -> (String, String) {
    let mut active_ptr: *mut GUID = std::ptr::null_mut();
    let err = PowerGetActiveScheme(None, &mut active_ptr);
    if err.0 != 0 || active_ptr.is_null() {
        return ("balanced".to_string(), "Bilanciato".to_string());
    }

    let active_guid = *active_ptr;
    let _ = LocalFree(HLOCAL(active_ptr as *mut c_void));

    if active_guid == GUID_POWER_SAVER {
        ("power-saver".to_string(), "Risparmio energia".to_string())
    } else if active_guid == GUID_HIGH_PERFORMANCE {
        (
            "high-performance".to_string(),
            "Prestazioni elevate".to_string(),
        )
    } else if active_guid == GUID_BALANCED {
        ("balanced".to_string(), "Bilanciato".to_string())
    } else {
        ("custom".to_string(), "Personalizzato".to_string())
    }
}

unsafe fn read_battery_payload() -> Option<BatteryPayload> {
    let mut status = SYSTEM_POWER_STATUS::default();
    if GetSystemPowerStatus(&mut status).is_err() {
        return None;
    }

    let has_battery = status.BatteryFlag != 128 && status.BatteryFlag != 255;
    let is_plugged_in = status.ACLineStatus == 1;
    let is_charging = has_battery && ((status.BatteryFlag & 8) != 0);
    let battery_saver_active = status.SystemStatusFlag == 1;

    let percent = if has_battery && status.BatteryLifePercent <= 100 {
        status.BatteryLifePercent
    } else if !has_battery {
        100
    } else {
        0
    };

    let remaining_minutes =
        if has_battery && !is_plugged_in && status.BatteryLifeTime != u32::MAX && status.BatteryLifeTime > 0 {
            Some(status.BatteryLifeTime / 60)
        } else {
            None
        };

    let (power_profile, power_profile_label) = read_active_power_profile();

    Some(BatteryPayload {
        has_battery,
        percent,
        is_charging,
        is_plugged_in,
        battery_saver_active,
        remaining_minutes,
        power_profile,
        power_profile_label,
    })
}

pub fn init_battery(app: AppHandle) -> BatteryState {
    let initial = unsafe { read_battery_payload() };
    let current: Arc<Mutex<Option<BatteryPayload>>> = Arc::new(Mutex::new(initial));
    let current_clone = current.clone();

    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(3));

        if let Some(next_payload) = unsafe { read_battery_payload() } {
            let mut guard = current_clone.lock().unwrap();
            if *guard != Some(next_payload.clone()) {
                *guard = Some(next_payload.clone());
                let _ = app.emit("battery:update", &next_payload);
            }
        }
    });

    BatteryState { current }
}

#[tauri::command]
pub fn get_battery_state(state: State<'_, BatteryState>) -> Option<BatteryPayload> {
    state.current.lock().ok().and_then(|g| g.clone())
}

#[tauri::command]
pub fn set_power_profile(
    profile: String,
    app: AppHandle,
    state: State<'_, BatteryState>,
) -> Result<Option<BatteryPayload>, String> {
    let target_guid = match profile.as_str() {
        "power-saver" => GUID_POWER_SAVER,
        "balanced" => GUID_BALANCED,
        "high-performance" => GUID_HIGH_PERFORMANCE,
        _ => return Err("Profilo energetico non valido".to_string()),
    };

    let res = unsafe { PowerSetActiveScheme(None, Some(&target_guid)) };
    if res.0 != 0 {
        return Err(format!(
            "Piano non disponibile su questo sistema (codice {})",
            res.0
        ));
    }

    let updated = unsafe { read_battery_payload() };
    if let Some(ref payload) = updated {
        *state.current.lock().unwrap() = Some(payload.clone());
        let _ = app.emit("battery:update", payload);
    }

    Ok(updated)
}
