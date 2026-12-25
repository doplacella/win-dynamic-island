use serde::Serialize;
use std::collections::{HashMap, VecDeque};
use std::f32::consts::PI;
use std::ffi::{c_void, OsStr};
use std::os::windows::ffi::OsStrExt;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};

static SPECTRUM_CONSUMERS: AtomicU32 = AtomicU32::new(0);
static VOLUME_LIVE_IN_ULTRA: AtomicBool = AtomicBool::new(true);

pub fn set_volume_live_in_ultra(enabled: bool) {
    VOLUME_LIVE_IN_ULTRA.store(enabled, Ordering::SeqCst);
}
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};
use windows::core::{Interface, GUID, HRESULT, PCWSTR, PWSTR};
use windows::Win32::Foundation::{CloseHandle, MAX_PATH};
use windows::Win32::Media::Audio::Endpoints::{IAudioEndpointVolume, IAudioMeterInformation};
use windows::Win32::Media::Audio::{
    eCommunications, eConsole, eMultimedia, eRender, AudioSessionStateExpired, ERole,
    IAudioCaptureClient, IAudioClient, IAudioSessionControl, IAudioSessionControl2,
    IAudioSessionManager2, IMMDevice, IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator,
    AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK, DEVICE_STATE_ACTIVE, WAVEFORMATEX,
};
use windows::Win32::System::Com::StructuredStorage::{PropVariantClear, PropVariantToStringAlloc};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL,
    COINIT_MULTITHREADED, STGM_READ,
};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::Shell::PropertiesSystem::PROPERTYKEY;

const BAND_COUNT: usize = 16;
const FFT_WINDOW_SIZE: usize = 1024;
const AUDCLNT_BUFFERFLAGS_SILENT_MASK: u32 = 0x2;

// PKEY_Device_FriendlyName = {a45c254e-df1c-4efd-8020-67d146a850e0}, 14
const PKEY_DEVICE_FRIENDLY_NAME: PROPERTYKEY = PROPERTYKEY {
    fmtid: GUID::from_values(
        0xa45c254e,
        0xdf1c,
        0x4efd,
        [0x80, 0x20, 0x67, 0xd1, 0x46, 0xa8, 0x50, 0xe0],
    ),
    pid: 14,
};

// COM CLSID & IID for Windows PolicyConfigClient (switching default audio playback device)
const CLSID_POLICY_CONFIG_CLIENT: GUID = GUID::from_values(
    0x870af99c,
    0x171d,
    0x4f9e,
    [0xaf, 0x0d, 0xe6, 0x3d, 0xf4, 0x0c, 0x2b, 0xc9],
);

const IID_POLICY_CONFIG: GUID = GUID::from_values(
    0xf8679f50,
    0x850a,
    0x41cf,
    [0x9c, 0x72, 0x43, 0x0f, 0x29, 0x02, 0x90, 0xc8],
);

#[repr(C)]
struct IPolicyConfigVtbl {
    query_interface:
        unsafe extern "system" fn(*mut c_void, *const GUID, *mut *mut c_void) -> HRESULT,
    add_ref: unsafe extern "system" fn(*mut c_void) -> u32,
    release: unsafe extern "system" fn(*mut c_void) -> u32,
    get_mix_format: unsafe extern "system" fn(*mut c_void, PCWSTR, *mut *mut c_void) -> HRESULT,
    get_device_format:
        unsafe extern "system" fn(*mut c_void, PCWSTR, i32, *mut *mut c_void) -> HRESULT,
    reset_device_format: unsafe extern "system" fn(*mut c_void, PCWSTR) -> HRESULT,
    set_device_format:
        unsafe extern "system" fn(*mut c_void, PCWSTR, *mut c_void, *mut c_void) -> HRESULT,
    get_processing_period:
        unsafe extern "system" fn(*mut c_void, PCWSTR, i32, *mut i64, *mut i64) -> HRESULT,
    set_processing_period: unsafe extern "system" fn(*mut c_void, PCWSTR, *mut i64) -> HRESULT,
    get_share_mode: unsafe extern "system" fn(*mut c_void, PCWSTR, *mut c_void) -> HRESULT,
    set_share_mode: unsafe extern "system" fn(*mut c_void, PCWSTR, *mut c_void) -> HRESULT,
    get_property_value:
        unsafe extern "system" fn(*mut c_void, PCWSTR, *const PROPERTYKEY, *mut c_void) -> HRESULT,
    set_property_value:
        unsafe extern "system" fn(*mut c_void, PCWSTR, *const PROPERTYKEY, *mut c_void) -> HRESULT,
    set_default_endpoint: unsafe extern "system" fn(*mut c_void, PCWSTR, ERole) -> HRESULT,
    set_endpoint_visibility: unsafe extern "system" fn(*mut c_void, PCWSTR, i32) -> HRESULT,
}

