use serde::{Deserialize, Serialize};
use std::ffi::c_void;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU8, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};

static BATTERY_DETAILED_CONSUMERS: AtomicU32 = AtomicU32::new(0);
static BATTERY_LIVE_IN_ULTRA: AtomicBool = AtomicBool::new(false);

pub fn set_battery_live_in_ultra(enabled: bool) {
    BATTERY_LIVE_IN_ULTRA.store(enabled, Ordering::SeqCst);
}
use windows::core::{w, BSTR, GUID, PCWSTR, VARIANT};
use windows::Win32::Devices::Display::{
    DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR,
    GetPhysicalMonitorsFromHMONITOR, SetMonitorBrightness, PHYSICAL_MONITOR,
};
use windows::Win32::Foundation::{LocalFree, BOOL, HLOCAL, HWND, LPARAM, RECT};
use windows::Win32::Graphics::Gdi::{
    CreateDCW, DeleteDC, EnumDisplayMonitors, GetDC, GetMonitorInfoW, ReleaseDC, HDC, HMONITOR,
    MONITORINFO, MONITORINFOEXW,
};

#[link(name = "gdi32")]
extern "system" {
    fn SetDeviceGammaRamp(hdc: HDC, lpramp: *const c_void) -> BOOL;
}
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoSetProxyBlanket, CoUninitialize, CLSCTX_INPROC_SERVER,
    COINIT_MULTITHREADED, EOAC_NONE, RPC_C_AUTHN_LEVEL_CALL, RPC_C_IMP_LEVEL_IMPERSONATE,
};
use windows::Win32::System::Power::{
    GetSystemPowerStatus, PowerGetActiveScheme, PowerSetActiveScheme, SYSTEM_POWER_STATUS,
};
use windows::Win32::System::Rpc::{RPC_C_AUTHN_WINNT, RPC_C_AUTHZ_NONE};
use windows::Win32::System::Wmi::{
    IWbemClassObject, IWbemLocator, IWbemServices, WbemLocator, WBEM_FLAG_FORWARD_ONLY,
    WBEM_FLAG_RETURN_IMMEDIATELY, WBEM_FLAG_RETURN_WBEM_COMPLETE, WBEM_INFINITE,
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

static SOFTWARE_BRIGHTNESS_ACTIVE: AtomicBool = AtomicBool::new(false);
static SOFTWARE_BRIGHTNESS_PERCENT: AtomicU8 = AtomicU8::new(100);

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
    pub brightness_percent: Option<u8>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredBrightnessConfig {
    software_active: bool,
    software_percent: u8,
}

impl Default for StoredBrightnessConfig {
    fn default() -> Self {
        Self {
            software_active: false,
            software_percent: 100,
        }
    }
}

fn load_brightness_config(path: &Path) -> StoredBrightnessConfig {
    let mut cfg: StoredBrightnessConfig = fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();
    cfg.software_percent = cfg.software_percent.min(100);
    if cfg.software_percent >= 100 {
        cfg.software_active = false;
    }
    cfg
}

fn save_brightness_config(path: &Path, cfg: &StoredBrightnessConfig) {
    if let Ok(json) = serde_json::to_string_pretty(cfg) {
        let _ = fs::write(path, json);
    }
}

pub struct BatteryState {
    pub current: Arc<Mutex<Option<BatteryPayload>>>,
    pub cached_brightness: Arc<Mutex<Option<u8>>>,
    config_path: PathBuf,
}

unsafe fn connect_wmi_root() -> windows::core::Result<IWbemServices> {
    let locator: IWbemLocator = CoCreateInstance(&WbemLocator, None, CLSCTX_INPROC_SERVER)?;
    let services = locator.ConnectServer(
        &BSTR::from("ROOT\\WMI"),
        &BSTR::new(),
        &BSTR::new(),
        &BSTR::new(),
        0,
        &BSTR::new(),
        None,
    )?;
    let _ = CoSetProxyBlanket(
        &services,
        RPC_C_AUTHN_WINNT,
        RPC_C_AUTHZ_NONE,
        None,
        RPC_C_AUTHN_LEVEL_CALL,
        RPC_C_IMP_LEVEL_IMPERSONATE,
        None,
        EOAC_NONE,
    );
    Ok(services)
}

unsafe fn read_wmi_brightness_cached(cached_wmi: &mut Option<IWbemServices>) -> Option<u8> {
    if cached_wmi.is_none() {
        *cached_wmi = connect_wmi_root().ok();
    }
    let services = cached_wmi.as_ref()?;
    let enumerator = match services.ExecQuery(
        &BSTR::from("WQL"),
        &BSTR::from("SELECT CurrentBrightness FROM WmiMonitorBrightness"),
        WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
        None,
    ) {
        Ok(e) => e,
        Err(_) => {
            // Invalida la sessione WMI solo in caso di errore effettivo
            *cached_wmi = None;
            return None;
        }
    };

    let mut objs = [None; 1];
    let mut returned = 0u32;
    if enumerator
        .Next(WBEM_INFINITE, &mut objs, &mut returned)
        .is_ok()
        && returned > 0
    {
        if let Some(ref obj) = objs[0] {
            let mut val = VARIANT::default();
            if obj
                .Get(w!("CurrentBrightness"), 0, &mut val, None, None)
                .is_ok()
            {
                if let Ok(pct_u32) = u32::try_from(&val) {
                    return Some((pct_u32.min(100)) as u8);
                }
                if let Ok(pct_i32) = i32::try_from(&val) {
                    return Some((pct_i32.clamp(0, 100)) as u8);
                }
            }
        }
    }
    None
}

unsafe fn set_wmi_brightness(percent: u8) -> Result<(), String> {
    let services = connect_wmi_root().map_err(|e| e.to_string())?;
    let mut class_obj: Option<IWbemClassObject> = None;
    services
        .GetObject(
            &BSTR::from("WmiMonitorBrightnessMethods"),
            WBEM_FLAG_RETURN_WBEM_COMPLETE,
            None,
            Some(&mut class_obj),
            None,
        )
        .map_err(|e| e.to_string())?;

    let class_obj = class_obj.ok_or_else(|| "Classe WMI non trovata".to_string())?;
    let mut in_params_def: Option<IWbemClassObject> = None;
    class_obj
        .GetMethod(
            w!("WmiSetBrightness"),
            0,
            &mut in_params_def,
            std::ptr::null_mut(),
        )
        .map_err(|e| e.to_string())?;

    let in_params_def = in_params_def.ok_or_else(|| "Parametri WMI non trovati".to_string())?;
    let in_instance = in_params_def.SpawnInstance(0).map_err(|e| e.to_string())?;

    let timeout_var = VARIANT::from(0u32);
    in_instance
        .Put(w!("Timeout"), 0, &timeout_var, 0)
        .map_err(|e| e.to_string())?;

    let brightness_var = VARIANT::from(percent.min(100));
    in_instance
        .Put(w!("Brightness"), 0, &brightness_var, 0)
        .map_err(|e| e.to_string())?;

    let enumerator = services
        .ExecQuery(
            &BSTR::from("WQL"),
            &BSTR::from("SELECT InstanceName FROM WmiMonitorBrightnessMethods"),
            WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
            None,
        )
        .map_err(|e| e.to_string())?;

    let mut objs = [None; 1];
    let mut returned = 0u32;
    let mut applied = false;

    while enumerator
        .Next(WBEM_INFINITE, &mut objs, &mut returned)
        .is_ok()
        && returned > 0
    {
        if let Some(ref obj) = objs[0] {
            let mut path_var = VARIANT::default();
            if obj
                .Get(w!("__RELPATH"), 0, &mut path_var, None, None)
                .is_ok()
            {
                if let Ok(relpath) = BSTR::try_from(&path_var) {
                    if services
                        .ExecMethod(
                            &relpath,
                            &BSTR::from("WmiSetBrightness"),
                            Default::default(),
                            None,
                            &in_instance,
                            None,
                            None,
                        )
                        .is_ok()
                    {
                        applied = true;
                    }
                }
            }
        }
        objs[0] = None;
    }

    if applied {
        Ok(())
    } else {
        Err("Monitor WMI non disponibile".to_string())
    }
}

unsafe extern "system" fn collect_hmonitor_proc(
    hmon: HMONITOR,
    _hdc: HDC,
    _rect: *mut RECT,
    data: LPARAM,
) -> BOOL {
    if data.0 != 0 && !hmon.is_invalid() {
        let list = &mut *(data.0 as *mut Vec<HMONITOR>);
        list.push(hmon);
    }
    BOOL(1)
}

unsafe fn enumerate_all_hmonitors() -> Vec<HMONITOR> {
    let mut list: Vec<HMONITOR> = Vec::new();
    let ptr = &mut list as *mut Vec<HMONITOR> as isize;
    let _ = EnumDisplayMonitors(
        HDC(std::ptr::null_mut()),
        None,
        Some(collect_hmonitor_proc),
        LPARAM(ptr),
    );
    list
}

unsafe fn read_ddcci_brightness() -> Option<u8> {
    for hmon in enumerate_all_hmonitors() {
        let mut count = 0u32;
        if GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count).is_err() || count == 0 {
            continue;
        }
        let mut monitors = vec![PHYSICAL_MONITOR::default(); count as usize];
        if GetPhysicalMonitorsFromHMONITOR(hmon, &mut monitors).is_err() {
            continue;
        }

        let mut found: Option<u8> = None;
        for pm in &monitors {
            let mut min_b = 0u32;
            let mut cur_b = 0u32;
            let mut max_b = 0u32;
            if GetMonitorBrightness(pm.hPhysicalMonitor, &mut min_b, &mut cur_b, &mut max_b) != 0
                && max_b > min_b
            {
                let pct = (((cur_b.saturating_sub(min_b)) as f64 / ((max_b - min_b) as f64))
                    * 100.0)
                    .round()
                    .clamp(0.0, 100.0) as u8;
                found = Some(pct);
                break;
            }
        }

        let _ = DestroyPhysicalMonitors(&monitors);
        if found.is_some() {
            return found;
        }
    }
    None
}

