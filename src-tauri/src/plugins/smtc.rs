use super::lyrics::{LyricsCoordinator, LyricsPayload};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{ExtendedColorType, GenericImageView, ImageReader, Rgb, RgbImage};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::ffi::OsStr;
use std::fs;
use std::io::Cursor;
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};
use windows::core::PCWSTR;
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession, GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionMediaProperties,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus,
};

static SMTC_LIVE_IN_ULTRA: AtomicBool = AtomicBool::new(true);

pub fn set_smtc_live_in_ultra(enabled: bool) {
    SMTC_LIVE_IN_ULTRA.store(enabled, Ordering::SeqCst);
}

fn should_emit_media_update(
    prev: &Option<MediaPayload>,
    next: &Option<MediaPayload>,
    last_emit: Instant,
) -> bool {
    match (prev, next) {
        (None, None) => false,
        (Some(_), None) | (None, Some(_)) => true,
        (Some(a), Some(b)) => {
            if a.app_id != b.app_id
                || a.title != b.title
                || a.artist != b.artist
                || a.album != b.album
                || a.duration_ms != b.duration_ms
                || a.is_playing != b.is_playing
                || a.is_shuffle != b.is_shuffle
                || a.thumbnail != b.thumbnail
            {
                return true;
            }
            let elapsed_ms = last_emit.elapsed().as_millis() as u64;
            if b.is_playing {
                let expected_pos = a.position_ms.saturating_add(elapsed_ms);
                let drift = b.position_ms.abs_diff(expected_pos);
                drift > 2500 || elapsed_ms >= 10_000
            } else {
                b.position_ms.abs_diff(a.position_ms) > 1000
            }
        }
    }
}
use windows::Storage::Streams::DataReader;
use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};
use windows::Win32::System::Registry::{
    RegCloseKey, RegOpenKeyExW, HKEY, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ,
};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DetectedMediaApp {
    pub id: String,
    pub display_name: String,
    pub source_detail: String,
    pub enabled: bool,
    pub is_active_session: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MediaPayload {
    pub app_id: String,
    pub app_name: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub is_playing: bool,
    pub position_sec: u64,
    pub duration_sec: u64,
    pub position_ms: u64,
    pub duration_ms: u64,
    pub thumbnail: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub is_shuffle: Option<bool>,
}

pub enum MediaCommand {
    TogglePlayPause,
    Next,
    Previous,
    Stop,
    ToggleShuffle,
    SeekMs(u64),
    RescanApps,
}

pub struct SmtcState {
    pub current: Arc<Mutex<Option<MediaPayload>>>,
    pub detected_apps: Arc<Mutex<Vec<DetectedMediaApp>>>,
    pub allowed_map: Arc<Mutex<HashMap<String, bool>>>,
    pub lyrics: Arc<LyricsCoordinator>,
    pub config_path: PathBuf,
    pub cmd_tx: Sender<MediaCommand>,
}

fn to_wide_null(s: &str) -> Vec<u16> {
    OsStr::new(s)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect()
}

fn registry_app_path_exists(exe_name: &str) -> bool {
    let subkey_str = format!(r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\{exe_name}");
    let subkey = to_wide_null(&subkey_str);

    for root in [HKEY_LOCAL_MACHINE, HKEY_CURRENT_USER] {
        let mut hkey = HKEY::default();
        unsafe {
            if RegOpenKeyExW(root, PCWSTR(subkey.as_ptr()), 0, KEY_READ, &mut hkey).is_ok() {
                let _ = RegCloseKey(hkey);
                return true;
            }
        }
    }
    false
}

fn normalize_media_app(raw: &str) -> (String, String) {
    let lower = raw.trim().to_lowercase();
    if lower.contains("spotify") {
        ("spotify".to_string(), "Spotify".to_string())
    } else if lower.contains("vlc") {
        ("vlc".to_string(), "VLC Media Player".to_string())
    } else if lower.contains("chrome") {
        ("chrome".to_string(), "Google Chrome".to_string())
    } else if lower.contains("msedge") {
        ("msedge".to_string(), "Microsoft Edge".to_string())
    } else if lower.contains("firefox") {
        ("firefox".to_string(), "Mozilla Firefox".to_string())
    } else if lower.contains("brave") {
        ("brave".to_string(), "Brave Browser".to_string())
    } else if lower.contains("opera") {
        ("opera".to_string(), "Opera".to_string())
    } else if lower.contains("applemusic") || lower.contains("appleinc.applemusic") {
        ("applemusic".to_string(), "Apple Music".to_string())
    } else if lower.contains("itunes") {
        ("itunes".to_string(), "iTunes".to_string())
    } else if lower.contains("zunemusic") || lower.contains("wmplayer") {
        (
            "mediaplayer".to_string(),
            "Lettore multimediale Windows".to_string(),
        )
    } else if lower.contains("foobar2000") {
        ("foobar2000".to_string(), "foobar2000".to_string())
    } else if lower.contains("aimp") {
        ("aimp".to_string(), "AIMP".to_string())
    } else if lower.contains("tidal") {
        ("tidal".to_string(), "TIDAL".to_string())
    } else if lower.contains("deezer") {
        ("deezer".to_string(), "Deezer".to_string())
    } else if lower.contains("amazonmusic") {
        ("amazonmusic".to_string(), "Amazon Music".to_string())
    } else if lower.contains("potplayer") {
        ("potplayer".to_string(), "PotPlayer".to_string())
    } else if lower.contains("mpc-hc") || lower.contains("mpc-be") {
        ("mpc".to_string(), "Media Player Classic".to_string())
    } else {
        let base = raw
            .split('\\')
            .next_back()
            .unwrap_or(raw)
            .split('!')
            .next()
            .unwrap_or(raw)
            .trim_end_matches(".exe")
            .trim_end_matches(".EXE");
        let clean = if base.is_empty() {
            "Lettore multimediale".to_string()
        } else {
            base.to_string()
        };
        (lower, clean)
    }
}

fn current_exe_stem() -> &'static str {
    static STEM: OnceLock<String> = OnceLock::new();
    STEM.get_or_init(|| {
        std::env::current_exe()
            .ok()
            .and_then(|p| p.file_stem().map(|s| s.to_string_lossy().to_lowercase()))
            .unwrap_or_default()
    })
    .as_str()
}

/// Esclude la sessione SMTC generata da WebView2 della nostra stessa app (es. Web Radio)
fn is_self_aumid(raw_aumid: &str) -> bool {
    let lower = raw_aumid.trim().to_lowercase();
    if lower.contains("lembo")
        || lower.contains("dynamicisland")
        || lower.contains("win-dynamic-island")
        || lower.contains("win_dynamic_island")
        || lower.contains("com.architect.dynamicisland")
        || lower.contains("webview2")
    {
        return true;
    }
    let exe_stem = current_exe_stem();
    exe_stem.len() >= 5 && lower.contains(exe_stem)
}

fn is_self_media_props(app_id: &str, title: &str, artist: &str, album: &str) -> bool {
    let is_dedicated_player = matches!(
        app_id,
        "spotify"
            | "vlc"
            | "applemusic"
            | "itunes"
            | "mediaplayer"
            | "foobar2000"
            | "aimp"
            | "tidal"
            | "deezer"
            | "amazonmusic"
            | "potplayer"
            | "mpc"
    );
    if is_dedicated_player {
        return false;
    }

    let t = title.trim();
    let a = artist.trim();
    let alb = album.trim();

    if alb.eq_ignore_ascii_case("Lembo") || alb.eq_ignore_ascii_case("Win Dynamic Island") {
        return true;
    }

    if (t.eq_ignore_ascii_case("Lembo") || t.eq_ignore_ascii_case("Dynamic Island"))
        && (a.is_empty()
            || a.eq_ignore_ascii_case("Lembo")
            || a.to_lowercase().contains("win dynamic island")
            || a.eq_ignore_ascii_case("Web Radio"))
    {
        return true;
    }

    t.eq_ignore_ascii_case("Impostazioni · Lembo")
        || t.eq_ignore_ascii_case("Impostazioni · Dynamic Island")
}

fn detect_installed_players() -> Vec<(String, String, String)> {
    let mut found: Vec<(String, String, String)> = Vec::new();
    let mut seen_ids: HashSet<String> = HashSet::new();

    let local_app_data = std::env::var("LOCALAPPDATA").unwrap_or_default();
    let app_data = std::env::var("APPDATA").unwrap_or_default();
    let prog_files = std::env::var("ProgramFiles").unwrap_or_else(|_| r"C:\Program Files".into());
    let prog_files_x86 =
        std::env::var("ProgramFiles(x86)").unwrap_or_else(|_| r"C:\Program Files (x86)".into());

    let candidates: Vec<(&str, &str, &str, Vec<String>)> = vec![
        (
            "spotify",
            "Spotify",
            "spotify.exe",
            vec![
                format!(r"{app_data}\Spotify\Spotify.exe"),
                format!(r"{local_app_data}\Microsoft\WindowsApps\Spotify.exe"),
            ],
        ),
        (
            "vlc",
            "VLC Media Player",
            "vlc.exe",
            vec![
                format!(r"{prog_files}\VideoLAN\VLC\vlc.exe"),
                format!(r"{prog_files_x86}\VideoLAN\VLC\vlc.exe"),
            ],
        ),
        (
            "chrome",
            "Google Chrome",
            "chrome.exe",
            vec![
                format!(r"{prog_files}\Google\Chrome\Application\chrome.exe"),
                format!(r"{prog_files_x86}\Google\Chrome\Application\chrome.exe"),
                format!(r"{local_app_data}\Google\Chrome\Application\chrome.exe"),
            ],
        ),
        (
            "msedge",
            "Microsoft Edge",
            "msedge.exe",
            vec![
                format!(r"{prog_files_x86}\Microsoft\Edge\Application\msedge.exe"),
                format!(r"{prog_files}\Microsoft\Edge\Application\msedge.exe"),
            ],
        ),
        (
            "firefox",
            "Mozilla Firefox",
            "firefox.exe",
            vec![
                format!(r"{prog_files}\Mozilla Firefox\firefox.exe"),
                format!(r"{prog_files_x86}\Mozilla Firefox\firefox.exe"),
            ],
        ),
        (
            "brave",
            "Brave Browser",
            "brave.exe",
            vec![
                format!(r"{prog_files}\BraveSoftware\Brave-Browser\Application\brave.exe"),
                format!(r"{local_app_data}\BraveSoftware\Brave-Browser\Application\brave.exe"),
            ],
        ),
        (
            "opera",
            "Opera",
            "opera.exe",
            vec![
                format!(r"{local_app_data}\Programs\Opera\opera.exe"),
                format!(r"{local_app_data}\Programs\Opera GX\opera.exe"),
            ],
        ),
        (
            "itunes",
            "iTunes",
            "iTunes.exe",
            vec![
                format!(r"{prog_files}\iTunes\iTunes.exe"),
                format!(r"{prog_files_x86}\iTunes\iTunes.exe"),
            ],
        ),
        (
            "foobar2000",
            "foobar2000",
            "foobar2000.exe",
            vec![
                format!(r"{prog_files}\foobar2000\foobar2000.exe"),
                format!(r"{prog_files_x86}\foobar2000\foobar2000.exe"),
            ],
        ),
        (
            "aimp",
            "AIMP",
            "AIMP.exe",
            vec![
                format!(r"{prog_files}\AIMP\AIMP.exe"),
                format!(r"{prog_files_x86}\AIMP\AIMP.exe"),
            ],
        ),
        (
            "tidal",
            "TIDAL",
            "TIDAL.exe",
            vec![format!(r"{local_app_data}\TIDAL\TIDAL.exe")],
        ),
        (
            "deezer",
            "Deezer",
            "Deezer.exe",
            vec![format!(
                r"{local_app_data}\Programs\deezer-desktop\Deezer.exe"
            )],
        ),
        (
            "potplayer",
            "PotPlayer",
            "PotPlayerMini64.exe",
            vec![format!(r"{prog_files}\DAUM\PotPlayer\PotPlayerMini64.exe")],
        ),
        (
            "mpc",
            "Media Player Classic",
            "mpc-hc64.exe",
            vec![
                format!(r"{prog_files}\MPC-HC\mpc-hc64.exe"),
                format!(r"{prog_files}\K-Lite Codec Pack\MPC-HC64\mpc-hc64.exe"),
            ],
        ),
    ];

    for (id, name, reg_exe, paths) in candidates {
        let exists =
            paths.iter().any(|p| Path::new(p).exists()) || registry_app_path_exists(reg_exe);
        if exists && seen_ids.insert(id.to_string()) {
            found.push((
                id.to_string(),
                name.to_string(),
                "Installato sul PC".to_string(),
            ));
        }
    }

    if !local_app_data.is_empty() {
        let packages_dir = Path::new(&local_app_data).join("Packages");
        if let Ok(entries) = fs::read_dir(packages_dir) {
            for entry in entries.flatten() {
                let folder_name = entry.file_name().to_string_lossy().to_lowercase();
                let store_match = if folder_name.starts_with("microsoft.zunemusic") {
                    Some(("mediaplayer", "Lettore multimediale Windows"))
                } else if folder_name.starts_with("appleinc.applemusicwin") {
                    Some(("applemusic", "Apple Music"))
                } else if folder_name.starts_with("spotifyab.spotifymusic") {
                    Some(("spotify", "Spotify"))
                } else if folder_name.starts_with("amazonmobilellc.amazonmusic") {
                    Some(("amazonmusic", "Amazon Music"))
                } else {
                    None
                };

                if let Some((id, name)) = store_match {
                    if seen_ids.insert(id.to_string()) {
                        found.push((
                            id.to_string(),
                            name.to_string(),
                            "App Windows installata".to_string(),
                        ));
                    }
                }
            }
        }
    }

    found
}

fn rebuild_detected_apps(
    manager: Option<&GlobalSystemMediaTransportControlsSessionManager>,
    allowed_map: &mut HashMap<String, bool>,
) -> Vec<DetectedMediaApp> {
    let mut apps_by_id: HashMap<String, DetectedMediaApp> = HashMap::new();

    for (id, display_name, source_detail) in detect_installed_players() {
        let enabled = *allowed_map.entry(id.clone()).or_insert(true);
        apps_by_id.insert(
            id.clone(),
            DetectedMediaApp {
                id,
                display_name,
                source_detail,
                enabled,
                is_active_session: false,
            },
        );
    }

    if let Some(mgr) = manager {
        if let Ok(sessions) = mgr.GetSessions() {
            let count = sessions.Size().unwrap_or(0);
            for i in 0..count {
                if let Ok(sess) = sessions.GetAt(i) {
                    if let Ok(raw_aumid) = sess.SourceAppUserModelId() {
                        let raw_str = raw_aumid.to_string();
                        if is_self_aumid(&raw_str) {
                            continue;
                        }
                        let (id, display_name) = normalize_media_app(&raw_str);
                        let enabled = *allowed_map.entry(id.clone()).or_insert(true);
                        apps_by_id
                            .entry(id.clone())
                            .and_modify(|existing| {
                                existing.is_active_session = true;
                                existing.source_detail = "In esecuzione (SMTC)".to_string();
                            })
                            .or_insert(DetectedMediaApp {
                                id,
                                display_name,
                                source_detail: "In esecuzione (SMTC)".to_string(),
                                enabled,
                                is_active_session: true,
                            });
                    }
                }
            }
        }
    }

    let mut list: Vec<DetectedMediaApp> = apps_by_id.into_values().collect();
    list.sort_by(|a, b| {
        b.is_active_session.cmp(&a.is_active_session).then_with(|| {
            a.display_name
                .to_lowercase()
                .cmp(&b.display_name.to_lowercase())
        })
    });
    list
}

fn pick_allowed_session(
    manager: &GlobalSystemMediaTransportControlsSessionManager,
    allowed_map: &HashMap<String, bool>,
) -> Option<(
    GlobalSystemMediaTransportControlsSession,
    String,
    String,
    Option<GlobalSystemMediaTransportControlsSessionMediaProperties>,
)> {
    let sessions = manager.GetSessions().ok()?;
    let count = sessions.Size().ok()?;
    if count == 0 {
        return None;
    }

    let mut fallback: Option<(
        GlobalSystemMediaTransportControlsSession,
        String,
        String,
        Option<GlobalSystemMediaTransportControlsSessionMediaProperties>,
    )> = None;

    for i in 0..count {
        let Ok(sess) = sessions.GetAt(i) else {
            continue;
        };
        let raw_aumid = sess
            .SourceAppUserModelId()
            .map(|s| s.to_string())
            .unwrap_or_default();
        if is_self_aumid(&raw_aumid) {
            continue;
        }
        let (app_id, app_name) = normalize_media_app(&raw_aumid);

        let is_allowed = allowed_map.get(&app_id).copied().unwrap_or(true);
        if !is_allowed {
            continue;
        }

        let Ok(info) = sess.GetPlaybackInfo() else {
            continue;
        };
        let Ok(status) = info.PlaybackStatus() else {
            continue;
        };
        if status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Closed {
            continue;
        }

        // Per browser o AUMID generici controlla i metadati per escludere WebView2 della nostra app
        let maybe_props = if matches!(
            app_id.as_str(),
            "spotify"
                | "vlc"
                | "applemusic"
                | "itunes"
                | "mediaplayer"
                | "foobar2000"
                | "aimp"
                | "tidal"
                | "deezer"
                | "amazonmusic"
                | "potplayer"
                | "mpc"
        ) {
            None
        } else {
            let p = sess
                .TryGetMediaPropertiesAsync()
                .ok()
                .and_then(|op| op.get().ok());
            if let Some(ref mp) = p {
                let title = mp.Title().map(|s| s.to_string()).unwrap_or_default();
                let artist = mp.Artist().map(|s| s.to_string()).unwrap_or_default();
                let album = mp.AlbumTitle().map(|s| s.to_string()).unwrap_or_default();
                if is_self_media_props(&app_id, &title, &artist, &album) {
                    continue;
                }
            }
            p
        };

        if status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing {
            return Some((sess, app_id, app_name, maybe_props));
        }

        if fallback.is_none() {
            fallback = Some((sess, app_id, app_name, maybe_props));
        }
    }

    fallback
}

pub fn init_smtc(app: &AppHandle) -> SmtcState {
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&data_dir);
    let config_path = data_dir.join("smtc_apps.json");

    let initial_allowed: HashMap<String, bool> = fs::read_to_string(&config_path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();

    let allowed_map = Arc::new(Mutex::new(initial_allowed));
    let initial_detected = {
        let mut map_guard = allowed_map.lock().unwrap();
        rebuild_detected_apps(None, &mut map_guard)
    };

    let current: Arc<Mutex<Option<MediaPayload>>> = Arc::new(Mutex::new(None));
    let detected_apps: Arc<Mutex<Vec<DetectedMediaApp>>> = Arc::new(Mutex::new(initial_detected));
    let lyrics = LyricsCoordinator::new(app.clone());

    let app_handle = app.clone();
    let current_clone = current.clone();
    let detected_clone = detected_apps.clone();
    let allowed_clone = allowed_map.clone();
    let lyrics_clone = lyrics.clone();
    let config_path_clone = config_path.clone();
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

        {
            let mut map_guard = allowed_clone.lock().unwrap();
            let list = rebuild_detected_apps(Some(&manager), &mut map_guard);
            if let Ok(json) = serde_json::to_string_pretty(&*map_guard) {
                let _ = fs::write(&config_path_clone, json);
            }
            *detected_clone.lock().unwrap() = list.clone();
            let _ = app_handle.emit("smtc:apps", &list);
        }

        let mut cached_track_key = String::new();
        let mut cached_thumbnail: Option<String> = None;
        let mut tick_counter: u32 = 0;
        let mut last_emit = Instant::now() - Duration::from_secs(30);
        let mut force_emit = false;
        let mut shuffle_fallback_by_app: HashMap<String, bool> = HashMap::new();

        loop {
            let paused = crate::is_widgets_paused();
            if paused && !SMTC_LIVE_IN_ULTRA.load(Ordering::SeqCst) {
                cached_track_key.clear();
                cached_thumbnail = None;
                let mut did_clear = false;
                {
                    let mut guard = current_clone.lock().unwrap();
                    if guard.is_some() {
                        *guard = None;
                        did_clear = true;
                    }
                }
                if did_clear {
                    let _ = app_handle.emit("smtc:update", &None::<MediaPayload>);
                    last_emit = Instant::now();
                }
                lyrics_clone.request_track("", "", "", "", 0, &app_handle);
                std::thread::sleep(Duration::from_millis(600));
                continue;
            }

            let wait_ms = if paused { 1500 } else { 1000 };
            if let Ok(cmd) = cmd_rx.recv_timeout(Duration::from_millis(wait_ms)) {
                match cmd {
                    MediaCommand::RescanApps => {
                        let mut map_guard = allowed_clone.lock().unwrap();
                        let list = rebuild_detected_apps(Some(&manager), &mut map_guard);
                        if let Ok(json) = serde_json::to_string_pretty(&*map_guard) {
                            let _ = fs::write(&config_path_clone, json);
                        }
                        *detected_clone.lock().unwrap() = list.clone();
                        let _ = app_handle.emit("smtc:apps", &list);
                    }
                    other => {
                        let allowed_snapshot = allowed_clone.lock().unwrap().clone();
                        if let Some((session, sess_app_id, _, _)) =
                            pick_allowed_session(&manager, &allowed_snapshot)
                        {
                            match other {
                                MediaCommand::TogglePlayPause => {
                                    let _ =
                                        session.TryTogglePlayPauseAsync().and_then(|op| op.get());
                                }
                                MediaCommand::Next => {
                                    let _ = session.TrySkipNextAsync().and_then(|op| op.get());
                                }
                                MediaCommand::Previous => {
                                    let _ = session.TrySkipPreviousAsync().and_then(|op| op.get());
                                }
                                MediaCommand::Stop => {
                                    let _ = session.TryStopAsync().and_then(|op| op.get());
                                }
                                MediaCommand::ToggleShuffle => {
                                    let current_shuffle = session
                                        .GetPlaybackInfo()
                                        .ok()
                                        .and_then(|info| info.IsShuffleActive().ok())
                                        .and_then(|r| r.Value().ok());
                                    let target_shuffle = match current_shuffle {
                                        Some(cur) => !cur,
                                        None => {
                                            let prev = shuffle_fallback_by_app
                                                .get(&sess_app_id)
                                                .copied()
                                                .unwrap_or(false);
                                            !prev
                                        }
                                    };
                                    if matches!(
                                        session
                                            .TryChangeShuffleActiveAsync(target_shuffle)
                                            .and_then(|op| op.get()),
                                        Ok(true)
                                    ) {
                                        shuffle_fallback_by_app.insert(sess_app_id, target_shuffle);
                                    }
                                }
                                MediaCommand::SeekMs(pos_ms) => {
                                    let ticks = (pos_ms as i64).saturating_mul(10_000);
                                    let _ = session
                                        .TryChangePlaybackPositionAsync(ticks)
                                        .and_then(|op| op.get());
                                }
                                MediaCommand::RescanApps => {}
                            }
                            force_emit = true;
                        }
                    }
                }
            }

            if !paused {
                tick_counter = tick_counter.wrapping_add(1);
                if tick_counter.is_multiple_of(45) {
                    let mut map_guard = allowed_clone.lock().unwrap();
                    let list = rebuild_detected_apps(Some(&manager), &mut map_guard);
                    let mut det_guard = detected_clone.lock().unwrap();
                    if *det_guard != list {
                        *det_guard = list.clone();
                        let _ = app_handle.emit("smtc:apps", &list);
                    }
                }
            }

            let allowed_snapshot = allowed_clone.lock().unwrap().clone();
            let next_payload = read_filtered_session(
                &manager,
                &allowed_snapshot,
                &mut cached_track_key,
                &mut cached_thumbnail,
            );

            let want_lyrics = !paused;
            if want_lyrics {
                match &next_payload {
                    Some(p) => {
                        let key = format!("{}::{}::{}", p.app_id, p.title, p.artist);
                        lyrics_clone.request_track(
                            &key,
                            &p.title,
                            &p.artist,
                            &p.album,
                            p.duration_sec,
                            &app_handle,
                        );
                    }
                    None => {
                        lyrics_clone.request_track("", "", "", "", 0, &app_handle);
                    }
                }
            } else {
                lyrics_clone.request_track("", "", "", "", 0, &app_handle);
            }

            let mut guard = current_clone.lock().unwrap();
            if force_emit || should_emit_media_update(&guard, &next_payload, last_emit) {
                force_emit = false;
                last_emit = Instant::now();
                *guard = next_payload.clone();
                let _ = app_handle.emit("smtc:update", &next_payload);
            }
        }
    });

    SmtcState {
        current,
        detected_apps,
        allowed_map,
        lyrics,
        config_path,
        cmd_tx,
    }
}

