mod auth;
mod calendar;
mod contacts;
mod drive;
mod gmail;
mod models;

pub use models::{
    CalendarEventItem, CreateCalendarEventInput, GoogleContactsPayload, GoogleWorkspacePayload,
    UpdateCalendarEventInput,
};

use auth::{
    apply_creds_info_to_payload, build_credentials_info, check_token_matches_credentials,
    clear_session_files_and_state, ensure_valid_token, extract_project_number_from_client_id,
    fetch_google_userinfo, resolve_oauth_credentials, save_userinfo_to_tokens,
    token_grants_contacts_scope, token_grants_drive_scope, token_grants_gmail_scope,
    token_grants_shared_drives_scope,
};
use calendar::fetch_calendar_events;
use chrono::Utc;
use contacts::{fetch_google_contacts, set_contacts_error_state};
use drive::fetch_drive_files;
use gmail::fetch_gmail_unread_count;
use models::{
    CalendarFetchResult, ContactsFetchError, ContactsSyncOutcome, DriveFetchOutcome,
    GmailFetchError, GoogleContactItem, GooglePathsRef, GoogleUserProfile, StoredCalendarFilter,
    StoredDriveFilter, StoredTokens,
};
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::Notify;
use windows::core::{w, HSTRING};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

static GOOGLE_MAIL_LIVE_IN_ULTRA: AtomicBool = AtomicBool::new(false);
static GOOGLE_CAL_LIVE_IN_ULTRA: AtomicBool = AtomicBool::new(false);
static DRIVE_FORCE_REFRESH: AtomicBool = AtomicBool::new(false);

pub(super) fn request_drive_force_refresh() {
    DRIVE_FORCE_REFRESH.store(true, Ordering::SeqCst);
}

pub fn set_google_live_in_ultra(mail: bool, calendar: bool) {
    GOOGLE_MAIL_LIVE_IN_ULTRA.store(mail, Ordering::SeqCst);
    GOOGLE_CAL_LIVE_IN_ULTRA.store(calendar, Ordering::SeqCst);
}

pub struct GoogleState {
    pub payload: Arc<Mutex<GoogleWorkspacePayload>>,
    pub contacts: Arc<Mutex<GoogleContactsPayload>>,
    tokens: Arc<Mutex<Option<StoredTokens>>>,
    drive_filter: Arc<Mutex<StoredDriveFilter>>,
    calendar_filter: Arc<Mutex<StoredCalendarFilter>>,
    filter_path: PathBuf,
    calendar_filter_path: PathBuf,
    token_path: PathBuf,
    creds_path: PathBuf,
    contacts_path: PathBuf,
    contacts_dirty: Arc<AtomicBool>,
    refresh_notify: Arc<Notify>,
}

fn read_tokens_snapshot(tokens: &Arc<Mutex<Option<StoredTokens>>>) -> Option<StoredTokens> {
    tokens.lock().unwrap().clone()
}

fn read_drive_filter_snapshot(drive_filter: &Arc<Mutex<StoredDriveFilter>>) -> StoredDriveFilter {
    drive_filter.lock().unwrap().clone()
}

fn read_calendar_filter_snapshot(
    cal_filter: &Arc<Mutex<StoredCalendarFilter>>,
) -> StoredCalendarFilter {
    cal_filter.lock().unwrap().clone()
}