unsafe fn set_ddcci_brightness(percent: u8) -> Result<(), String> {
    let mut applied = false;

    for hmon in enumerate_all_hmonitors() {
        let mut count = 0u32;
        if GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count).is_err() || count == 0 {
            continue;
        }
        let mut monitors = vec![PHYSICAL_MONITOR::default(); count as usize];
        if GetPhysicalMonitorsFromHMONITOR(hmon, &mut monitors).is_err() {
            continue;
        }

        for pm in &monitors {
            let mut min_b = 0u32;
            let mut cur_b = 0u32;
            let mut max_b = 0u32;
            if GetMonitorBrightness(pm.hPhysicalMonitor, &mut min_b, &mut cur_b, &mut max_b) != 0
                && max_b > min_b
            {
                let target = min_b
                    + (((percent.min(100) as f64 / 100.0) * ((max_b - min_b) as f64)).round()
                        as u32);
                if SetMonitorBrightness(pm.hPhysicalMonitor, target.clamp(min_b, max_b)) != 0 {
                    applied = true;
                }
            }
        }

        let _ = DestroyPhysicalMonitors(&monitors);
    }

    if applied {
        Ok(())
    } else {
        Err("DDC/CI non disponibile".to_string())
    }
}

fn build_software_gamma_ramp(percent: u8) -> (u8, [[u16; 256]; 3]) {
    let clamped = percent.min(100);
    // Mappa 0..100% su una scala sicura [0.38 .. 1.0] così lo schermo resta sempre leggibile
    let scale = 0.38 + (clamped as f64 / 100.0) * 0.62;
    let mut ramp = [[0u16; 256]; 3];

    for i in 0..256 {
        let base = (i as f64 / 255.0) * 65535.0 * scale;
        let val = base.round().clamp(0.0, 65535.0) as u16;
        ramp[0][i] = val;
        ramp[1][i] = val;
        ramp[2][i] = val;
    }

    (clamped, ramp)
}