#[repr(C)]
struct IPolicyConfigRaw {
    vtbl: *const IPolicyConfigVtbl,
}

unsafe fn set_system_default_audio_device(device_id: &str) -> Result<(), String> {
    let unk: windows::core::IUnknown =
        CoCreateInstance(&CLSID_POLICY_CONFIG_CLIENT, None, CLSCTX_ALL)
            .map_err(|e| format!("PolicyConfig non disponibile: {e}"))?;

    let mut raw_ptr: *mut c_void = std::ptr::null_mut();
    let hr = unk.query(&IID_POLICY_CONFIG, &mut raw_ptr);
    if hr.is_err() || raw_ptr.is_null() {
        return Err("Interfaccia audio IPolicyConfig non supportata".to_string());
    }

    let policy = raw_ptr as *mut IPolicyConfigRaw;
    let wide_id: Vec<u16> = OsStr::new(device_id)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let pcw = PCWSTR(wide_id.as_ptr());

    let r1 = ((*(*policy).vtbl).set_default_endpoint)(raw_ptr, pcw, eConsole);
    let _ = ((*(*policy).vtbl).set_default_endpoint)(raw_ptr, pcw, eMultimedia);
    let _ = ((*(*policy).vtbl).set_default_endpoint)(raw_ptr, pcw, eCommunications);

    ((*(*policy).vtbl).release)(raw_ptr);

    if r1.is_ok() {
        Ok(())
    } else {
        Err(format!("Cambio dispositivo audio fallito ({:?})", r1))
    }
}

// 16 frequenze centrali spaziate logaritmicamente dai sub-bassi (55 Hz) agli acuti (11 kHz)
const BAND_FREQS_HZ: [f32; BAND_COUNT] = [
    55.0, 80.0, 115.0, 165.0, 235.0, 330.0, 470.0, 660.0, 930.0, 1300.0, 1850.0, 2600.0, 3650.0,
    5150.0, 7300.0, 10500.0,
];

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AudioOutputDevice {
    pub id: String,
    pub name: String,
    pub is_default: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AppAudioSessionItem {
    pub pid: u32,
    pub name: String,
    pub volume_percent: u32,
    pub is_muted: bool,
    pub is_system_sounds: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VolumePayload {
    pub volume_percent: u32,
    pub is_muted: bool,
    pub active_device_id: String,
    pub active_device_name: String,
    pub output_devices: Vec<AudioOutputDevice>,
    pub app_sessions: Vec<AppAudioSessionItem>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VolumeSpectrumPayload {
    pub bands: Vec<u8>,
    pub peak_percent: u8,
    pub is_active: bool,
}

impl Default for VolumeSpectrumPayload {
    fn default() -> Self {
        Self {
            bands: vec![0; BAND_COUNT],
            peak_percent: 0,
            is_active: false,
        }
    }
}

pub enum VolumeCommand {
    SetLevel(u32),
    ToggleMute,
    SelectDevice(String),
    SetAppVolume(u32, u32),
    ToggleAppMute(u32),
}

pub struct VolumeState {
    pub current: Arc<Mutex<Option<VolumePayload>>>,
    pub spectrum: Arc<Mutex<VolumeSpectrumPayload>>,
    pub cmd_tx: Sender<VolumeCommand>,
}

unsafe fn get_or_create_enumerator(
    cached: &mut Option<IMMDeviceEnumerator>,
) -> windows::core::Result<IMMDeviceEnumerator> {
    if let Some(ref e) = cached {
        return Ok(e.clone());
    }
    let created: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
    *cached = Some(created.clone());
    Ok(created)
}

unsafe fn get_default_endpoint_volume_cached(
    cached_enum: &mut Option<IMMDeviceEnumerator>,
) -> windows::core::Result<IAudioEndpointVolume> {
    let enumerator = get_or_create_enumerator(cached_enum)?;
    match enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) {
        Ok(device) => device.Activate(CLSCTX_ALL, None),
        Err(err) => {
            *cached_enum = None;
            Err(err)
        }
    }
}

unsafe fn get_default_meter_info() -> windows::core::Result<IAudioMeterInformation> {
    let enumerator: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
    let device = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia)?;
    device.Activate(CLSCTX_ALL, None)
}

unsafe fn read_device_id(device: &IMMDevice) -> String {
    if let Ok(pwstr) = device.GetId() {
        let s = pwstr.to_string().unwrap_or_default();
        CoTaskMemFree(Some(pwstr.0 as *const c_void));
        s
    } else {
        String::new()
    }
}

unsafe fn read_device_friendly_name(device: &IMMDevice) -> String {
    if let Ok(store) = device.OpenPropertyStore(STGM_READ) {
        if let Ok(mut prop) = store.GetValue(&PKEY_DEVICE_FRIENDLY_NAME) {
            let name = PropVariantToStringAlloc(&prop)
                .ok()
                .map(|pw: PWSTR| {
                    let s = pw.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(pw.0 as *const c_void));
                    s
                })
                .unwrap_or_default();
            let _ = PropVariantClear(&mut prop);
            if !name.trim().is_empty() {
                return name.trim().to_string();
            }
        }
    }
    "Dispositivo Audio".to_string()
}

