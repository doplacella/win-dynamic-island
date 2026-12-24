use serde::Serialize;
use std::collections::HashMap;
use std::ffi::OsStr;
use std::mem::size_of;
use std::os::windows::ffi::OsStrExt;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

static SYSMON_DETAILED_CONSUMERS: AtomicU32 = AtomicU32::new(0);
use tauri::{AppHandle, Emitter, State};
use windows::core::PCWSTR;
use windows::Win32::Foundation::{CloseHandle, FILETIME};
use windows::Win32::Storage::FileSystem::{
    GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives, GetVolumeInformationW,
};
use windows::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
};
use windows::Win32::System::ProcessStatus::{GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS};
use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
use windows::Win32::System::Threading::{
    GetProcessTimes, GetSystemTimes, OpenProcess, TerminateProcess,
    PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_TERMINATE,
};

const DRIVE_REMOVABLE_TYPE: u32 = 2;
const DRIVE_FIXED_TYPE: u32 = 3;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DiskVolumeInfo {
    pub drive: String,
    pub label: String,
    pub is_removable: bool,
    pub used_gb: f64,
    pub free_gb: f64,
    pub total_gb: f64,
    pub percent: u32,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ProcessUsageInfo {
    pub pid: u32,
    pub name: String,
    pub cpu_percent: f64,
    pub ram_mb: f64,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SysMonPayload {
    pub cpu_percent: f64,
    pub ram_percent: u32,
    pub ram_used_gb: f64,
    pub ram_total_gb: f64,
    pub disks: Vec<DiskVolumeInfo>,
    pub top_cpu_processes: Vec<ProcessUsageInfo>,
    pub top_ram_processes: Vec<ProcessUsageInfo>,
}

pub struct SysMonState {
    pub current: Arc<Mutex<Option<SysMonPayload>>>,
}

fn filetime_to_u64(ft: FILETIME) -> u64 {
    ((ft.dwHighDateTime as u64) << 32) | (ft.dwLowDateTime as u64)
}

fn bytes_to_gb_rounded(bytes: u64) -> f64 {
    const BYTES_PER_GB: f64 = 1024.0 * 1024.0 * 1024.0;
    ((bytes as f64 / BYTES_PER_GB) * 10.0).round() / 10.0
}

fn compute_cpu_usage_delta(
    prev: Option<(u64, u64, u64)>,
    next: Option<(u64, u64, u64)>,
) -> (f64, u64) {
    match (prev, next) {
        (Some((p_idle, p_kernel, p_user)), Some((n_idle, n_kernel, n_user))) => {
            let d_idle = n_idle.saturating_sub(p_idle);
            let d_kernel = n_kernel.saturating_sub(p_kernel);
            let d_user = n_user.saturating_sub(p_user);
            let total_sys = d_kernel.saturating_add(d_user);
            if total_sys > 0 {
                let busy = total_sys.saturating_sub(d_idle);
                let raw_pct = (busy as f64 / total_sys as f64) * 100.0;
                (
                    ((raw_pct.clamp(0.0, 100.0)) * 10.0).round() / 10.0,
                    total_sys,
                )
            } else {
                (0.0, 0)
            }
        }
        _ => (0.0, 0),
    }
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
            let total_gb = bytes_to_gb_rounded(total_bytes);
            let used_gb = bytes_to_gb_rounded(used_bytes);
            Some((mem.dwMemoryLoad, used_gb, total_gb))
        } else {
            None
        }
    }
}

fn read_all_connected_disks() -> Vec<DiskVolumeInfo> {
    let mut list = Vec::new();
    let mask = unsafe { GetLogicalDrives() };
    if mask == 0 {
        return list;
    }

    for bit in 0..26u32 {
        if (mask & (1 << bit)) == 0 {
            continue;
        }
        let letter = (b'A' + (bit as u8)) as char;
        // Esclude i vecchi drive floppy A: / B:
        if letter == 'A' || letter == 'B' {
            continue;
        }

        let drive = format!("{letter}:");
        let root_path = format!("{letter}:\\");
        let wide_root: Vec<u16> = OsStr::new(&root_path)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();

        let dtype = unsafe { GetDriveTypeW(PCWSTR(wide_root.as_ptr())) };
        if dtype != DRIVE_FIXED_TYPE && dtype != DRIVE_REMOVABLE_TYPE {
            continue;
        }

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

        if !ok || total_bytes == 0 {
            continue;
        }

        let mut vol_name_buf = [0u16; 128];
        let vol_ok = unsafe {
            GetVolumeInformationW(
                PCWSTR(wide_root.as_ptr()),
                Some(&mut vol_name_buf),
                None,
                None,
                None,
                None,
            )
            .is_ok()
        };

        let raw_label = if vol_ok {
            let end = vol_name_buf
                .iter()
                .position(|&c| c == 0)
                .unwrap_or(vol_name_buf.len());
            String::from_utf16_lossy(&vol_name_buf[..end])
                .trim()
                .to_string()
        } else {
            String::new()
        };

        let label = if !raw_label.is_empty() {
            raw_label
        } else if dtype == DRIVE_REMOVABLE_TYPE {
            "Unità Esterna".to_string()
        } else {
            "Disco Locale".to_string()
        };

        let used_bytes = total_bytes.saturating_sub(free_avail);
        let total_gb = bytes_to_gb_rounded(total_bytes);
        let free_gb = bytes_to_gb_rounded(free_avail);
        let used_gb = bytes_to_gb_rounded(used_bytes);
        let pct = ((used_bytes as f64 / total_bytes as f64) * 100.0)
            .round()
            .clamp(0.0, 100.0) as u32;

        list.push(DiskVolumeInfo {
            drive,
            label,
            is_removable: dtype == DRIVE_REMOVABLE_TYPE,
            used_gb,
            free_gb,
            total_gb,
            percent: pct,
        });
    }

    list
}