/// Fallback universale GDI Gamma Ramp quando il monitor/driver non espone WMI né DDC/CI
unsafe fn apply_software_gamma_brightness(percent: u8) -> Result<(), String> {
    let (clamped, ramp) = build_software_gamma_ramp(percent);

    // Applica la rampa gamma a tutti i monitor collegati tramite CreateDCW per dispositivo
    let mut applied_any = false;
    for hmon in enumerate_all_hmonitors() {
        let mut info = MONITORINFOEXW::default();
        info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
        if !GetMonitorInfoW(
            hmon,
            (&mut info as *mut MONITORINFOEXW).cast::<MONITORINFO>(),
        )
        .as_bool()
        {
            continue;
        }
        let hdc = CreateDCW(
            w!("DISPLAY"),
            PCWSTR(info.szDevice.as_ptr()),
            PCWSTR::null(),
            None,
        );
        if hdc.0.is_null() {
            continue;
        }
        if SetDeviceGammaRamp(hdc, ramp.as_ptr() as *const c_void).as_bool() {
            applied_any = true;
        }
        let _ = DeleteDC(hdc);
    }

    // Fallback al contesto desktop principale se nessun DC per singolo monitor è riuscito
    if !applied_any {
        let desktop_hwnd = HWND(std::ptr::null_mut());
        let hdc = GetDC(desktop_hwnd);
        if hdc.0.is_null() {
            return Err("Impossibile accedere al contesto grafico del display".to_string());
        }
        applied_any = SetDeviceGammaRamp(hdc, ramp.as_ptr() as *const c_void).as_bool();
        let _ = ReleaseDC(desktop_hwnd, hdc);
    }

    if applied_any {
        SOFTWARE_BRIGHTNESS_PERCENT.store(clamped, Ordering::SeqCst);
        SOFTWARE_BRIGHTNESS_ACTIVE.store(clamped < 100, Ordering::SeqCst);
        Ok(())
    } else {
        Err("Regolazione luminosità schermo non consentita dal driver grafico".to_string())
    }
}