unsafe fn enumerate_output_devices(
    enumerator: &IMMDeviceEnumerator,
) -> (String, String, Vec<AudioOutputDevice>) {
    let default_id = enumerator
        .GetDefaultAudioEndpoint(eRender, eMultimedia)
        .ok()
        .map(|d| read_device_id(&d))
        .unwrap_or_default();

    let mut devices = Vec::new();
    let mut active_name = "Altoparlanti".to_string();

    if let Ok(collection) = enumerator.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE) {
        let count = collection.GetCount().unwrap_or(0);
        for i in 0..count {
            if let Ok(dev) = collection.Item(i) {
                let id = read_device_id(&dev);
                let name = read_device_friendly_name(&dev);
                let is_default = !default_id.is_empty() && id == default_id;
                if is_default {
                    active_name = name.clone();
                }
                devices.push(AudioOutputDevice {
                    id,
                    name,
                    is_default,
                });
            }
        }
    }

    (default_id, active_name, devices)
}

fn friendly_process_name(pid: u32) -> Option<String> {
    if pid == 0 {
        return None;
    }
    unsafe {
        let hproc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = [0u16; MAX_PATH as usize];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(
            hproc,
            PROCESS_NAME_WIN32,
            PWSTR(buf.as_mut_ptr()),
            &mut len,
        )
        .is_ok();
        let _ = CloseHandle(hproc);
        if !ok || len == 0 {
            return None;
        }
        let full = String::from_utf16_lossy(&buf[..len as usize]);
        let stem = Path::new(&full)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .trim();
        if stem.is_empty() {
            return None;
        }
        let pretty = match stem.to_ascii_lowercase().as_str() {
            "chrome" => "Google Chrome".to_string(),
            "msedge" => "Microsoft Edge".to_string(),
            "firefox" => "Mozilla Firefox".to_string(),
            "brave" => "Brave Browser".to_string(),
            "opera" => "Opera".to_string(),
            "spotify" => "Spotify".to_string(),
            "vlc" => "VLC Media Player".to_string(),
            "discord" => "Discord".to_string(),
            "teams" | "ms-teams" => "Microsoft Teams".to_string(),
            "zoom" => "Zoom".to_string(),
            "whatsapp" | "whatsapp.root" => "WhatsApp".to_string(),
            "telegram" => "Telegram".to_string(),
            "steamwebhelper" | "steam" => "Steam".to_string(),
            "obs64" | "obs32" => "OBS Studio".to_string(),
            _ => {
                let mut chars = stem.chars();
                match chars.next() {
                    Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                    None => stem.to_string(),
                }
            }
        };
        Some(pretty)
    }
}

unsafe fn enumerate_app_sessions(default_device: &IMMDevice) -> Vec<AppAudioSessionItem> {
    let Ok(session_mgr) = default_device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
        return Vec::new();
    };
    let Ok(session_enum) = session_mgr.GetSessionEnumerator() else {
        return Vec::new();
    };
    let count = session_enum.GetCount().unwrap_or(0);
    let mut grouped: HashMap<(u32, String), AppAudioSessionItem> = HashMap::new();

    for i in 0..count {
        let Ok(ctrl): windows::core::Result<IAudioSessionControl> = session_enum.GetSession(i)
        else {
            continue;
        };
        if ctrl.GetState().ok() == Some(AudioSessionStateExpired) {
            continue;
        }
        let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
            continue;
        };
        let Ok(simple_vol) = ctrl.cast::<ISimpleAudioVolume>() else {
            continue;
        };

        let is_sys = ctrl2.IsSystemSoundsSession().0 == 0;
        let pid = ctrl2.GetProcessId().unwrap_or(0);

        if !is_sys && pid == 0 {
            continue;
        }

        let app_name = if is_sys {
            "Suoni di sistema".to_string()
        } else {
            let disp = ctrl
                .GetDisplayName()
                .ok()
                .map(|pw| {
                    let s = pw.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(pw.0 as *const c_void));
                    s
                })
                .unwrap_or_default();
            if !disp.trim().is_empty() && !disp.starts_with('@') {
                disp.trim().to_string()
            } else {
                friendly_process_name(pid).unwrap_or_else(|| format!("App #{pid}"))
            }
        };

        let scalar = simple_vol.GetMasterVolume().unwrap_or(1.0);
        let vol_pct = (scalar.clamp(0.0, 1.0) * 100.0).round() as u32;
        let muted = simple_vol.GetMute().map(|b| b.as_bool()).unwrap_or(false);

        let key = (if is_sys { 0 } else { pid }, app_name.clone());
        grouped
            .entry(key)
            .and_modify(|existing| {
                if vol_pct > existing.volume_percent {
                    existing.volume_percent = vol_pct;
                }
                existing.is_muted = existing.is_muted && muted;
            })
            .or_insert(AppAudioSessionItem {
                pid: if is_sys { 0 } else { pid },
                name: app_name,
                volume_percent: vol_pct,
                is_muted: muted,
                is_system_sounds: is_sys,
            });
    }

    let mut items: Vec<AppAudioSessionItem> = grouped.into_values().collect();
    items.sort_by(|a, b| {
        a.is_system_sounds
            .cmp(&b.is_system_sounds)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    items
}

unsafe fn set_session_volume_for_pid(target_pid: u32, percent: u32) {
    let Ok(enumerator): windows::core::Result<IMMDeviceEnumerator> =
        CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
    else {
        return;
    };
    let Ok(device) = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) else {
        return;
    };
    let Ok(session_mgr) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
        return;
    };
    let Ok(session_enum) = session_mgr.GetSessionEnumerator() else {
        return;
    };
    let count = session_enum.GetCount().unwrap_or(0);
    let scalar = (percent.min(100) as f32) / 100.0;

    for i in 0..count {
        let Ok(ctrl) = session_enum.GetSession(i) else {
            continue;
        };
        let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
            continue;
        };
        let is_sys = ctrl2.IsSystemSoundsSession().0 == 0;
        let pid = if is_sys {
            0
        } else {
            ctrl2.GetProcessId().unwrap_or(0)
        };
        if pid == target_pid {
            if let Ok(simple_vol) = ctrl.cast::<ISimpleAudioVolume>() {
                let _ = simple_vol.SetMasterVolume(scalar, std::ptr::null());
                if percent > 0 {
                    let _ = simple_vol.SetMute(false, std::ptr::null());
                }
            }
        }
    }
}

