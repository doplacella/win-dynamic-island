use serde::Serialize;
use std::collections::VecDeque;
use std::f32::consts::PI;
use std::ffi::c_void;
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};
use windows::Win32::Media::Audio::Endpoints::{IAudioEndpointVolume, IAudioMeterInformation};
use windows::Win32::Media::Audio::{
    eMultimedia, eRender, IAudioCaptureClient, IAudioClient, IMMDeviceEnumerator,
    MMDeviceEnumerator, AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK, WAVEFORMATEX,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL,
    COINIT_MULTITHREADED,
};

const BAND_COUNT: usize = 16;
const FFT_WINDOW_SIZE: usize = 1024;
const AUDCLNT_BUFFERFLAGS_SILENT_MASK: u32 = 0x2;

// 16 frequenze centrali spaziate logaritmicamente dai sub-bassi (55 Hz) agli acuti (11 kHz)
const BAND_FREQS_HZ: [f32; BAND_COUNT] = [
    55.0, 80.0, 115.0, 165.0, 235.0, 330.0, 470.0, 660.0, 930.0, 1300.0, 1850.0, 2600.0,
    3650.0, 5150.0, 7300.0, 10500.0,
];

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VolumePayload {
    pub volume_percent: u32,
    pub is_muted: bool,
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
}

pub struct VolumeState {
    pub current: Arc<Mutex<Option<VolumePayload>>>,
    pub spectrum: Arc<Mutex<VolumeSpectrumPayload>>,
    pub cmd_tx: Sender<VolumeCommand>,
}

unsafe fn get_default_endpoint_volume() -> windows::core::Result<IAudioEndpointVolume> {
    let enumerator: IMMDeviceEnumerator =
        CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
    let device = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia)?;
    device.Activate(CLSCTX_ALL, None)
}

unsafe fn get_default_meter_info() -> windows::core::Result<IAudioMeterInformation> {
    let enumerator: IMMDeviceEnumerator =
        CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
    let device = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia)?;
    device.Activate(CLSCTX_ALL, None)
}

unsafe fn read_volume_payload() -> Option<VolumePayload> {
    let endpoint = get_default_endpoint_volume().ok()?;
    let scalar = endpoint.GetMasterVolumeLevelScalar().ok()?;
    let muted = endpoint.GetMute().ok().map(|b| b.as_bool()).unwrap_or(false);
    let percent = (scalar.clamp(0.0, 1.0) * 100.0).round() as u32;

    Some(VolumePayload {
        volume_percent: percent,
        is_muted: muted,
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
    let enumerator: IMMDeviceEnumerator =
        CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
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
    // WAVE_FORMAT_IEEE_FLOAT = 3, WAVE_FORMAT_EXTENSIBLE = 0xFFFE (in Windows mix format 32-bit è sempre float)
    let is_float = bits_per_sample == 32 && (format_tag == 3 || format_tag == 0xFFFE);

    let init_res = audio_client.Initialize(
        AUDCLNT_SHAREMODE_SHARED,
        AUDCLNT_STREAMFLAGS_LOOPBACK,
        10_000_000, // buffer da 1 secondo (unità da 100ns)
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

        // Compensazione psicoacustica per bilanciare bassi, medi e acuti
        let tilt = 1.0 + (band_idx as f32) * 0.16;
        let scaled = (magnitude * 15.0 * tilt).powf(0.62) * 100.0;
        let clamped = scaled.clamp(0.0, 100.0);

        // Attacco rapido e rilascio fluido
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
        let mut loopback: Option<LoopbackCapture> = open_loopback_capture().ok();
        let mut last_reopen_attempt = Instant::now();
        let mut last_vol_poll = Instant::now() - Duration::from_secs(1);
        let mut phase_acc = 0.0f32;

        loop {
            if crate::is_widgets_paused() {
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
                std::thread::sleep(Duration::from_millis(500));
                continue;
            }

            if let Ok(cmd) = cmd_rx.recv_timeout(Duration::from_millis(42)) {
                if let Ok(endpoint) = get_default_endpoint_volume() {
                    match cmd {
                        VolumeCommand::SetLevel(percent) => {
                            let clamped = percent.min(100);
                            let scalar = (clamped as f32) / 100.0;
                            let _ = endpoint.SetMasterVolumeLevelScalar(scalar, std::ptr::null());
                            if clamped > 0 {
                                let _ = endpoint.SetMute(false, std::ptr::null());
                            }
                        }
                        VolumeCommand::ToggleMute => {
                            if let Ok(muted) = endpoint.GetMute() {
                                let _ = endpoint.SetMute(!muted.as_bool(), std::ptr::null());
                            }
                        }
                    }
                    last_vol_poll = Instant::now() - Duration::from_secs(1);
                }
            }

            // 1. Aggiorna livello volume master (~ogni 220ms o subito dopo comando)
            if last_vol_poll.elapsed() >= Duration::from_millis(220) {
                last_vol_poll = Instant::now();
                let next_payload = read_volume_payload();
                let mut guard = current_clone.lock().unwrap();
                if *guard != next_payload {
                    *guard = next_payload.clone();
                    let _ = app.emit("volume:update", &next_payload);
                }
            }

            // 2. Cattura spettro audio in tempo reale dal flusso in riproduzione
            if loopback.is_none() && last_reopen_attempt.elapsed() >= Duration::from_secs(3) {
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
                        // Dispositivo audio cambiato o disconnesso: ricrea al prossimo ciclo
                        loopback = None;
                        VolumeSpectrumPayload::default()
                    }
                }
            } else if let Ok(meter) = get_default_meter_info() {
                // Fallback tramite Peak Meter Windows se il loopback non è supportato dal driver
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