unsafe fn read_monitor_brightness_cached(
    cached_wmi: &mut Option<IWbemServices>,
    wmi_supported: &mut Option<bool>,
    ddcci_supported: &mut Option<bool>,
) -> Option<u8> {
    if *wmi_supported != Some(false) {
        if let Some(wmi) = read_wmi_brightness_cached(cached_wmi) {
            *wmi_supported = Some(true);
            return Some(wmi);
        } else if wmi_supported.is_none() {
            *wmi_supported = Some(false);
        }
    }
    if *ddcci_supported != Some(false) {
        if let Some(ddcci) = read_ddcci_brightness() {
            *ddcci_supported = Some(true);
            return Some(ddcci);
        } else if ddcci_supported.is_none() {
            *ddcci_supported = Some(false);
        }
    }
    Some(SOFTWARE_BRIGHTNESS_PERCENT.load(Ordering::SeqCst))
}

fn classify_power_profile_guid(active_guid: GUID) -> (&'static str, &'static str) {
    if active_guid == GUID_POWER_SAVER {
        ("power-saver", "Risparmio energia")
    } else if active_guid == GUID_HIGH_PERFORMANCE {
        ("high-performance", "Prestazioni elevate")
    } else if active_guid == GUID_BALANCED {
        ("balanced", "Bilanciato")
    } else {
        ("custom", "Personalizzato")
    }
}

unsafe fn read_active_power_profile() -> (String, String) {
    let mut active_ptr: *mut GUID = std::ptr::null_mut();
    let err = PowerGetActiveScheme(None, &mut active_ptr);
    if err.0 != 0 || active_ptr.is_null() {
        return ("balanced".to_string(), "Bilanciato".to_string());
    }

    let active_guid = *active_ptr;
    let _ = LocalFree(HLOCAL(active_ptr as *mut c_void));

    let (id, label) = classify_power_profile_guid(active_guid);
    (id.to_string(), label.to_string())
}

unsafe fn read_battery_payload(brightness_percent: Option<u8>) -> Option<BatteryPayload> {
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

    let remaining_minutes = if has_battery
        && !is_plugged_in
        && status.BatteryLifeTime != u32::MAX
        && status.BatteryLifeTime > 0
    {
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
        brightness_percent,
    })
}