unsafe fn toggle_session_mute_for_pid(target_pid: u32) {
    let Ok(enumerator): windows::core::Result<IMMDeviceEnumerator> =
        CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
    else {
        return;
    };
    let Ok(device) = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) else {
        return;
    };
    let Ok(session_mgr) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
        return;
    };
    let Ok(session_enum) = session_mgr.GetSessionEnumerator() else {
        return;
    };
    let count = session_enum.GetCount().unwrap_or(0);
    let mut target_mute: Option<bool> = None;

    for i in 0..count {
        let Ok(ctrl) = session_enum.GetSession(i) else {
            continue;
        };
        let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
            continue;
        };
        let is_sys = ctrl2.IsSystemSoundsSession().0 == 0;
        let pid = if is_sys {
            0
        } else {
            ctrl2.GetProcessId().unwrap_or(0)
        };
        if pid == target_pid {
            if let Ok(simple_vol) = ctrl.cast::<ISimpleAudioVolume>() {
                let next_m = target_mute
                    .unwrap_or_else(|| !simple_vol.GetMute().map(|b| b.as_bool()).unwrap_or(false));
                target_mute = Some(next_m);
                let _ = simple_vol.SetMute(next_m, std::ptr::null());
            }
        }
    }
}

unsafe fn read_volume_payload(
    cached_enum: &mut Option<IMMDeviceEnumerator>,
    refresh_devices: bool,
    refresh_sessions: bool,
    cached_heavy: &mut (
        String,
        String,
        Vec<AudioOutputDevice>,
        Vec<AppAudioSessionItem>,
    ),
) -> Option<VolumePayload> {
    let enumerator = get_or_create_enumerator(cached_enum).ok()?;
    let device = match enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) {
        Ok(d) => d,
        Err(_) => {
            *cached_enum = None;
            return None;
        }
    };
    let endpoint: IAudioEndpointVolume = match device.Activate(CLSCTX_ALL, None) {
        Ok(ep) => ep,
        Err(_) => {
            *cached_enum = None;
            return None;
        }
    };

    let scalar = endpoint.GetMasterVolumeLevelScalar().ok()?;
    let muted = endpoint
        .GetMute()
        .ok()
        .map(|b| b.as_bool())
        .unwrap_or(false);
    let percent = (scalar.clamp(0.0, 1.0) * 100.0).round() as u32;

    if refresh_devices {
        let (active_device_id, active_device_name, output_devices) =
            enumerate_output_devices(&enumerator);
        cached_heavy.0 = active_device_id;
        cached_heavy.1 = active_device_name;
        cached_heavy.2 = output_devices;
    }
    if refresh_sessions {
        cached_heavy.3 = enumerate_app_sessions(&device);
    }

    Some(VolumePayload {
        volume_percent: percent,
        is_muted: muted,
        active_device_id: cached_heavy.0.clone(),
        active_device_name: cached_heavy.1.clone(),
        output_devices: cached_heavy.2.clone(),
        app_sessions: cached_heavy.3.clone(),
    })
}