fn read_filtered_session(
    manager: &GlobalSystemMediaTransportControlsSessionManager,
    allowed_map: &HashMap<String, bool>,
    cached_track_key: &mut String,
    cached_thumbnail: &mut Option<String>,
) -> Option<MediaPayload> {
    let (session, app_id, app_name, preloaded_props) = pick_allowed_session(manager, allowed_map)?;

    let playback_info = session.GetPlaybackInfo().ok()?;
    let status = playback_info.PlaybackStatus().ok()?;
    let is_playing = status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing;
    let is_shuffle = playback_info
        .IsShuffleActive()
        .ok()
        .and_then(|r| r.Value().ok());

    let props = match preloaded_props {
        Some(p) => p,
        None => session
            .TryGetMediaPropertiesAsync()
            .ok()
            .and_then(|op| op.get().ok())?,
    };

    let title = props.Title().map(|s| s.to_string()).unwrap_or_default();
    let artist = props.Artist().map(|s| s.to_string()).unwrap_or_default();
    let album = props
        .AlbumTitle()
        .map(|s| s.to_string())
        .unwrap_or_default();

    if title.is_empty() && artist.is_empty() {
        return None;
    }
    if is_self_media_props(&app_id, &title, &artist, &album) {
        return None;
    }

    let track_key = format!("{}::{}::{}", app_id, title, artist);
    if *cached_track_key != track_key {
        *cached_track_key = track_key;
        *cached_thumbnail = extract_thumbnail_data_url(&props);
    }

    let (position_sec, duration_sec, position_ms, duration_ms) = session
        .GetTimelineProperties()
        .ok()
        .map(|tl| {
            let pos_ms = tl
                .Position()
                .map(|t| (t.Duration / 10_000).max(0) as u64)
                .unwrap_or(0);
            let end_ms = tl
                .EndTime()
                .map(|t| (t.Duration / 10_000).max(0) as u64)
                .unwrap_or(0);
            (pos_ms / 1000, end_ms / 1000, pos_ms, end_ms)
        })
        .unwrap_or((0, 0, 0, 0));

    Some(MediaPayload {
        app_id,
        app_name,
        title,
        artist,
        album,
        is_playing,
        position_sec,
        duration_sec,
        position_ms,
        duration_ms,
        thumbnail: cached_thumbnail.clone(),
        is_shuffle,
    })
}