pub fn init_battery(app: AppHandle) -> BatteryState {
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&data_dir);
    let config_path = data_dir.join("brightness_state.json");
    let initial_cfg = load_brightness_config(&config_path);

    SOFTWARE_BRIGHTNESS_PERCENT.store(initial_cfg.software_percent, Ordering::SeqCst);
    SOFTWARE_BRIGHTNESS_ACTIVE.store(
        initial_cfg.software_active && initial_cfg.software_percent < 100,
        Ordering::SeqCst,
    );

    let initial_cached = if initial_cfg.software_active && initial_cfg.software_percent < 100 {
        Some(initial_cfg.software_percent)
    } else {
        None
    };

    let current: Arc<Mutex<Option<BatteryPayload>>> = Arc::new(Mutex::new(None));
    let cached_brightness: Arc<Mutex<Option<u8>>> = Arc::new(Mutex::new(initial_cached));
    let current_clone = current.clone();
    let bright_clone = cached_brightness.clone();
    let config_path_clone = config_path.clone();

    std::thread::spawn(move || unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let mut cached_wmi: Option<IWbemServices> = None;
        let mut wmi_supported: Option<bool> = None;
        let mut ddcci_supported: Option<bool> = None;
        let mut pending_software_restore =
            initial_cfg.software_active && initial_cfg.software_percent < 100;
        let mut last_bright_poll = Instant::now() - Duration::from_secs(120);
        let mut last_probe_retry = Instant::now();

        loop {
            let paused = crate::is_widgets_paused();
            let live_in_ultra = BATTERY_LIVE_IN_ULTRA.load(Ordering::SeqCst);
            if paused && !live_in_ultra {
                let mut guard = current_clone.lock().unwrap();
                if guard.is_some() {
                    *guard = None;
                }
                std::thread::sleep(Duration::from_millis(800));
                continue;
            }
            if paused && live_in_ultra {
                let cached_b = *bright_clone.lock().unwrap();
                if let Some(next_payload) = read_battery_payload(cached_b) {
                    let mut guard = current_clone.lock().unwrap();
                    if *guard != Some(next_payload.clone()) {
                        *guard = Some(next_payload.clone());
                        let _ = app.emit("battery:update", &next_payload);
                    }
                }
                std::thread::sleep(Duration::from_secs(10));
                continue;
            }

            let detailed = BATTERY_DETAILED_CONSUMERS.load(Ordering::SeqCst) > 0;
            // Se WMI/DDC/CI non erano disponibili, riprova al massimo ogni 5 minuti (es. monitor esterno collegato dopo)
            if wmi_supported == Some(false)
                && ddcci_supported == Some(false)
                && last_probe_retry.elapsed() >= Duration::from_secs(300)
            {
                wmi_supported = None;
                ddcci_supported = None;
                last_probe_retry = Instant::now();
            }

            let bright_interval = if detailed {
                Duration::from_secs(10)
            } else {
                Duration::from_secs(60)
            };

            let brightness = if last_bright_poll.elapsed() >= bright_interval {
                last_bright_poll = Instant::now();
                let mut b = read_monitor_brightness_cached(
                    &mut cached_wmi,
                    &mut wmi_supported,
                    &mut ddcci_supported,
                );
                if pending_software_restore {
                    if wmi_supported == Some(false) && ddcci_supported == Some(false) {
                        // Ri-applica la luminosità software salvata se non esiste controllo hardware WMI/DDC/CI
                        if apply_software_gamma_brightness(initial_cfg.software_percent).is_ok() {
                            b = Some(initial_cfg.software_percent);
                        }
                        pending_software_restore = false;
                    } else if wmi_supported == Some(true) || ddcci_supported == Some(true) {
                        // Il monitor supporta ora il controllo hardware: azzera il vecchio fallback gamma
                        if SOFTWARE_BRIGHTNESS_ACTIVE.load(Ordering::SeqCst) {
                            let _ = apply_software_gamma_brightness(100);
                        }
                        save_brightness_config(
                            &config_path_clone,
                            &StoredBrightnessConfig::default(),
                        );
                        pending_software_restore = false;
                    }
                }
                *bright_clone.lock().unwrap() = b;
                b
            } else {
                *bright_clone.lock().unwrap()
            };

            if let Some(next_payload) = read_battery_payload(brightness) {
                let mut guard = current_clone.lock().unwrap();
                if *guard != Some(next_payload.clone()) {
                    *guard = Some(next_payload.clone());
                    let _ = app.emit("battery:update", &next_payload);
                }
            }

            std::thread::sleep(Duration::from_secs(if detailed { 2 } else { 5 }));
        }

        #[allow(unreachable_code)]
        CoUninitialize();
    });

    BatteryState {
        current,
        cached_brightness,
        config_path,
    }
}

#[tauri::command]
pub fn set_battery_detailed_active(active: bool) {
    if active {
        BATTERY_DETAILED_CONSUMERS.fetch_add(1, Ordering::SeqCst);
    } else {
        let _ = BATTERY_DETAILED_CONSUMERS.try_update(Ordering::SeqCst, Ordering::SeqCst, |v| {
            Some(v.saturating_sub(1))
        });
    }
}

#[tauri::command]
pub fn get_battery_state(state: State<'_, BatteryState>) -> Option<BatteryPayload> {
    if crate::is_widgets_paused() && !BATTERY_LIVE_IN_ULTRA.load(Ordering::SeqCst) {
        return None;
    }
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

    let bright_now = *state.cached_brightness.lock().unwrap();
    let updated = unsafe { read_battery_payload(bright_now) };
    if let Some(ref payload) = updated {
        *state.current.lock().unwrap() = Some(payload.clone());
        let _ = app.emit("battery:update", payload);
    }

    Ok(updated)
}