struct LoopbackCapture {
    audio_client: IAudioClient,
    capture_client: IAudioCaptureClient,
    sample_rate: u32,
    channels: usize,
    bits_per_sample: u16,
    is_float: bool,
}

impl Drop for LoopbackCapture {
    fn drop(&mut self) {
        unsafe {
            let _ = self.audio_client.Stop();
        }
    }
}

unsafe fn open_loopback_capture() -> windows::core::Result<LoopbackCapture> {
    let enumerator: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
    let device = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia)?;
    let audio_client: IAudioClient = device.Activate(CLSCTX_ALL, None)?;

    let pwfx: *mut WAVEFORMATEX = audio_client.GetMixFormat()?;
    if pwfx.is_null() {
        return Err(windows::core::Error::from_win32());
    }

    let sample_rate = (*pwfx).nSamplesPerSec.max(8000);
    let channels = ((*pwfx).nChannels as usize).max(1);
    let bits_per_sample = (*pwfx).wBitsPerSample;
    let format_tag = (*pwfx).wFormatTag;
    let is_float = bits_per_sample == 32 && (format_tag == 3 || format_tag == 0xFFFE);

    let init_res = audio_client.Initialize(
        AUDCLNT_SHAREMODE_SHARED,
        AUDCLNT_STREAMFLAGS_LOOPBACK,
        10_000_000,
        0,
        pwfx,
        None,
    );

    CoTaskMemFree(Some(pwfx as *const c_void));
    init_res?;

    let capture_client: IAudioCaptureClient = audio_client.GetService()?;
    audio_client.Start()?;

    Ok(LoopbackCapture {
        audio_client,
        capture_client,
        sample_rate,
        channels,
        bits_per_sample,
        is_float,
    })
}

fn push_sample_ring(ring: &mut VecDeque<f32>, val: f32) {
    if ring.len() >= FFT_WINDOW_SIZE {
        ring.pop_front();
    }
    ring.push_back(val);
}

unsafe fn drain_loopback_packets(
    cap: &LoopbackCapture,
    ring: &mut VecDeque<f32>,
) -> Result<bool, ()> {
    let mut got_audio = false;
    let mut packet_size = cap.capture_client.GetNextPacketSize().map_err(|_| ())?;

    while packet_size > 0 {
        let mut data_ptr: *mut u8 = std::ptr::null_mut();
        let mut num_frames: u32 = 0;
        let mut flags: u32 = 0;

        cap.capture_client
            .GetBuffer(&mut data_ptr, &mut num_frames, &mut flags, None, None)
            .map_err(|_| ())?;

        let frames = num_frames as usize;
        let is_silent = (flags & AUDCLNT_BUFFERFLAGS_SILENT_MASK) != 0 || data_ptr.is_null();

        if frames > 0 {
            if is_silent {
                let step = (frames / 256).max(1);
                for _ in (0..frames).step_by(step) {
                    push_sample_ring(ring, 0.0);
                }
            } else if cap.is_float && cap.bits_per_sample == 32 {
                let total_samples = frames * cap.channels;
                let samples = std::slice::from_raw_parts(data_ptr as *const f32, total_samples);
                for f in 0..frames {
                    let base = f * cap.channels;
                    let mut sum = 0.0f32;
                    for ch in 0..cap.channels {
                        sum += samples[base + ch];
                    }
                    let mono = sum / (cap.channels as f32);
                    if mono.abs() > 0.0004 {
                        got_audio = true;
                    }
                    push_sample_ring(ring, mono);
                }
            } else if cap.bits_per_sample == 16 {
                let total_samples = frames * cap.channels;
                let samples = std::slice::from_raw_parts(data_ptr as *const i16, total_samples);
                for f in 0..frames {
                    let base = f * cap.channels;
                    let mut sum = 0.0f32;
                    for ch in 0..cap.channels {
                        sum += (samples[base + ch] as f32) / 32768.0;
                    }
                    let mono = sum / (cap.channels as f32);
                    if mono.abs() > 0.0004 {
                        got_audio = true;
                    }
                    push_sample_ring(ring, mono);
                }
            }
        }

        cap.capture_client
            .ReleaseBuffer(num_frames)
            .map_err(|_| ())?;

        packet_size = cap.capture_client.GetNextPacketSize().map_err(|_| ())?;
    }

    Ok(got_audio)
}