fn compress_thumbnail_to_jpeg(bytes: &[u8]) -> Option<String> {
    let img = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .ok()?
        .decode()
        .ok()?;
    let (w, h) = img.dimensions();
    let resized = if w > 160 || h > 160 {
        img.resize(160, 160, FilterType::Triangle)
    } else {
        img
    };

    let rgb: RgbImage = if resized.color().has_alpha() {
        let rgba = resized.to_rgba8();
        let mut out = RgbImage::new(rgba.width(), rgba.height());
        for (x, y, px) in rgba.enumerate_pixels() {
            let a = (px[3] as f32) / 255.0;
            let inv = 1.0 - a;
            let r = (px[0] as f32 * a + 24.0 * inv).round().clamp(0.0, 255.0) as u8;
            let g = (px[1] as f32 * a + 24.0 * inv).round().clamp(0.0, 255.0) as u8;
            let b = (px[2] as f32 * a + 27.0 * inv).round().clamp(0.0, 255.0) as u8;
            out.put_pixel(x, y, Rgb([r, g, b]));
        }
        out
    } else {
        resized.to_rgb8()
    };

    let mut jpeg_buf: Vec<u8> = Vec::new();
    let mut encoder = JpegEncoder::new_with_quality(&mut jpeg_buf, 78);
    encoder
        .encode(
            rgb.as_raw(),
            rgb.width(),
            rgb.height(),
            ExtendedColorType::Rgb8,
        )
        .ok()?;

    let encoded = BASE64.encode(&jpeg_buf);
    Some(format!("data:image/jpeg;base64,{encoded}"))
}