fn apply_workspace_update(
    payload: &Arc<Mutex<GoogleWorkspacePayload>>,
    profile: GoogleUserProfile,
    token_project_number: Option<String>,
    events_res: Option<CalendarFetchResult>,
    files_res: Option<DriveFetchOutcome>,
    gmail_res: Option<Result<u32, GmailFetchError>>,
    has_gmail_scope: bool,
) -> Option<GoogleWorkspacePayload> {
    let mut guard = payload.lock().unwrap();
    let prev_snapshot = guard.clone();
    guard.authenticated = true;
    guard.email = profile.email;
    guard.picture_url = profile.picture_url;
    guard.display_name = profile.display_name;
    if token_project_number.is_some() {
        guard.token_project_number = token_project_number;
    }

    if let Some(res) = events_res {
        match res {
            Ok((ev, cals, has_list_access)) => {
                guard.events = ev;
                guard.calendars = cals;
                guard.has_calendar_list_access = has_list_access;
                guard.last_error = None;
            }
            Err(e) => {
                guard.last_error = Some(e);
            }
        }
    }

    if let Some(outcome) = files_res {
        if outcome.shared_drives_ok {
            guard.shared_drives_count = outcome.shared_drives.len();
            guard.shared_drives = outcome.shared_drives;
        }
        guard.shared_drives_error = outcome.shared_drives_error;
        if outcome.files_ok {
            guard.recent_files = outcome.files;
        }
        guard.drive_error = outcome.files_error;
    }

    if !has_gmail_scope {
        guard.has_gmail_access = false;
        guard.unread_mail_count = 0;
        guard.gmail_error = Some(
            "Permesso Gmail non concesso: premi Ricollega per abilitare il contatore mail non lette."
                .to_string(),
        );
    } else if let Some(g_res) = gmail_res {
        match g_res {
            Ok(count) => {
                guard.has_gmail_access = true;
                guard.unread_mail_count = count;
                guard.gmail_error = None;
            }
            Err(GmailFetchError::ScopeMissing(msg)) => {
                guard.has_gmail_access = false;
                guard.unread_mail_count = 0;
                guard.gmail_error = Some(msg);
            }
            Err(GmailFetchError::Other(msg)) => {
                guard.has_gmail_access = true;
                guard.gmail_error = Some(msg);
            }
        }
    }

    if *guard != prev_snapshot {
        Some(guard.clone())
    } else {
        None
    }
}

fn apply_workspace_error(
    payload: &Arc<Mutex<GoogleWorkspacePayload>>,
    err: String,
) -> Option<GoogleWorkspacePayload> {
    let mut guard = payload.lock().unwrap();
    let prev_snapshot = guard.clone();
    guard.last_error = Some(err);
    if *guard != prev_snapshot {
        Some(guard.clone())
    } else {
        None
    }
}

fn read_contacts_sync_flags(contacts: &Arc<Mutex<GoogleContactsPayload>>) -> (bool, bool) {
    let cg = contacts.lock().unwrap();
    (cg.has_contacts_access, cg.contacts_error.is_some())
}

fn process_contacts_fetch_result(
    tokens: &Arc<Mutex<Option<StoredTokens>>>,
    payload: &Arc<Mutex<GoogleWorkspacePayload>>,
    contacts: &Arc<Mutex<GoogleContactsPayload>>,
    paths: GooglePathsRef<'_>,
    contacts_dirty: &Arc<AtomicBool>,
    fetched: Result<(Vec<GoogleContactItem>, bool), ContactsFetchError>,
) -> ContactsSyncOutcome {
    if let Err(ContactsFetchError::ProjectMismatch(msg)) = fetched {
        let (ws_snap, c_snap) = clear_session_files_and_state(
            tokens,
            payload,
            contacts,
            paths,
            contacts_dirty,
            Some(msg),
        );
        return ContactsSyncOutcome::ProjectReset(Box::new(ws_snap), Box::new(c_snap));
    }

    let mut cg = contacts.lock().unwrap();
    let prev_c = cg.clone();
    cg.authenticated = true;
    match fetched {
        Ok((items, truncated)) => {
            cg.has_contacts_access = true;
            cg.contacts_error = None;
            cg.last_sync_unix = Utc::now().timestamp();
            cg.items = items;
            cg.truncated = truncated;
            if let Ok(json) = serde_json::to_string(&*cg) {
                let _ = fs::write(paths.contacts_path, json);
            }
        }
        Err(ContactsFetchError::ScopeMissing(msg)) => {
            cg.has_contacts_access = false;
            cg.contacts_error = Some(msg);
        }
        Err(ContactsFetchError::Other(msg)) => {
            cg.has_contacts_access = true;
            cg.contacts_error = Some(msg);
        }
        Err(ContactsFetchError::ProjectMismatch(_)) => unreachable!(),
    }

    if *cg != prev_c {
        ContactsSyncOutcome::Updated(Box::new(cg.clone()))
    } else {
        ContactsSyncOutcome::Unchanged
    }
}