fn compute_goertzel_bands(
    ring: &VecDeque<f32>,
    sample_rate: u32,
    hann: &[f32],
    smoothed: &mut [f32; BAND_COUNT],
) -> VolumeSpectrumPayload {
    if ring.len() < FFT_WINDOW_SIZE {
        return VolumeSpectrumPayload::default();
    }

    let n = FFT_WINDOW_SIZE as f32;
    let sr = sample_rate.max(8000) as f32;

    let mut windowed = [0.0f32; FFT_WINDOW_SIZE];
    let mut rms_acc = 0.0f32;
    for (idx, (&s, &w)) in ring.iter().zip(hann.iter()).enumerate() {
        windowed[idx] = s * w;
        rms_acc += s * s;
    }

    let rms = (rms_acc / n).sqrt();
    let peak_percent = ((rms * 340.0).clamp(0.0, 100.0)).round() as u8;

    let mut out_bands = Vec::with_capacity(BAND_COUNT);
    let mut any_active = false;

    for (band_idx, &freq) in BAND_FREQS_HZ.iter().enumerate() {
        let target_freq = freq.min(sr * 0.45);
        let k = ((0.5 + (n * target_freq) / sr).floor()).max(1.0);
        let omega = (2.0 * PI * k) / n;
        let coeff = 2.0 * omega.cos();

        let mut q0: f32;
        let mut q1 = 0.0f32;
        let mut q2 = 0.0f32;

        for &sample in &windowed {
            q0 = coeff * q1 - q2 + sample;
            q2 = q1;
            q1 = q0;
        }

        let power = (q1 * q1 + q2 * q2 - q1 * q2 * coeff).max(0.0);
        let magnitude = power.sqrt() / (n * 0.5);

        let tilt = 1.0 + (band_idx as f32) * 0.16;
        let scaled = (magnitude * 15.0 * tilt).powf(0.62) * 100.0;
        let clamped = scaled.clamp(0.0, 100.0);

        let alpha = if clamped > smoothed[band_idx] {
            0.62
        } else {
            0.34
        };
        smoothed[band_idx] = smoothed[band_idx] * (1.0 - alpha) + clamped * alpha;
        if smoothed[band_idx] < 1.2 {
            smoothed[band_idx] = 0.0;
        }

        let val = smoothed[band_idx].round() as u8;
        if val > 2 {
            any_active = true;
        }
        out_bands.push(val);
    }

    VolumeSpectrumPayload {
        bands: out_bands,
        peak_percent,
        is_active: any_active,
    }
}