fn extract_thumbnail_data_url(
    props: &GlobalSystemMediaTransportControlsSessionMediaProperties,
) -> Option<String> {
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

    if let Some(compressed) = compress_thumbnail_to_jpeg(&bytes) {
        return Some(compressed);
    }

    // Fallback solo se l'immagine originale è già molto leggera (<= 64 KB)
    if bytes.len() <= 64 * 1024 {
        let mime = stream
            .ContentType()
            .map(|ct| ct.to_string())
            .unwrap_or_else(|_| "image/jpeg".to_string());
        let encoded = BASE64.encode(&bytes);
        return Some(format!("data:{};base64,{}", mime, encoded));
    }

    None
}

#[tauri::command]
pub fn get_media_state(state: State<'_, SmtcState>) -> Option<MediaPayload> {
    state.current.lock().ok().and_then(|g| g.clone())
}

#[tauri::command]
pub fn get_media_lyrics(state: State<'_, SmtcState>) -> LyricsPayload {
    state.lyrics.current.lock().unwrap().clone()
}

#[tauri::command]
pub fn retry_media_lyrics(
    custom_title: Option<String>,
    custom_artist: Option<String>,
    state: State<'_, SmtcState>,
) {
    let snapshot = state.current.lock().ok().and_then(|g| g.clone());
    if let Some(p) = snapshot {
        let track_key = format!("{}::{}::{}", p.app_id, p.title, p.artist);
        let title_q = custom_title
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(&p.title);
        let artist_q = custom_artist
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(&p.artist);

        state
            .lyrics
            .retry_track(&track_key, title_q, artist_q, &p.album, p.duration_sec);
    }
}

