use serde::Serialize;
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
};

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VolumePayload {
    pub volume_percent: u32,
    pub is_muted: bool,
}

pub enum VolumeCommand {
    SetLevel(u32),
    ToggleMute,
}

pub struct VolumeState {
    pub current: Arc<Mutex<Option<VolumePayload>>>,
    pub cmd_tx: Sender<VolumeCommand>,
}

unsafe fn get_default_endpoint_volume() -> windows::core::Result<IAudioEndpointVolume> {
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

pub fn init_volume(app: AppHandle) -> VolumeState {
    let current: Arc<Mutex<Option<VolumePayload>>> = Arc::new(Mutex::new(None));
    let current_clone = current.clone();
    let (cmd_tx, cmd_rx) = mpsc::channel::<VolumeCommand>();

    std::thread::spawn(move || unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);

        loop {
            if let Ok(cmd) = cmd_rx.recv_timeout(Duration::from_millis(250)) {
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
                }
            }

            let next_payload = read_volume_payload();
            let mut guard = current_clone.lock().unwrap();
            if *guard != next_payload {
                *guard = next_payload.clone();
                let _ = app.emit("volume:update", &next_payload);
            }
        }

        #[allow(unreachable_code)]
        CoUninitialize();
    });

    VolumeState { current, cmd_tx }
}

#[tauri::command]
pub fn get_volume_state(state: State<'_, VolumeState>) -> Option<VolumePayload> {
    state.current.lock().ok().and_then(|g| g.clone())
}

#[tauri::command]
pub fn set_volume_level(percent: u32, state: State<'_, VolumeState>) {
    let _ = state.cmd_tx.send(VolumeCommand::SetLevel(percent));
}

#[tauri::command]
pub fn toggle_volume_mute(state: State<'_, VolumeState>) {
    let _ = state.cmd_tx.send(VolumeCommand::ToggleMute);
}