pub fn init_volume(app: AppHandle) -> VolumeState {
    let current: Arc<Mutex<Option<VolumePayload>>> = Arc::new(Mutex::new(None));
    let spectrum: Arc<Mutex<VolumeSpectrumPayload>> =
        Arc::new(Mutex::new(VolumeSpectrumPayload::default()));

    let current_clone = current.clone();
    let spectrum_clone = spectrum.clone();
    let (cmd_tx, cmd_rx) = mpsc::channel::<VolumeCommand>();

    std::thread::spawn(move || unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);

        let hann: Vec<f32> = (0..FFT_WINDOW_SIZE)
            .map(|i| 0.5 * (1.0 - ((2.0 * PI * (i as f32)) / ((FFT_WINDOW_SIZE - 1) as f32)).cos()))
            .collect();

        let mut ring: VecDeque<f32> = VecDeque::from(vec![0.0; FFT_WINDOW_SIZE]);
        let mut smoothed = [0.0f32; BAND_COUNT];
        let mut loopback: Option<LoopbackCapture> = None;
        let mut cached_enum: Option<IMMDeviceEnumerator> = None;
        let mut last_reopen_attempt = Instant::now() - Duration::from_secs(5);
        let mut last_vol_poll = Instant::now() - Duration::from_secs(5);
        let mut last_devices_poll = Instant::now() - Duration::from_secs(60);
        let mut last_sessions_poll = Instant::now() - Duration::from_secs(10);
        let mut cached_heavy: (
            String,
            String,
            Vec<AudioOutputDevice>,
            Vec<AppAudioSessionItem>,
        ) = (
            String::new(),
            "Altoparlanti".to_string(),
            Vec::new(),
            Vec::new(),
        );
        let mut phase_acc = 0.0f32;

        loop {
            let paused = crate::is_widgets_paused();
            let live_in_ultra = VOLUME_LIVE_IN_ULTRA.load(Ordering::SeqCst);
            if paused && !live_in_ultra {
                if loopback.is_some() {
                    loopback = None;
                }
                {
                    let mut guard = current_clone.lock().unwrap();
                    if guard.is_some() {
                        *guard = None;
                    }
                    let mut spec_guard = spectrum_clone.lock().unwrap();
                    if spec_guard.is_active {
                        *spec_guard = VolumeSpectrumPayload::default();
                    }
                }
                std::thread::sleep(Duration::from_millis(700));
                continue;
            }

            let want_spectrum = !paused && SPECTRUM_CONSUMERS.load(Ordering::SeqCst) > 0;
            let wait_timeout = if want_spectrum {
                Duration::from_millis(42)
            } else {
                Duration::from_millis(800)
            };

            if let Ok(cmd) = cmd_rx.recv_timeout(wait_timeout) {
                match cmd {
                    VolumeCommand::SetLevel(percent) => {
                        if let Ok(endpoint) = get_default_endpoint_volume_cached(&mut cached_enum) {
                            let clamped = percent.min(100);
                            let scalar = (clamped as f32) / 100.0;
                            let _ = endpoint.SetMasterVolumeLevelScalar(scalar, std::ptr::null());
                            if clamped > 0 {
                                let _ = endpoint.SetMute(false, std::ptr::null());
                            }
                        }
                    }
                    VolumeCommand::ToggleMute => {
                        if let Ok(endpoint) = get_default_endpoint_volume_cached(&mut cached_enum) {
                            if let Ok(muted) = endpoint.GetMute() {
                                let _ = endpoint.SetMute(!muted.as_bool(), std::ptr::null());
                            }
                        }
                    }
                    VolumeCommand::SelectDevice(device_id) => {
                        if set_system_default_audio_device(&device_id).is_ok() {
                            if want_spectrum {
                                loopback = open_loopback_capture().ok();
                            } else {
                                loopback = None;
                            }
                            last_devices_poll = Instant::now() - Duration::from_secs(60);
                            last_sessions_poll = Instant::now() - Duration::from_secs(10);
                        }
                    }
                    VolumeCommand::SetAppVolume(pid, percent) => {
                        set_session_volume_for_pid(pid, percent);
                        last_sessions_poll = Instant::now() - Duration::from_secs(10);
                    }
                    VolumeCommand::ToggleAppMute(pid) => {
                        toggle_session_mute_for_pid(pid);
                        last_sessions_poll = Instant::now() - Duration::from_secs(10);
                    }
                }
                last_vol_poll = Instant::now() - Duration::from_secs(5);
            }

            // 1. Aggiorna volume master (280ms aperto, 1s a riposo), dispositivi (2.5s/30s) e sessioni app solo se pannello aperto
            let vol_interval = if want_spectrum {
                Duration::from_millis(280)
            } else {
                Duration::from_millis(1000)
            };
            if last_vol_poll.elapsed() >= vol_interval {
                last_vol_poll = Instant::now();
                let devices_interval = if want_spectrum {
                    Duration::from_millis(2500)
                } else {
                    Duration::from_secs(30)
                };
                let refresh_devices = last_devices_poll.elapsed() >= devices_interval;
                if refresh_devices {
                    last_devices_poll = Instant::now();
                }
                let refresh_sessions =
                    want_spectrum && last_sessions_poll.elapsed() >= Duration::from_millis(2500);
                if refresh_sessions {
                    last_sessions_poll = Instant::now();
                }
                let next_payload = read_volume_payload(
                    &mut cached_enum,
                    refresh_devices,
                    refresh_sessions,
                    &mut cached_heavy,
                );
                let mut guard = current_clone.lock().unwrap();
                if *guard != next_payload {
                    *guard = next_payload.clone();
                    let _ = app.emit("volume:update", &next_payload);
                }
            }

            // 2. Cattura spettro audio solo quando il pannello Volume è aperto o staccato sul desktop
            if !want_spectrum {
                if loopback.is_some() {
                    loopback = None;
                    ring.iter_mut().for_each(|s| *s = 0.0);
                    smoothed = [0.0f32; BAND_COUNT];
                }
                let mut spec_guard = spectrum_clone.lock().unwrap();
                if spec_guard.is_active {
                    *spec_guard = VolumeSpectrumPayload::default();
                }
                continue;
            }

            if loopback.is_none() && last_reopen_attempt.elapsed() >= Duration::from_secs(2) {
                last_reopen_attempt = Instant::now();
                loopback = open_loopback_capture().ok();
            }

            let next_spectrum = if let Some(ref cap) = loopback {
                match drain_loopback_packets(cap, &mut ring) {
                    Ok(got_audio) => {
                        if !got_audio {
                            for s in ring.iter_mut() {
                                *s *= 0.68;
                            }
                        }
                        compute_goertzel_bands(&ring, cap.sample_rate, &hann, &mut smoothed)
                    }
                    Err(()) => {
                        loopback = None;
                        VolumeSpectrumPayload::default()
                    }
                }
            } else if let Ok(meter) = get_default_meter_info() {
                let peak = meter.GetPeakValue().unwrap_or(0.0).clamp(0.0, 1.0);
                phase_acc += 0.35;
                let mut out_bands = Vec::with_capacity(BAND_COUNT);
                for (i, sm) in smoothed.iter_mut().enumerate() {
                    let wave = ((phase_acc + (i as f32) * 0.65).sin() * 0.32 + 0.68).max(0.0);
                    let target = (peak * 115.0 * wave).clamp(0.0, 100.0);
                    *sm = *sm * 0.45 + target * 0.55;
                    if *sm < 1.2 {
                        *sm = 0.0;
                    }
                    out_bands.push(sm.round() as u8);
                }
                VolumeSpectrumPayload {
                    bands: out_bands,
                    peak_percent: (peak * 100.0).round() as u8,
                    is_active: peak > 0.005,
                }
            } else {
                VolumeSpectrumPayload::default()
            };

            let mut spec_guard = spectrum_clone.lock().unwrap();
            if *spec_guard != next_spectrum {
                *spec_guard = next_spectrum.clone();
                let _ = app.emit("volume:spectrum", &next_spectrum);
            }
        }

        #[allow(unreachable_code)]
        CoUninitialize();
    });

    VolumeState {
        current,
        spectrum,
        cmd_tx,
    }
}