#[tauri::command]
pub fn get_detected_media_apps(state: State<'_, SmtcState>) -> Vec<DetectedMediaApp> {
    state.detected_apps.lock().unwrap().clone()
}

#[tauri::command]
pub fn scan_media_apps(state: State<'_, SmtcState>) -> Vec<DetectedMediaApp> {
    let _ = state.cmd_tx.send(MediaCommand::RescanApps);
    state.detected_apps.lock().unwrap().clone()
}

#[tauri::command]
pub fn set_media_app_enabled(
    app_id: String,
    enabled: bool,
    app: AppHandle,
    state: State<'_, SmtcState>,
) -> Vec<DetectedMediaApp> {
    {
        let mut map_guard = state.allowed_map.lock().unwrap();
        map_guard.insert(app_id.clone(), enabled);
        if let Ok(json) = serde_json::to_string_pretty(&*map_guard) {
            let _ = fs::write(&state.config_path, json);
        }
    }

    let updated = {
        let mut det_guard = state.detected_apps.lock().unwrap();
        for item in det_guard.iter_mut() {
            if item.id == app_id {
                item.enabled = enabled;
            }
        }
        det_guard.clone()
    };

    let _ = app.emit("smtc:apps", &updated);
    updated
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

#[tauri::command]
pub fn media_stop(state: State<'_, SmtcState>) {
    let _ = state.cmd_tx.send(MediaCommand::Stop);
}

#[tauri::command]
pub fn media_toggle_shuffle(state: State<'_, SmtcState>) {
    let _ = state.cmd_tx.send(MediaCommand::ToggleShuffle);
}

#[tauri::command]
pub fn media_seek_ms(position_ms: u64, state: State<'_, SmtcState>) {
    let _ = state.cmd_tx.send(MediaCommand::SeekMs(position_ms));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_media(title: &str, is_playing: bool, position_ms: u64) -> MediaPayload {
        MediaPayload {
            app_id: "spotify".to_string(),
            app_name: "Spotify".to_string(),
            title: title.to_string(),
            artist: "Artista".to_string(),
            album: "Album".to_string(),
            is_playing,
            position_sec: position_ms / 1000,
            duration_sec: 180,
            position_ms,
            duration_ms: 180_000,
            thumbnail: None,
            is_shuffle: None,
        }
    }

    #[test]
    fn normalizes_known_and_custom_media_app_ids() {
        assert_eq!(
            normalize_media_app("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify"),
            ("spotify".to_string(), "Spotify".to_string())
        );
        assert_eq!(
            normalize_media_app("vlc.exe"),
            ("vlc".to_string(), "VLC Media Player".to_string())
        );
        assert_eq!(
            normalize_media_app("MSEdge"),
            ("msedge".to_string(), "Microsoft Edge".to_string())
        );
        assert_eq!(
            normalize_media_app("AppleInc.AppleMusicWin"),
            ("applemusic".to_string(), "Apple Music".to_string())
        );
        assert_eq!(
            normalize_media_app(r"C:\Tools\CustomPlayer.exe"),
            (
                r"c:\tools\customplayer.exe".to_string(),
                "CustomPlayer".to_string()
            )
        );
        assert_eq!(
            normalize_media_app(""),
            (String::new(), "Lettore multimediale".to_string())
        );
    }

    #[test]
    fn identifies_self_aumid_and_self_media_props_accurately() {
        assert!(is_self_aumid("com.architect.dynamicisland"));
        assert!(is_self_aumid("Lembo.exe"));
        assert!(is_self_aumid("Microsoft.Edge.WebView2"));
        assert!(!is_self_aumid(
            "SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify"
        ));

        assert!(!is_self_media_props(
            "spotify",
            "Dynamic Island",
            "Win Dynamic Island",
            "Win Dynamic Island"
        ));
        assert!(is_self_media_props(
            "chrome",
            "Dynamic Island",
            "Web Radio",
            ""
        ));
        assert!(is_self_media_props(
            "msedge",
            "Traccia",
            "Artista",
            "Win Dynamic Island"
        ));
        assert!(is_self_media_props("chrome", "Traccia", "Artista", "Lembo"));
        assert!(is_self_media_props("chrome", "Lembo", "Web Radio", ""));
        assert!(is_self_media_props(
            "chrome",
            "Impostazioni · Lembo",
            "",
            ""
        ));
        assert!(is_self_media_props(
            "chrome",
            "Impostazioni · Dynamic Island",
            "",
            ""
        ));
        assert!(!is_self_media_props(
            "chrome",
            "Tutorial Rust",
            "Canale",
            "Corso"
        ));
    }

    #[test]
    fn emits_media_update_on_metadata_and_playback_changes() {
        let now = Instant::now();
        assert!(!should_emit_media_update(&None, &None, now));
        let track = sample_media("Brano A", true, 10_000);
        assert!(should_emit_media_update(&None, &Some(track.clone()), now));
        assert!(should_emit_media_update(&Some(track.clone()), &None, now));
        assert!(should_emit_media_update(
            &Some(track.clone()),
            &Some(sample_media("Brano B", true, 10_000)),
            now
        ));
        assert!(should_emit_media_update(
            &Some(track),
            &Some(sample_media("Brano A", false, 10_000)),
            now
        ));
    }

    #[test]
    fn throttles_minor_position_drift_while_emitting_large_seeks() {
        let now = Instant::now();
        let paused = sample_media("Brano A", false, 10_000);
        assert!(!should_emit_media_update(
            &Some(paused.clone()),
            &Some(sample_media("Brano A", false, 10_500)),
            now
        ));
        assert!(should_emit_media_update(
            &Some(paused),
            &Some(sample_media("Brano A", false, 12_000)),
            now
        ));

        let playing = sample_media("Brano A", true, 10_000);
        assert!(!should_emit_media_update(
            &Some(playing.clone()),
            &Some(sample_media("Brano A", true, 10_500)),
            now
        ));
        assert!(should_emit_media_update(
            &Some(playing),
            &Some(sample_media("Brano A", true, 15_000)),
            now
        ));
    }
}
