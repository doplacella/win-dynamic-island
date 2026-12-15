use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use serde::Serialize;
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession,
    GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus,
};
use windows::Storage::Streams::DataReader;
use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MediaPayload {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub is_playing: bool,
    pub position_sec: u64,
    pub duration_sec: u64,
    pub thumbnail: Option<String>,
}

pub enum MediaCommand {
    TogglePlayPause,
    Next,
    Previous,
}

pub struct SmtcState {
    pub current: Arc<Mutex<Option<MediaPayload>>>,
    pub cmd_tx: Sender<MediaCommand>,
}

pub fn init_smtc(app: AppHandle) -> SmtcState {
    let current: Arc<Mutex<Option<MediaPayload>>> = Arc::new(Mutex::new(None));
    let current_clone = current.clone();
    let (cmd_tx, cmd_rx) = mpsc::channel::<MediaCommand>();

    std::thread::spawn(move || unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);

        let manager = match GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .and_then(|op| op.get())
        {
            Ok(m) => m,
            Err(e) => {
                eprintln!("[SMTC] Impossibile ottenere SessionManager: {e:?}");
                CoUninitialize();
                return;
            }
        };

        let mut cached_track_key = String::new();
        let mut cached_thumbnail: Option<String> = None;

        loop {
            if let Ok(cmd) = cmd_rx.recv_timeout(Duration::from_millis(450)) {
                if let Ok(session) = manager.GetCurrentSession() {
                    match cmd {
                        MediaCommand::TogglePlayPause => {
                            let _ = session.TryTogglePlayPauseAsync().and_then(|op| op.get());
                        }
                        MediaCommand::Next => {
                            let _ = session.TrySkipNextAsync().and_then(|op| op.get());
                        }
                        MediaCommand::Previous => {
                            let _ = session.TrySkipPreviousAsync().and_then(|op| op.get());
                        }
                    }
                }
            }

            let next_payload = read_current_session(
                &manager,
                &mut cached_track_key,
                &mut cached_thumbnail,
            );

            let mut guard = current_clone.lock().unwrap();
            if *guard != next_payload {
                *guard = next_payload.clone();
                let _ = app.emit("smtc:update", &next_payload);
            }
        }
    });

    SmtcState { current, cmd_tx }
}

fn read_current_session(
    manager: &GlobalSystemMediaTransportControlsSessionManager,
    cached_track_key: &mut String,
    cached_thumbnail: &mut Option<String>,
) -> Option<MediaPayload> {
    let session = manager.GetCurrentSession().ok()?;

    let playback_info = session.GetPlaybackInfo().ok()?;
    let status = playback_info.PlaybackStatus().ok()?;

    if status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Closed {
        return None;
    }

    let is_playing = status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing;

    let props = session
        .TryGetMediaPropertiesAsync()
        .ok()
        .and_then(|op| op.get().ok())?;

    let title = props.Title().map(|s| s.to_string()).unwrap_or_default();
    let artist = props.Artist().map(|s| s.to_string()).unwrap_or_default();
    let album = props.AlbumTitle().map(|s| s.to_string()).unwrap_or_default();

    if title.is_empty() && artist.is_empty() {
        return None;
    }

    let track_key = format!("{}::{}", title, artist);
    if *cached_track_key != track_key {
        *cached_track_key = track_key;
        *cached_thumbnail = extract_thumbnail_data_url(&session);
    }

    let (position_sec, duration_sec) = session
        .GetTimelineProperties()
        .ok()
        .map(|tl| {
            let pos = tl.Position().map(|t| (t.Duration / 10_000_000).max(0) as u64).unwrap_or(0);
            let end = tl.EndTime().map(|t| (t.Duration / 10_000_000).max(0) as u64).unwrap_or(0);
            (pos, end)
        })
        .unwrap_or((0, 0));

    Some(MediaPayload {
        title,
        artist,
        album,
        is_playing,
        position_sec,
        duration_sec,
        thumbnail: cached_thumbnail.clone(),
    })
}

fn extract_thumbnail_data_url(
    session: &GlobalSystemMediaTransportControlsSession,
) -> Option<String> {
    let props = session.TryGetMediaPropertiesAsync().ok()?.get().ok()?;
    let thumb_ref = props.Thumbnail().ok()?;
    let stream = thumb_ref.OpenReadAsync().ok()?.get().ok()?;

    let size = stream.Size().ok()? as u32;
    if size == 0 || size > 2 * 1024 * 1024 {
        return None;
    }

    let input_stream = stream.GetInputStreamAt(0).ok()?;
    let reader = DataReader::CreateDataReader(&input_stream).ok()?;
    reader.LoadAsync(size).ok()?.get().ok()?;

    let mut bytes = vec![0u8; size as usize];
    reader.ReadBytes(&mut bytes).ok()?;

    let mime = stream
        .ContentType()
        .map(|ct| ct.to_string())
        .unwrap_or_else(|_| "image/jpeg".to_string());

    let encoded = BASE64.encode(&bytes);
    Some(format!("data:{};base64,{}", mime, encoded))
}

#[tauri::command]
pub fn get_media_state(state: State<'_, SmtcState>) -> Option<MediaPayload> {
    state.current.lock().ok().and_then(|g| g.clone())
}

#[tauri::command]
pub fn media_toggle_play_pause(state: State<'_, SmtcState>) {
    let _ = state.cmd_tx.send(MediaCommand::TogglePlayPause);
}

#[tauri::command]
pub fn media_next_track(state: State<'_, SmtcState>) {
    let _ = state.cmd_tx.send(MediaCommand::Next);
}

#[tauri::command]
pub fn media_prev_track(state: State<'_, SmtcState>) {
    let _ = state.cmd_tx.send(MediaCommand::Previous);
}