#[tauri::command]
pub fn set_volume_spectrum_active(active: bool) {
    if active {
        SPECTRUM_CONSUMERS.fetch_add(1, Ordering::SeqCst);
    } else {
        let _ = SPECTRUM_CONSUMERS.try_update(Ordering::SeqCst, Ordering::SeqCst, |v| {
            Some(v.saturating_sub(1))
        });
    }
}

#[tauri::command]
pub fn get_volume_state(state: State<'_, VolumeState>) -> Option<VolumePayload> {
    state.current.lock().ok().and_then(|g| g.clone())
}

#[tauri::command]
pub fn get_volume_spectrum(state: State<'_, VolumeState>) -> VolumeSpectrumPayload {
    state.spectrum.lock().unwrap().clone()
}

#[tauri::command]
pub fn set_volume_level(percent: u32, state: State<'_, VolumeState>) {
    let _ = state.cmd_tx.send(VolumeCommand::SetLevel(percent));
}

#[tauri::command]
pub fn toggle_volume_mute(state: State<'_, VolumeState>) {
    let _ = state.cmd_tx.send(VolumeCommand::ToggleMute);
}

#[tauri::command]
pub fn set_audio_output_device(device_id: String, state: State<'_, VolumeState>) {
    let _ = state.cmd_tx.send(VolumeCommand::SelectDevice(device_id));
}

#[tauri::command]
pub fn set_app_audio_volume(pid: u32, percent: u32, state: State<'_, VolumeState>) {
    let _ = state.cmd_tx.send(VolumeCommand::SetAppVolume(pid, percent));
}

#[tauri::command]
pub fn toggle_app_audio_mute(pid: u32, state: State<'_, VolumeState>) {
    let _ = state.cmd_tx.send(VolumeCommand::ToggleAppMute(pid));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_hann_window() -> Vec<f32> {
        (0..FFT_WINDOW_SIZE)
            .map(|i| 0.5 * (1.0 - ((2.0 * PI * (i as f32)) / ((FFT_WINDOW_SIZE - 1) as f32)).cos()))
            .collect()
    }

    #[test]
    fn push_sample_ring_bounds_capacity_and_evicts_oldest_sample() {
        let mut ring = VecDeque::new();
        for i in 0..(FFT_WINDOW_SIZE + 5) {
            push_sample_ring(&mut ring, i as f32);
        }
        assert_eq!(ring.len(), FFT_WINDOW_SIZE);
        assert!((*ring.front().expect("front") - 5.0).abs() < 1e-6);
        assert!((*ring.back().expect("back") - ((FFT_WINDOW_SIZE + 4) as f32)).abs() < 1e-6);
    }

    #[test]
    fn compute_goertzel_bands_handles_short_ring_and_silence() {
        let hann = test_hann_window();
        let mut smoothed = [0.0f32; BAND_COUNT];
        let short_ring = VecDeque::from(vec![0.5f32; 16]);
        let res_short = compute_goertzel_bands(&short_ring, 48_000, &hann, &mut smoothed);
        assert_eq!(res_short, VolumeSpectrumPayload::default());

        let silent_ring = VecDeque::from(vec![0.0f32; FFT_WINDOW_SIZE]);
        let res_silent = compute_goertzel_bands(&silent_ring, 48_000, &hann, &mut smoothed);
        assert_eq!(res_silent.peak_percent, 0);
        assert!(!res_silent.is_active);
        assert!(res_silent.bands.iter().all(|&b| b == 0));
    }

    #[test]
    fn compute_goertzel_bands_detects_energy_in_930hz_sine_wave() {
        let hann = test_hann_window();
        let mut smoothed = [0.0f32; BAND_COUNT];
        let sr = 48_000.0f32;
        let ring: VecDeque<f32> = (0..FFT_WINDOW_SIZE)
            .map(|i| 0.5 * ((2.0 * PI * 930.0 * (i as f32)) / sr).sin())
            .collect();
        let res = compute_goertzel_bands(&ring, 48_000, &hann, &mut smoothed);
        assert_eq!(res.bands.len(), BAND_COUNT);
        assert!(res.is_active);
        assert!(res.peak_percent > 50);
        // Banda 8 corrisponde a 930 Hz in BAND_FREQS_HZ
        let (max_idx, &max_val) = res
            .bands
            .iter()
            .enumerate()
            .max_by_key(|(_, &v)| v)
            .expect("non-empty bands");
        assert_eq!(max_idx, 8);
        assert!(max_val > 20);
    }
}
