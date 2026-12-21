use serde::Serialize;
use std::ffi::c_void;
use std::net::{TcpStream, ToSocketAddrs};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex};

static NETWORK_DETAILED_CONSUMERS: AtomicU32 = AtomicU32::new(0);
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};
use windows::Win32::NetworkManagement::IpHelper::{FreeMibTable, GetIfTable2, MIB_IF_TABLE2};
use windows::Win32::NetworkManagement::Ndis::{IfOperStatusUp, MediaConnectStateConnected};

const IF_TYPE_ETHERNET_CSMACD: u32 = 6;
const IF_TYPE_SOFTWARE_LOOPBACK: u32 = 24;
const IF_TYPE_IEEE80211: u32 = 71;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NetworkPayload {
    pub is_connected: bool,
    pub adapter_name: String,
    pub connection_type: String,
    pub local_ip: Option<String>,
    pub download_bytes_per_sec: u64,
    pub upload_bytes_per_sec: u64,
    pub session_download_bytes: u64,
    pub session_upload_bytes: u64,
    pub ping_ms: Option<u32>,
    pub ping_target: String,
}

fn detect_local_ipv4() -> Option<String> {
    let sock = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
    sock.connect("1.1.1.1:80").ok()?;
    let addr = sock.local_addr().ok()?;
    let ip = addr.ip().to_string();
    if ip == "0.0.0.0" || ip.starts_with("127.") {
        None
    } else {
        Some(ip)
    }
}

pub struct NetworkState {
    pub current: Arc<Mutex<Option<NetworkPayload>>>,
    pub ping_target: Arc<Mutex<String>>,
    pub session_totals: Arc<Mutex<(u64, u64)>>,
}

struct InterfaceSnapshot {
    is_connected: bool,
    adapter_name: String,
    connection_type: String,
    total_rx_bytes: u64,
    total_tx_bytes: u64,
}

fn is_virtual_or_filter_desc(desc_lower: &str) -> bool {
    desc_lower.contains("wfp")
        || desc_lower.contains("qos")
        || desc_lower.contains("filter")
        || desc_lower.contains("miniport")
        || desc_lower.contains("virtual")
        || desc_lower.contains("loopback")
        || desc_lower.contains("kernel debug")
        || desc_lower.contains("hyper-v")
        || desc_lower.contains("bluetooth")
}

unsafe fn read_interfaces_snapshot() -> InterfaceSnapshot {
    let mut table_ptr: *mut MIB_IF_TABLE2 = std::ptr::null_mut();
    let err = GetIfTable2(&mut table_ptr);
    if err.0 != 0 || table_ptr.is_null() {
        return InterfaceSnapshot {
            is_connected: false,
            adapter_name: "Nessuna rete".to_string(),
            connection_type: "Offline".to_string(),
            total_rx_bytes: 0,
            total_tx_bytes: 0,
        };
    }

    let count = (*table_ptr).NumEntries as usize;
    let rows = std::slice::from_raw_parts((*table_ptr).Table.as_ptr(), count);

    let mut total_rx: u64 = 0;
    let mut total_tx: u64 = 0;
    let mut best_adapter: Option<(u64, String, String)> = None;

    for row in rows {
        if row.Type == IF_TYPE_SOFTWARE_LOOPBACK {
            continue;
        }
        if row.OperStatus != IfOperStatusUp || row.MediaConnectState != MediaConnectStateConnected {
            continue;
        }
        if row.PhysicalAddressLength == 0 {
            continue;
        }

        let desc_end = row
            .Description
            .iter()
            .position(|&c| c == 0)
            .unwrap_or(row.Description.len());
        let desc = String::from_utf16_lossy(&row.Description[..desc_end])
            .trim()
            .to_string();
        let desc_lower = desc.to_lowercase();

        if is_virtual_or_filter_desc(&desc_lower) {
            continue;
        }

        let alias_end = row
            .Alias
            .iter()
            .position(|&c| c == 0)
            .unwrap_or(row.Alias.len());
        let alias = String::from_utf16_lossy(&row.Alias[..alias_end])
            .trim()
            .to_string();

        let conn_type = if row.Type == IF_TYPE_IEEE80211 || alias.to_lowercase().contains("wi-fi") {
            "Wi-Fi".to_string()
        } else if row.Type == IF_TYPE_ETHERNET_CSMACD {
            "Ethernet".to_string()
        } else {
            "Rete".to_string()
        };

        let display_name = if !alias.is_empty() && !desc.is_empty() {
            format!("{alias} · {desc}")
        } else if !alias.is_empty() {
            alias
        } else if !desc.is_empty() {
            desc
        } else {
            "Scheda di rete".to_string()
        };

        total_rx = total_rx.saturating_add(row.InOctets);
        total_tx = total_tx.saturating_add(row.OutOctets);

        let traffic_score = row.InOctets.saturating_add(row.OutOctets).saturating_add(1);
        if best_adapter
            .as_ref()
            .map(|(best_score, _, _)| traffic_score > *best_score)
            .unwrap_or(true)
        {
            best_adapter = Some((traffic_score, display_name, conn_type));
        }
    }

    FreeMibTable(table_ptr as *const c_void);

    match best_adapter {
        Some((_, adapter_name, connection_type)) => InterfaceSnapshot {
            is_connected: true,
            adapter_name,
            connection_type,
            total_rx_bytes: total_rx,
            total_tx_bytes: total_tx,
        },
        None => InterfaceSnapshot {
            is_connected: false,
            adapter_name: "Disconnesso".to_string(),
            connection_type: "Offline".to_string(),
            total_rx_bytes: 0,
            total_tx_bytes: 0,
        },
    }
}