#[tauri::command]
pub fn set_monitor_brightness(
    percent: u8,
    app: AppHandle,
    state: State<'_, BatteryState>,
) -> Result<Option<BatteryPayload>, String> {
    let clamped = percent.min(100);
    unsafe {
        let com_ok = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let wmi_res = set_wmi_brightness(clamped);
        let ddcci_res = if wmi_res.is_ok() {
            Ok(())
        } else {
            set_ddcci_brightness(clamped)
        };
        if com_ok {
            CoUninitialize();
        }

        if ddcci_res.is_err() {
            apply_software_gamma_brightness(clamped)?;
            save_brightness_config(
                &state.config_path,
                &StoredBrightnessConfig {
                    software_active: clamped < 100,
                    software_percent: clamped,
                },
            );
        } else {
            // Controllo hardware riuscito: disattiva eventuale vecchio fallback software gamma
            if SOFTWARE_BRIGHTNESS_ACTIVE.load(Ordering::SeqCst) {
                let _ = apply_software_gamma_brightness(100);
            }
            save_brightness_config(&state.config_path, &StoredBrightnessConfig::default());
        }
    }

    *state.cached_brightness.lock().unwrap() = Some(clamped);
    let updated = unsafe { read_battery_payload(Some(clamped)) };

    if let Some(ref payload) = updated {
        *state.current.lock().unwrap() = Some(payload.clone());
        let _ = app.emit("battery:update", payload);
    }

    Ok(updated)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn load_brightness_config_clamps_percent_and_disables_active_at_100() {
        let unique = format!(
            "wdi_battery_cfg_test_{}_{}.json",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        );
        let path = std::env::temp_dir().join(unique);

        let fallback = load_brightness_config(&path);
        assert!(!fallback.software_active);
        assert_eq!(fallback.software_percent, 100);

        save_brightness_config(
            &path,
            &StoredBrightnessConfig {
                software_active: true,
                software_percent: 140,
            },
        );
        let loaded_clamped = load_brightness_config(&path);
        assert_eq!(loaded_clamped.software_percent, 100);
        assert!(!loaded_clamped.software_active);

        save_brightness_config(
            &path,
            &StoredBrightnessConfig {
                software_active: true,
                software_percent: 60,
            },
        );
        let loaded_active = load_brightness_config(&path);
        assert_eq!(loaded_active.software_percent, 60);
        assert!(loaded_active.software_active);

        let _ = fs::remove_file(&path);
    }

    #[test]
    fn builds_monotonic_software_gamma_ramp_within_safe_bounds() {
        let (clamped_hi, ramp_hi) = build_software_gamma_ramp(150);
        assert_eq!(clamped_hi, 100);
        assert_eq!(ramp_hi[0][0], 0);
        assert_eq!(ramp_hi[0][255], 65535);
        assert_eq!(ramp_hi[0], ramp_hi[1]);
        assert_eq!(ramp_hi[1], ramp_hi[2]);

        let (clamped_lo, ramp_lo) = build_software_gamma_ramp(0);
        assert_eq!(clamped_lo, 0);
        assert_eq!(ramp_lo[0][0], 0);
        assert!(ramp_lo[0][255] >= 24_000 && ramp_lo[0][255] <= 26_000);
        assert!(ramp_lo[0].windows(2).all(|w| w[0] <= w[1]));
    }

    #[test]
    fn classifies_windows_power_profile_guids() {
        assert_eq!(
            classify_power_profile_guid(GUID_POWER_SAVER),
            ("power-saver", "Risparmio energia")
        );
        assert_eq!(
            classify_power_profile_guid(GUID_BALANCED),
            ("balanced", "Bilanciato")
        );
        assert_eq!(
            classify_power_profile_guid(GUID_HIGH_PERFORMANCE),
            ("high-performance", "Prestazioni elevate")
        );
        let custom_guid = GUID::from_values(
            0x1111_1111,
            0x2222,
            0x3333,
            [0x44, 0x55, 0x66, 0x77, 0x88, 0x99, 0xaa, 0xbb],
        );
        assert_eq!(
            classify_power_profile_guid(custom_guid),
            ("custom", "Personalizzato")
        );
    }
}
