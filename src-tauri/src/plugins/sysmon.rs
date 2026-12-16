use serde::Serialize;
use std::ffi::OsStr;
use std::mem::size_of;
use std::os::windows::ffi::OsStrExt;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use windows::core::PCWSTR;
use windows::Win32::Foundation::FILETIME;
use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
use windows::Win32::System::Threading::GetSystemTimes;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SysMonPayload {
    pub cpu_percent: f64,
    pub ram_percent: u32,
    pub ram_used_gb: f64,
    pub ram_total_gb: f64,
    pub disk_drive: String,
    pub disk_used_gb: f64,
    pub disk_free_gb: f64,
    pub disk_total_gb: f64,
    pub disk_percent: u32,
}

pub struct SysMonState {
    pub current: Arc<Mutex<Option<SysMonPayload>>>,
}

fn filetime_to_u64(ft: FILETIME) -> u64 {
    ((ft.dwHighDateTime as u64) << 32) | (ft.dwLowDateTime as u64)
}

fn read_cpu_times() -> Option<(u64, u64, u64)> {
    let mut idle = FILETIME::default();
    let mut kernel = FILETIME::default();
    let mut user = FILETIME::default();

    unsafe {
        if GetSystemTimes(Some(&mut idle), Some(&mut kernel), Some(&mut user)).is_ok() {
            Some((
                filetime_to_u64(idle),
                filetime_to_u64(kernel),
                filetime_to_u64(user),
            ))
        } else {
            None
        }
    }
}

fn read_memory_status() -> Option<(u32, f64, f64)> {
    let mut mem = MEMORYSTATUSEX {
        dwLength: size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };

    unsafe {
        if GlobalMemoryStatusEx(&mut mem).is_ok() {
            let total_bytes = mem.ullTotalPhys;
            let used_bytes = total_bytes.saturating_sub(mem.ullAvailPhys);
            let bytes_per_gb = 1024.0 * 1024.0 * 1024.0;
            let total_gb = ((total_bytes as f64 / bytes_per_gb) * 10.0).round() / 10.0;
            let used_gb = ((used_bytes as f64 / bytes_per_gb) * 10.0).round() / 10.0;
            Some((mem.dwMemoryLoad, used_gb, total_gb))
        } else {
            None
        }
    }
}

fn read_system_disk_status() -> (String, f64, f64, f64, u32) {
    let drive_label = std::env::var("SystemDrive")
        .ok()
        .map(|s| s.trim().trim_end_matches('\\').to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "C:".to_string());

    let root_path = format!("{drive_label}\\");
    let wide_root: Vec<u16> = OsStr::new(&root_path)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    let mut free_avail = 0u64;
    let mut total_bytes = 0u64;
    let mut total_free = 0u64;

    let ok = unsafe {
        GetDiskFreeSpaceExW(
            PCWSTR(wide_root.as_ptr()),
            Some(&mut free_avail),
            Some(&mut total_bytes),
            Some(&mut total_free),
        )
        .is_ok()
    };

    if ok && total_bytes > 0 {
        let bytes_per_gb = 1024.0 * 1024.0 * 1024.0;
        let used_bytes = total_bytes.saturating_sub(free_avail);
        let total_gb = ((total_bytes as f64 / bytes_per_gb) * 10.0).round() / 10.0;
        let free_gb = ((free_avail as f64 / bytes_per_gb) * 10.0).round() / 10.0;
        let used_gb = ((used_bytes as f64 / bytes_per_gb) * 10.0).round() / 10.0;
        let pct = ((used_bytes as f64 / total_bytes as f64) * 100.0)
            .round()
            .clamp(0.0, 100.0) as u32;
        (drive_label, used_gb, free_gb, total_gb, pct)
    } else {
        (drive_label, 0.0, 0.0, 0.0, 0)
    }
}

pub fn init_sysmon(app: AppHandle) -> SysMonState {
    let current: Arc<Mutex<Option<SysMonPayload>>> = Arc::new(Mutex::new(None));
    let current_clone = current.clone();

    std::thread::spawn(move || {
        let mut prev_times = read_cpu_times();

        loop {
            std::thread::sleep(Duration::from_millis(1500));
            if crate::is_widgets_paused() {
                let mut guard = current_clone.lock().unwrap();
                if guard.is_some() {
                    *guard = None;
                }
                prev_times = None;
                continue;
            }

            let next_times = read_cpu_times();
            let cpu_percent = match (prev_times, next_times) {
                (Some((p_idle, p_kernel, p_user)), Some((n_idle, n_kernel, n_user))) => {
                    let d_idle = n_idle.saturating_sub(p_idle);
                    let d_kernel = n_kernel.saturating_sub(p_kernel);
                    let d_user = n_user.saturating_sub(p_user);
                    let total_sys = d_kernel.saturating_add(d_user);
                    if total_sys > 0 {
                        let busy = total_sys.saturating_sub(d_idle);
                        let raw_pct = (busy as f64 / total_sys as f64) * 100.0;
                        ((raw_pct.clamp(0.0, 100.0)) * 10.0).round() / 10.0
                    } else {
                        0.0
                    }
                }
                _ => 0.0,
            };
            prev_times = next_times;

            if let Some((ram_percent, ram_used_gb, ram_total_gb)) = read_memory_status() {
                let (disk_drive, disk_used_gb, disk_free_gb, disk_total_gb, disk_percent) =
                    read_system_disk_status();

                let payload = SysMonPayload {
                    cpu_percent,
                    ram_percent,
                    ram_used_gb,
                    ram_total_gb,
                    disk_drive,
                    disk_used_gb,
                    disk_free_gb,
                    disk_total_gb,
                    disk_percent,
                };

                let mut guard = current_clone.lock().unwrap();
                if *guard != Some(payload.clone()) {
                    *guard = Some(payload.clone());
                    let _ = app.emit("sysmon:update", &payload);
                }
            }
        }
    });

    SysMonState { current }
}

#[tauri::command]
pub fn get_sysmon_state(state: State<'_, SysMonState>) -> Option<SysMonPayload> {
    state.current.lock().ok().and_then(|g| g.clone())
}