fn measure_tcp_ping_ms(host: &str) -> Option<u32> {
    let trimmed = host.trim();
    if trimmed.is_empty() {
        return None;
    }

    let addr_str = if trimmed.contains(':') {
        trimmed.to_string()
    } else if trimmed == "8.8.8.8" || trimmed == "8.8.4.4" {
        format!("{trimmed}:53")
    } else {
        format!("{trimmed}:443")
    };

    let socket_addr = addr_str.to_socket_addrs().ok()?.next()?;
    let start = Instant::now();
    if TcpStream::connect_timeout(&socket_addr, Duration::from_millis(900)).is_ok() {
        Some(start.elapsed().as_millis().max(1) as u32)
    } else {
        None
    }
}

pub fn init_network(app: AppHandle) -> NetworkState {
    let current: Arc<Mutex<Option<NetworkPayload>>> = Arc::new(Mutex::new(None));
    let ping_target = Arc::new(Mutex::new("1.1.1.1".to_string()));
    let session_totals = Arc::new(Mutex::new((0u64, 0u64)));

    let current_clone = current.clone();
    let ping_target_clone = ping_target.clone();
    let session_clone = session_totals.clone();

    std::thread::spawn(move || {
        let initial = unsafe { read_interfaces_snapshot() };
        let mut prev_rx = initial.total_rx_bytes;
        let mut prev_tx = initial.total_tx_bytes;
        let mut prev_time = Instant::now();
        let mut cached_ping: Option<u32> = None;
        let mut last_ping_check = Instant::now() - Duration::from_secs(60);
        let mut cached_ip: Option<String> = None;
        let mut last_ip_check = Instant::now() - Duration::from_secs(60);
        let mut last_adapter = String::new();

        loop {
            let detailed = NETWORK_DETAILED_CONSUMERS.load(Ordering::SeqCst) > 0;
            std::thread::sleep(Duration::from_millis(if detailed { 1000 } else { 3000 }));
            if crate::is_widgets_paused() {
                let mut guard = current_clone.lock().unwrap();
                if guard.is_some() {
                    *guard = None;
                }
                prev_rx = 0;
                prev_tx = 0;
                continue;
            }

            let snap = unsafe { read_interfaces_snapshot() };
            let now = Instant::now();
            let elapsed_secs = now.duration_since(prev_time).as_secs_f64().max(0.2);

            let (dl_bps, ul_bps) =
                if snap.is_connected && prev_rx > 0 && snap.total_rx_bytes >= prev_rx {
                    let d_rx = snap.total_rx_bytes - prev_rx;
                    let d_tx = snap.total_tx_bytes.saturating_sub(prev_tx);

                    {
                        let mut sess = session_clone.lock().unwrap();
                        sess.0 = sess.0.saturating_add(d_rx);
                        sess.1 = sess.1.saturating_add(d_tx);
                    }

                    (
                        (d_rx as f64 / elapsed_secs).round() as u64,
                        (d_tx as f64 / elapsed_secs).round() as u64,
                    )
                } else {
                    (0, 0)
                };

            prev_rx = snap.total_rx_bytes;
            prev_tx = snap.total_tx_bytes;
            prev_time = now;

            let target = ping_target_clone.lock().unwrap().clone();
            let ping_interval = if detailed {
                Duration::from_secs(5)
            } else {
                Duration::from_secs(30)
            };
            if snap.is_connected {
                if cached_ping.is_none() || last_ping_check.elapsed() >= ping_interval {
                    last_ping_check = Instant::now();
                    cached_ping = measure_tcp_ping_ms(&target);
                }
            } else {
                cached_ping = None;
            }

            let (sess_dl, sess_ul) = *session_clone.lock().unwrap();

            let local_ip = if snap.is_connected {
                if snap.adapter_name != last_adapter
                    || cached_ip.is_none()
                    || last_ip_check.elapsed() >= Duration::from_secs(30)
                {
                    last_adapter = snap.adapter_name.clone();
                    last_ip_check = Instant::now();
                    cached_ip = detect_local_ipv4();
                }
                cached_ip.clone()
            } else {
                last_adapter.clear();
                cached_ip = None;
                None
            };

            let payload = NetworkPayload {
                is_connected: snap.is_connected,
                adapter_name: snap.adapter_name,
                connection_type: snap.connection_type,
                local_ip,
                download_bytes_per_sec: dl_bps,
                upload_bytes_per_sec: ul_bps,
                session_download_bytes: sess_dl,
                session_upload_bytes: sess_ul,
                ping_ms: cached_ping,
                ping_target: target,
            };

            let mut guard = current_clone.lock().unwrap();
            if *guard != Some(payload.clone()) {
                *guard = Some(payload.clone());
                let _ = app.emit("network:update", &payload);
            }
        }
    });

    NetworkState {
        current,
        ping_target,
        session_totals,
    }
}