fn read_top_processes(
    prev_proc_times: &mut HashMap<u32, u64>,
    total_sys_delta: u64,
    own_pid: u32,
) -> (Vec<ProcessUsageInfo>, Vec<ProcessUsageInfo>) {
    let mut next_proc_times: HashMap<u32, u64> = HashMap::new();
    let mut all_procs: Vec<ProcessUsageInfo> = Vec::new();

    unsafe {
        let Ok(snapshot) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return (Vec::new(), Vec::new());
        };

        let mut entry = PROCESSENTRY32W {
            dwSize: size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };

        if Process32FirstW(snapshot, &mut entry).is_ok() {
            loop {
                let pid = entry.th32ProcessID;
                if pid > 4 && pid != own_pid {
                    let end = entry
                        .szExeFile
                        .iter()
                        .position(|&c| c == 0)
                        .unwrap_or(entry.szExeFile.len());
                    let exe_name = String::from_utf16_lossy(&entry.szExeFile[..end])
                        .trim()
                        .to_string();

                    if !exe_name.is_empty() {
                        if let Ok(hproc) =
                            OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid)
                        {
                            let mut creation = FILETIME::default();
                            let mut exit = FILETIME::default();
                            let mut kernel = FILETIME::default();
                            let mut user = FILETIME::default();

                            let cpu_pct = if GetProcessTimes(
                                hproc,
                                &mut creation,
                                &mut exit,
                                &mut kernel,
                                &mut user,
                            )
                            .is_ok()
                            {
                                let cur_proc_time =
                                    filetime_to_u64(kernel).saturating_add(filetime_to_u64(user));
                                next_proc_times.insert(pid, cur_proc_time);

                                if let Some(&prev_time) = prev_proc_times.get(&pid) {
                                    if total_sys_delta > 0 && cur_proc_time >= prev_time {
                                        let d_proc = cur_proc_time - prev_time;
                                        let raw = (d_proc as f64 / total_sys_delta as f64) * 100.0;
                                        ((raw.clamp(0.0, 100.0)) * 10.0).round() / 10.0
                                    } else {
                                        0.0
                                    }
                                } else {
                                    0.0
                                }
                            } else {
                                0.0
                            };

                            let mut pmc = PROCESS_MEMORY_COUNTERS {
                                cb: size_of::<PROCESS_MEMORY_COUNTERS>() as u32,
                                ..Default::default()
                            };
                            let ram_mb = if GetProcessMemoryInfo(
                                hproc,
                                &mut pmc,
                                size_of::<PROCESS_MEMORY_COUNTERS>() as u32,
                            )
                            .is_ok()
                            {
                                ((pmc.WorkingSetSize as f64 / (1024.0 * 1024.0)) * 10.0).round()
                                    / 10.0
                            } else {
                                0.0
                            };

                            let _ = CloseHandle(hproc);

                            all_procs.push(ProcessUsageInfo {
                                pid,
                                name: exe_name,
                                cpu_percent: cpu_pct,
                                ram_mb,
                            });
                        }
                    }
                }

                if Process32NextW(snapshot, &mut entry).is_err() {
                    break;
                }
            }
        }

        let _ = CloseHandle(snapshot);
    }

    *prev_proc_times = next_proc_times;

    let mut by_cpu = all_procs.clone();
    by_cpu.sort_by(|a, b| {
        b.cpu_percent
            .total_cmp(&a.cpu_percent)
            .then_with(|| b.ram_mb.total_cmp(&a.ram_mb))
    });
    by_cpu.truncate(3);

    let mut by_ram = all_procs;
    by_ram.sort_by(|a, b| {
        b.ram_mb
            .total_cmp(&a.ram_mb)
            .then_with(|| b.cpu_percent.total_cmp(&a.cpu_percent))
    });
    by_ram.truncate(3);

    (by_cpu, by_ram)
}