pub fn init_google(app: &AppHandle) -> GoogleState {
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&data_dir);
    let token_path = data_dir.join("google_oauth.json");
    let creds_path = data_dir.join("google_client_config.json");
    let filter_path = data_dir.join("google_drive_filter.json");
    let calendar_filter_path = data_dir.join("google_calendar_filter.json");
    let contacts_path = data_dir.join("google_contacts_cache.json");

    let mut initial_tokens: Option<StoredTokens> = fs::read_to_string(&token_path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok());
    let mut token_reset_notice: Option<String> = None;

    if let Some(ref tok) = initial_tokens {
        if let Err(reason) = check_token_matches_credentials(tok, &creds_path) {
            let _ = fs::remove_file(&token_path);
            let _ = fs::remove_file(&contacts_path);
            token_reset_notice = Some(reason);
            initial_tokens = None;
        }
    }

    let initial_filter: StoredDriveFilter = fs::read_to_string(&filter_path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();
    let initial_cal_filter: StoredCalendarFilter = fs::read_to_string(&calendar_filter_path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();

    let mut initial_contacts: GoogleContactsPayload = fs::read_to_string(&contacts_path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();
    initial_contacts.authenticated = initial_tokens.is_some();
    if let Some(ref tok) = initial_tokens {
        if !token_grants_contacts_scope(tok.granted_scopes.as_deref()) {
            initial_contacts.has_contacts_access = false;
            initial_contacts.contacts_error = Some(
                "Permesso Contatti non concesso nell'accesso Google: premi Ricollega e spunta la casella Contatti."
                    .to_string(),
            );
        } else if initial_contacts.last_sync_unix == 0 && initial_contacts.contacts_error.is_none()
        {
            initial_contacts.has_contacts_access = true;
        }
    }
    if initial_tokens.is_none() {
        initial_contacts.has_contacts_access = true;
        initial_contacts.contacts_error = None;
        initial_contacts.items.clear();
        initial_contacts.last_sync_unix = 0;
    }

    let creds_info = build_credentials_info(&creds_path);
    let initial_token_proj = initial_tokens
        .as_ref()
        .and_then(|t| t.client_id.as_deref())
        .and_then(extract_project_number_from_client_id);

    let initial_has_gmail = initial_tokens
        .as_ref()
        .map(|t| token_grants_gmail_scope(t.granted_scopes.as_deref()))
        .unwrap_or(false);
    let initial_drive_error = initial_tokens.as_ref().and_then(|t| {
        if token_grants_drive_scope(t.granted_scopes.as_deref()) {
            None
        } else {
            Some(
                "Permesso Google Drive non concesso: premi Ricollega spuntando la casella Drive."
                    .to_string(),
            )
        }
    });
    let initial_shared_drives_error = initial_tokens.as_ref().and_then(|t| {
        if token_grants_shared_drives_scope(t.granted_scopes.as_deref()) {
            None
        } else {
            Some("Permesso Drive condivisi mancante (il token attuale ha solo metadati): premi Ricollega per concedere l'accesso in lettura (drive.readonly).".to_string())
        }
    });
    let mut initial_payload = GoogleWorkspacePayload {
        authenticated: initial_tokens.is_some(),
        can_write_calendar: true,
        has_gmail_access: initial_has_gmail,
        drive_error: initial_drive_error,
        shared_drives_error: initial_shared_drives_error,
        enabled_calendar_ids: initial_cal_filter.enabled_calendar_ids.clone(),
        token_project_number: initial_token_proj,
        email: initial_tokens.as_ref().and_then(|t| t.email.clone()),
        picture_url: initial_tokens.as_ref().and_then(|t| t.picture_url.clone()),
        display_name: initial_tokens.as_ref().and_then(|t| t.display_name.clone()),
        last_error: token_reset_notice,
        ..Default::default()
    };
    apply_creds_info_to_payload(&mut initial_payload, creds_info);

    let initial_contacts_stale = Utc::now().timestamp() - initial_contacts.last_sync_unix >= 600;
    let payload = Arc::new(Mutex::new(initial_payload));
    let contacts = Arc::new(Mutex::new(initial_contacts));
    let tokens = Arc::new(Mutex::new(initial_tokens));
    let drive_filter = Arc::new(Mutex::new(initial_filter));
    let calendar_filter = Arc::new(Mutex::new(initial_cal_filter));
    let contacts_dirty = Arc::new(AtomicBool::new(initial_contacts_stale));
    let refresh_notify = Arc::new(Notify::new());

    let app_handle = app.clone();
    let payload_clone = payload.clone();
    let contacts_clone = contacts.clone();
    let tokens_clone = tokens.clone();
    let filter_clone = drive_filter.clone();
    let cal_filter_clone = calendar_filter.clone();
    let token_path_clone = token_path.clone();
    let creds_path_clone = creds_path.clone();
    let contacts_path_clone = contacts_path.clone();
    let contacts_dirty_clone = contacts_dirty.clone();
    let notify_clone = refresh_notify.clone();

    tauri::async_runtime::spawn(async move {
        let client = crate::http_client::shared_http_client().clone();

        let mut last_contacts_attempt: Option<Instant> = None;
        let mut tried_profile_fetch = false;

        loop {
            let paused = crate::is_widgets_paused();
            let live_mail = GOOGLE_MAIL_LIVE_IN_ULTRA.load(Ordering::SeqCst);
            let live_cal = GOOGLE_CAL_LIVE_IN_ULTRA.load(Ordering::SeqCst);
            let force_drive = DRIVE_FORCE_REFRESH.swap(false, Ordering::SeqCst);
            if paused && !live_mail && !live_cal && !force_drive {
                tokio::time::sleep(Duration::from_millis(600)).await;
                continue;
            }
            let current_tokens = read_tokens_snapshot(&tokens_clone);

            if let Some(mut tok) = current_tokens {
                if let Err(reason) = check_token_matches_credentials(&tok, &creds_path_clone) {
                    let (ws_snap, c_snap) = clear_session_files_and_state(
                        &tokens_clone,
                        &payload_clone,
                        &contacts_clone,
                        GooglePathsRef {
                            token_path: &token_path_clone,
                            contacts_path: &contacts_path_clone,
                            creds_path: &creds_path_clone,
                        },
                        &contacts_dirty_clone,
                        Some(reason),
                    );
                    let _ = app_handle.emit("google:update", &ws_snap);
                    let _ = app_handle.emit("google:contacts-update", &c_snap);
                    tokio::select! {
                        _ = tokio::time::sleep(Duration::from_secs(90)) => {}
                        _ = notify_clone.notified() => {}
                    }
                    continue;
                }

                match ensure_valid_token(
                    &client,
                    &mut tok,
                    &token_path_clone,
                    &creds_path_clone,
                    &tokens_clone,
                )
                .await
                {
                    Ok(access_token) => {
                        let mut active_profile = GoogleUserProfile {
                            email: tok.email.clone(),
                            picture_url: tok.picture_url.clone(),
                            display_name: tok.display_name.clone(),
                        };

                        if !tried_profile_fetch
                            && (active_profile.picture_url.is_none()
                                || active_profile.email.is_none())
                        {
                            tried_profile_fetch = true;
                            if let Some(fetched_profile) =
                                fetch_google_userinfo(&client, &access_token).await
                            {
                                if let Some(merged) = save_userinfo_to_tokens(
                                    &tokens_clone,
                                    &token_path_clone,
                                    &fetched_profile,
                                ) {
                                    active_profile = merged;
                                }
                            }
                        }

                        let has_gmail_scope =
                            token_grants_gmail_scope(tok.granted_scopes.as_deref());
                        let has_drive_scope =
                            token_grants_drive_scope(tok.granted_scopes.as_deref());
                        let has_shared_drives_scope =
                            token_grants_shared_drives_scope(tok.granted_scopes.as_deref());
                        let cal_filter_snapshot = read_calendar_filter_snapshot(&cal_filter_clone);
                        let missing_drive_outcome = || {
                            DriveFetchOutcome {
                            files: Vec::new(),
                            files_ok: true,
                            files_error: Some(
                                "Permesso Google Drive non concesso nell'accesso Google: premi Ricollega spuntando la casella Drive."
                                    .to_string(),
                            ),
                            shared_drives: Vec::new(),
                            shared_drives_ok: true,
                            shared_drives_error: Some(
                                "Permesso Google Drive non concesso nell'accesso Google: premi Ricollega spuntando la casella Drive."
                                    .to_string(),
                            ),
                        }
                        };
                        let (events_res, files_res, gmail_res) = if paused {
                            let ev_opt = if live_cal {
                                Some(
                                    fetch_calendar_events(
                                        &client,
                                        &access_token,
                                        &cal_filter_snapshot,
                                    )
                                    .await,
                                )
                            } else {
                                None
                            };
                            let fl_opt = if force_drive {
                                if has_drive_scope {
                                    let filter_snapshot = read_drive_filter_snapshot(&filter_clone);
                                    Some(
                                        fetch_drive_files(
                                            &client,
                                            &access_token,
                                            &filter_snapshot,
                                            has_shared_drives_scope,
                                        )
                                        .await,
                                    )
                                } else {
                                    Some(missing_drive_outcome())
                                }
                            } else {
                                None
                            };
                            let gm_opt = if live_mail && has_gmail_scope {
                                Some(fetch_gmail_unread_count(&client, &access_token).await)
                            } else {
                                None
                            };
                            (ev_opt, fl_opt, gm_opt)
                        } else {
                            let filter_snapshot = read_drive_filter_snapshot(&filter_clone);
                            let (ev, fl) = if has_drive_scope {
                                tokio::join!(
                                    fetch_calendar_events(
                                        &client,
                                        &access_token,
                                        &cal_filter_snapshot,
                                    ),
                                    fetch_drive_files(
                                        &client,
                                        &access_token,
                                        &filter_snapshot,
                                        has_shared_drives_scope
                                    )
                                )
                            } else {
                                (
                                    fetch_calendar_events(
                                        &client,
                                        &access_token,
                                        &cal_filter_snapshot,
                                    )
                                    .await,
                                    missing_drive_outcome(),
                                )
                            };
                            let gm_opt = if has_gmail_scope {
                                Some(fetch_gmail_unread_count(&client, &access_token).await)
                            } else {
                                None
                            };
                            (Some(ev), Some(fl), gm_opt)
                        };

                        let token_proj_now = tok
                            .client_id
                            .as_deref()
                            .and_then(extract_project_number_from_client_id);
                        if let Some(updated_payload) = apply_workspace_update(
                            &payload_clone,
                            active_profile,
                            token_proj_now,
                            events_res,
                            files_res,
                            gmail_res,
                            has_gmail_scope,
                        ) {
                            let _ = app_handle.emit("google:update", &updated_payload);
                        }

                        if paused {
                            tokio::select! {
                                _ = tokio::time::sleep(Duration::from_secs(90)) => {}
                                _ = notify_clone.notified() => {}
                            }
                            continue;
                        }

                        // Sincronizza Google Contacts su richiesta, ogni 10 min se OK, oppure ogni 2 min se errore API/propagazione
                        let dirty_now = contacts_dirty_clone.swap(false, Ordering::SeqCst);
                        let (has_access, has_err) = read_contacts_sync_flags(&contacts_clone);
                        let retry_interval = if has_err {
                            Duration::from_secs(120)
                        } else {
                            Duration::from_secs(600)
                        };
                        let stale_by_time = has_access
                            && last_contacts_attempt
                                .map(|t| t.elapsed() >= retry_interval)
                                .unwrap_or(false);

                        if dirty_now || stale_by_time {
                            last_contacts_attempt = Some(Instant::now());
                            if !token_grants_contacts_scope(tok.granted_scopes.as_deref()) {
                                let c_err = set_contacts_error_state(
                                    &contacts_clone,
                                    true,
                                    "Permesso Contatti non concesso nell'accesso Google: premi Ricollega e spunta la casella Contatti."
                                        .to_string(),
                                );
                                let _ = app_handle.emit("google:contacts-update", &c_err);
                            } else {
                                let project_hint = resolve_oauth_credentials(&creds_path_clone)
                                    .ok()
                                    .and_then(|(id, _)| extract_project_number_from_client_id(&id));
                                let fetched = fetch_google_contacts(
                                    &client,
                                    &access_token,
                                    project_hint.as_deref(),
                                )
                                .await;
                                match process_contacts_fetch_result(
                                    &tokens_clone,
                                    &payload_clone,
                                    &contacts_clone,
                                    GooglePathsRef {
                                        token_path: &token_path_clone,
                                        contacts_path: &contacts_path_clone,
                                        creds_path: &creds_path_clone,
                                    },
                                    &contacts_dirty_clone,
                                    fetched,
                                ) {
                                    ContactsSyncOutcome::Updated(updated_contacts) => {
                                        let _ = app_handle
                                            .emit("google:contacts-update", &*updated_contacts);
                                    }
                                    ContactsSyncOutcome::ProjectReset(ws_snap, c_snap) => {
                                        let _ = app_handle.emit("google:update", &*ws_snap);
                                        let _ = app_handle.emit("google:contacts-update", &*c_snap);
                                    }
                                    ContactsSyncOutcome::Unchanged => {}
                                }
                            }
                        }
                    }
                    Err(err) => {
                        if let Some(updated_payload) = apply_workspace_error(&payload_clone, err) {
                            let _ = app_handle.emit("google:update", &updated_payload);
                        }
                    }
                }
            }

            tokio::select! {
                _ = tokio::time::sleep(Duration::from_secs(90)) => {}
                _ = notify_clone.notified() => {}
            }
        }
    });

    GoogleState {
        payload,
        contacts,
        tokens,
        drive_filter,
        calendar_filter,
        filter_path,
        calendar_filter_path,
        token_path,
        creds_path,
        contacts_path,
        contacts_dirty,
        refresh_notify,
    }
}

pub fn open_external_url(url: &str) {
    let wide_url = HSTRING::from(url);
    unsafe {
        ShellExecuteW(None, w!("open"), &wide_url, None, None, SW_SHOWNORMAL);
    }
}

#[tauri::command]
pub async fn create_google_calendar_event(
    input: CreateCalendarEventInput,
    app: AppHandle,
    state: State<'_, GoogleState>,
) -> Result<CalendarEventItem, String> {
    calendar::create_google_calendar_event(input, app, state).await
}

#[tauri::command]
pub async fn update_google_calendar_event(
    input: UpdateCalendarEventInput,
    app: AppHandle,
    state: State<'_, GoogleState>,
) -> Result<CalendarEventItem, String> {
    calendar::update_google_calendar_event(input, app, state).await
}

#[tauri::command]
pub async fn delete_google_calendar_event(
    event_id: String,
    calendar_id: Option<String>,
    app: AppHandle,
    state: State<'_, GoogleState>,
) -> Result<(), String> {
    calendar::delete_google_calendar_event(event_id, calendar_id, app, state).await
}

#[tauri::command]
pub fn get_google_state(state: State<'_, GoogleState>) -> GoogleWorkspacePayload {
    state.payload.lock().unwrap().clone()
}

#[tauri::command]
pub fn save_google_credentials(
    client_id: String,
    client_secret: Option<String>,
    app: AppHandle,
    state: State<'_, GoogleState>,
) -> Result<(), String> {
    auth::save_google_credentials(client_id, client_secret, app, state)
}

#[tauri::command]
pub fn reset_google_local_credentials(
    app: AppHandle,
    state: State<'_, GoogleState>,
) -> Result<(), String> {
    auth::reset_google_local_credentials(app, state)
}

#[tauri::command]
pub fn refresh_google(state: State<'_, GoogleState>) {
    request_drive_force_refresh();
    state.refresh_notify.notify_one();
}

#[tauri::command]
pub fn get_google_contacts_state(state: State<'_, GoogleState>) -> GoogleContactsPayload {
    state.contacts.lock().unwrap().clone()
}

#[tauri::command]
pub async fn refresh_google_contacts(
    app: AppHandle,
    state: State<'_, GoogleState>,
) -> Result<GoogleContactsPayload, String> {
    contacts::refresh_google_contacts(app, state).await
}

#[tauri::command]
pub fn set_google_shared_drive_filter(
    include_shared_drives: bool,
    enabled_shared_drive_ids: Option<Vec<String>>,
    state: State<'_, GoogleState>,
) {
    drive::set_google_shared_drive_filter(include_shared_drives, enabled_shared_drive_ids, state);
}

#[tauri::command]
pub fn set_google_calendar_filter(
    enabled_calendar_ids: Option<Vec<String>>,
    app: AppHandle,
    state: State<'_, GoogleState>,
) {
    calendar::set_google_calendar_filter(enabled_calendar_ids, app, state);
}

#[tauri::command]
pub fn open_browser_url(url: String) {
    if url.starts_with("https://") || url.starts_with("http://") {
        open_external_url(&url);
    }
}

#[tauri::command]
pub fn google_logout(app: AppHandle, state: State<'_, GoogleState>) {
    let (ws_snap, c_snap) = clear_session_files_and_state(
        &state.tokens,
        &state.payload,
        &state.contacts,
        GooglePathsRef {
            token_path: &state.token_path,
            contacts_path: &state.contacts_path,
            creds_path: &state.creds_path,
        },
        &state.contacts_dirty,
        None,
    );
    let _ = app.emit("google:update", &ws_snap);
    let _ = app.emit("google:contacts-update", &c_snap);
}

#[tauri::command]
pub async fn start_google_oauth(
    app: AppHandle,
    state: State<'_, GoogleState>,
) -> Result<(), String> {
    auth::start_google_oauth(app, state).await
}