#[tauri::command]
pub fn set_network_detailed_active(active: bool) {
    if active {
        NETWORK_DETAILED_CONSUMERS.fetch_add(1, Ordering::SeqCst);
    } else {
        let _ = NETWORK_DETAILED_CONSUMERS.try_update(Ordering::SeqCst, Ordering::SeqCst, |v| {
            Some(v.saturating_sub(1))
        });
    }
}

#[tauri::command]
pub fn get_network_state(state: State<'_, NetworkState>) -> Option<NetworkPayload> {
    state.current.lock().ok().and_then(|g| g.clone())
}

#[tauri::command]
pub fn set_network_ping_target(target: String, state: State<'_, NetworkState>) {
    let clean = target.trim().to_string();
    if !clean.is_empty() {
        *state.ping_target.lock().unwrap() = clean;
    }
}

#[tauri::command]
pub fn reset_network_session(state: State<'_, NetworkState>) {
    *state.session_totals.lock().unwrap() = (0, 0);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filters_virtual_and_kernel_network_adapters() {
        assert!(is_virtual_or_filter_desc(
            "hyper-v virtual ethernet adapter"
        ));
        assert!(is_virtual_or_filter_desc("wan miniport (ip)"));
        assert!(is_virtual_or_filter_desc(
            "bluetooth device (personal area network)"
        ));
        assert!(!is_virtual_or_filter_desc("intel(r) wi-fi 6 ax201 160mhz"));
        assert!(!is_virtual_or_filter_desc(
            "realtek pcie gbe family controller"
        ));
    }
}