pub fn init_sysmon(app: AppHandle) -> SysMonState {
    let current: Arc<Mutex<Option<SysMonPayload>>> = Arc::new(Mutex::new(None));
    let current_clone = current.clone();
    let own_pid = std::process::id();

    std::thread::spawn(move || {
        let mut prev_times = read_cpu_times();
        let mut prev_proc_times: HashMap<u32, u64> = HashMap::new();

        loop {
            let detailed = SYSMON_DETAILED_CONSUMERS.load(Ordering::SeqCst) > 0;
            std::thread::sleep(Duration::from_millis(if detailed { 1500 } else { 2500 }));
            if crate::is_widgets_paused() {
                let mut guard = current_clone.lock().unwrap();
                if guard.is_some() {
                    *guard = None;
                }
                prev_times = None;
                prev_proc_times.clear();
                continue;
            }

            let next_times = read_cpu_times();
            let (cpu_percent, total_sys_delta) = compute_cpu_usage_delta(prev_times, next_times);
            prev_times = next_times;

            if let Some((ram_percent, ram_used_gb, ram_total_gb)) = read_memory_status() {
                let (disks, top_cpu_processes, top_ram_processes) = if detailed {
                    let d = read_all_connected_disks();
                    let (cpu_p, ram_p) =
                        read_top_processes(&mut prev_proc_times, total_sys_delta, own_pid);
                    (d, cpu_p, ram_p)
                } else {
                    prev_proc_times.clear();
                    (Vec::new(), Vec::new(), Vec::new())
                };

                let payload = SysMonPayload {
                    cpu_percent,
                    ram_percent,
                    ram_used_gb,
                    ram_total_gb,
                    disks,
                    top_cpu_processes,
                    top_ram_processes,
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
pub fn set_sysmon_detailed_active(active: bool) {
    if active {
        SYSMON_DETAILED_CONSUMERS.fetch_add(1, Ordering::SeqCst);
    } else {
        let _ = SYSMON_DETAILED_CONSUMERS.try_update(Ordering::SeqCst, Ordering::SeqCst, |v| {
            Some(v.saturating_sub(1))
        });
    }
}

#[tauri::command]
pub fn get_sysmon_state(state: State<'_, SysMonState>) -> Option<SysMonPayload> {
    state.current.lock().ok().and_then(|g| g.clone())
}

#[tauri::command]
pub fn kill_process(pid: u32) -> Result<(), String> {
    if pid <= 4 || pid == std::process::id() {
        return Err("Impossibile terminare questo processo di sistema".to_string());
    }
    unsafe {
        let hproc = OpenProcess(PROCESS_TERMINATE, false, pid).map_err(|_| {
            "Accesso negato: privilegi insufficienti per chiudere il processo".to_string()
        })?;
        let res = TerminateProcess(hproc, 1);
        let _ = CloseHandle(hproc);
        res.map_err(|e| format!("Impossibile terminare il processo: {e}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_win32_filetime_parts_to_u64() {
        let ft = FILETIME {
            dwLowDateTime: 0x1234_5678,
            dwHighDateTime: 0x0001_0002,
        };
        assert_eq!(filetime_to_u64(ft), 0x0001_0002_1234_5678);
        assert_eq!(filetime_to_u64(FILETIME::default()), 0);
    }

    #[test]
    fn computes_cpu_usage_delta_safely_across_normal_idle_and_zero_cases() {
        assert_eq!(compute_cpu_usage_delta(None, Some((1, 2, 3))), (0.0, 0));
        assert_eq!(
            compute_cpu_usage_delta(Some((100, 100, 100)), Some((100, 100, 100))),
            (0.0, 0)
        );
        // 750 idle su 1000 totali -> 25.0% CPU
        let (pct, total) =
            compute_cpu_usage_delta(Some((100, 200, 300)), Some((850, 800, 700)));
        assert_eq!(total, 1000);
        assert!((pct - 25.0).abs() < 1e-6);
        // Contatori azzerati o decrescenti -> clamp a 0 senza panic
        let (pct_rev, total_rev) =
            compute_cpu_usage_delta(Some((500, 500, 500)), Some((10, 10, 10)));
        assert_eq!(total_rev, 0);
        assert!((pct_rev - 0.0).abs() < 1e-6);
    }

    #[test]
    fn rounds_bytes_to_gb_with_one_decimal_precision() {
        const GB: u64 = 1024 * 1024 * 1024;
        assert!((bytes_to_gb_rounded(0) - 0.0).abs() < 1e-6);
        assert!((bytes_to_gb_rounded(GB) - 1.0).abs() < 1e-6);
        assert!((bytes_to_gb_rounded(GB + GB / 2) - 1.5).abs() < 1e-6);
    }
}
