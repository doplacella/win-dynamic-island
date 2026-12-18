use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use chrono::{DateTime, Local, NaiveDate, NaiveDateTime, NaiveTime, TimeZone, Utc};
use rand::{distributions::Alphanumeric, Rng};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::Notify;
use url::Url;
use windows::core::{w, HSTRING};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

const GOOGLE_AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL: &str = "https://www.googleapis.com/oauth2/v2/userinfo";
const CALENDAR_EVENTS_URL: &str = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const DRIVE_FILES_URL: &str = "https://www.googleapis.com/drive/v3/files";
const DRIVE_SHARED_DRIVES_URL: &str = "https://www.googleapis.com/drive/v3/drives";
const PEOPLE_CONNECTIONS_URL: &str = "https://people.googleapis.com/v1/people/me/connections";

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredClientCredentials {
    client_id: String,
    client_secret: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredTokens {
    access_token: String,
    refresh_token: Option<String>,
    expires_at_unix: i64,
    email: Option<String>,
    #[serde(default)]
    picture_url: Option<String>,
    #[serde(default)]
    display_name: Option<String>,
    #[serde(default)]
    granted_scopes: Option<String>,
}

#[derive(Debug, Clone, Default)]
struct GoogleUserProfile {
    email: Option<String>,
    picture_url: Option<String>,
    display_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CalendarEventItem {
    pub id: String,
    pub title: String,
    pub date_iso: String,
    pub end_date_iso: String,
    pub time_range: String,
    pub starts_in_minutes: Option<i64>,
    pub is_all_day: bool,
    pub is_past: bool,
    pub meet_link: Option<String>,
    pub html_link: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SharedDriveItem {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DriveFileItem {
    pub id: String,
    pub name: String,
    pub file_type: String,
    pub modified_label: String,
    pub modified_by: Option<String>,
    pub web_view_link: Option<String>,
    pub is_shared_drive: bool,
    pub shared_drive_id: Option<String>,
    pub shared_drive_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct GoogleWorkspacePayload {
    pub authenticated: bool,
    pub can_write_calendar: bool,
    pub has_client_credentials: bool,
    pub configured_client_id_preview: Option<String>,
    pub email: Option<String>,
    pub picture_url: Option<String>,
    pub display_name: Option<String>,
    pub auth_in_progress: bool,
    pub last_error: Option<String>,
    pub events: Vec<CalendarEventItem>,
    pub recent_files: Vec<DriveFileItem>,
    pub shared_drives: Vec<SharedDriveItem>,
    pub shared_drives_count: usize,
}

impl Default for GoogleWorkspacePayload {
    fn default() -> Self {
        Self {
            authenticated: false,
            can_write_calendar: true,
            has_client_credentials: false,
            configured_client_id_preview: None,
            email: None,
            picture_url: None,
            display_name: None,
            auth_in_progress: false,
            last_error: None,
            events: Vec::new(),
            recent_files: Vec::new(),
            shared_drives: Vec::new(),
            shared_drives_count: 0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct StoredDriveFilter {
    include_shared_drives: Option<bool>,
    enabled_shared_drive_ids: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct GoogleContactItem {
    pub resource_name: String,
    pub display_name: String,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub photo_url: Option<String>,
    pub is_starred: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct GoogleContactsPayload {
    pub authenticated: bool,
    pub has_contacts_access: bool,
    pub contacts_error: Option<String>,
    pub last_sync_unix: i64,
    pub items: Vec<GoogleContactItem>,
}

pub struct GoogleState {
    pub payload: Arc<Mutex<GoogleWorkspacePayload>>,
    pub contacts: Arc<Mutex<GoogleContactsPayload>>,
    tokens: Arc<Mutex<Option<StoredTokens>>>,
    drive_filter: Arc<Mutex<StoredDriveFilter>>,
    filter_path: PathBuf,
    token_path: PathBuf,
    creds_path: PathBuf,
    contacts_path: PathBuf,
    contacts_dirty: Arc<AtomicBool>,
    refresh_notify: Arc<Notify>,
}

#[derive(Deserialize)]
struct TokenEndpointResponse {
    access_token: String,
    expires_in: i64,
    refresh_token: Option<String>,
    #[serde(default)]
    scope: Option<String>,
}

fn token_grants_contacts_scope(granted_scopes: Option<&str>) -> bool {
    let Some(scopes) = granted_scopes.map(str::trim).filter(|s| !s.is_empty()) else {
        // Token salvato da versioni precedenti senza campo `scope`: verifica via API
        return true;
    };
    scopes
        .split_whitespace()
        .any(|s| s.to_ascii_lowercase().contains("auth/contacts"))
}

#[derive(Deserialize)]
struct UserInfoResponse {
    email: Option<String>,
    picture: Option<String>,
    name: Option<String>,
}

async fn fetch_google_userinfo(
    client: &reqwest::Client,
    access_token: &str,
) -> Option<GoogleUserProfile> {
    let resp = client
        .get(GOOGLE_USERINFO_URL)
        .bearer_auth(access_token)
        .send()
        .await
        .ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let u = resp.json::<UserInfoResponse>().await.ok()?;
    let email = u.email.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    let picture_url = u
        .picture
        .map(|s| s.trim().to_string())
        .filter(|s| s.starts_with("https://"));
    let display_name = u.name.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    Some(GoogleUserProfile {
        email,
        picture_url,
        display_name,
    })
}

#[derive(Deserialize)]
struct CalendarListResponse {
    items: Option<Vec<RawCalendarEvent>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawCalendarEvent {
    id: String,
    summary: Option<String>,
    status: Option<String>,
    start: Option<EventDateTime>,
    end: Option<EventDateTime>,
    hangout_link: Option<String>,
    html_link: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct EventDateTime {
    date_time: Option<String>,
    date: Option<String>,
}

#[derive(Deserialize)]
struct SharedDrivesListResponse {
    drives: Option<Vec<RawSharedDrive>>,
}

#[derive(Deserialize)]
struct RawSharedDrive {
    id: String,
    name: String,
}

#[derive(Deserialize)]
struct DriveListResponse {
    files: Option<Vec<RawDriveFile>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawDriveFile {
    id: String,
    name: String,
    mime_type: String,
    modified_time: Option<String>,
    web_view_link: Option<String>,
    drive_id: Option<String>,
    team_drive_id: Option<String>,
    last_modifying_user: Option<DriveUser>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DriveUser {
    display_name: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PeopleConnectionsResponse {
    connections: Option<Vec<RawPerson>>,
    next_page_token: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawPerson {
    resource_name: Option<String>,
    names: Option<Vec<RawPersonName>>,
    email_addresses: Option<Vec<RawPersonEmail>>,
    phone_numbers: Option<Vec<RawPersonPhone>>,
    photos: Option<Vec<RawPersonPhoto>>,
    memberships: Option<Vec<RawPersonMembership>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawPersonName {
    display_name: Option<String>,
    given_name: Option<String>,
    family_name: Option<String>,
}

#[derive(Deserialize)]
struct RawPersonEmail {
    value: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawPersonPhone {
    canonical_form: Option<String>,
    value: Option<String>,
}

#[derive(Deserialize)]
struct RawPersonPhoto {
    url: Option<String>,
    default: Option<bool>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawPersonMembership {
    contact_group_membership: Option<RawContactGroupMembership>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawContactGroupMembership {
    contact_group_id: Option<String>,
    contact_group_resource_name: Option<String>,
}

fn clean_credential(raw: &str) -> String {
    raw.trim().trim_matches('"').trim_matches('\'').trim().to_string()
}

fn preview_client_id(id: &str) -> String {
    if id.len() > 18 {
        format!("{}...{}", &id[..8], &id[id.len() - 10..])
    } else {
        id.to_string()
    }
}

fn resolve_oauth_credentials(creds_path: &PathBuf) -> Result<(String, Option<String>), String> {
    if let Ok(raw_json) = fs::read_to_string(creds_path) {
        if let Ok(saved) = serde_json::from_str::<StoredClientCredentials>(&raw_json) {
            let id = clean_credential(&saved.client_id);
            if !id.is_empty() {
                let secret = saved
                    .client_secret
                    .map(|s| clean_credential(&s))
                    .filter(|s| !s.is_empty());
                return Ok((id, secret));
            }
        }
    }

    if let Ok(env_id) = std::env::var("GOOGLE_CLIENT_ID") {
        let id = clean_credential(&env_id);
        if !id.is_empty() {
            let secret = std::env::var("GOOGLE_CLIENT_SECRET")
                .ok()
                .map(|s| clean_credential(&s))
                .filter(|s| !s.is_empty());
            return Ok((id, secret));
        }
    }

    if let Some(compile_id) = option_env!("GOOGLE_CLIENT_ID") {
        let id = clean_credential(compile_id);
        if !id.is_empty() {
            let secret = option_env!("GOOGLE_CLIENT_SECRET")
                .map(clean_credential)
                .filter(|s| !s.is_empty());
            return Ok((id, secret));
        }
    }

    Err("Inserisci Client ID e Client Secret di Google Cloud (App desktop).".to_string())
}

fn read_tokens_snapshot(tokens: &Arc<Mutex<Option<StoredTokens>>>) -> Option<StoredTokens> {
    tokens.lock().unwrap().clone()
}

fn read_drive_filter_snapshot(drive_filter: &Arc<Mutex<StoredDriveFilter>>) -> StoredDriveFilter {
    drive_filter.lock().unwrap().clone()
}

fn save_userinfo_to_tokens(
    tokens: &Arc<Mutex<Option<StoredTokens>>>,
    token_path: &PathBuf,
    profile: &GoogleUserProfile,
) -> Option<GoogleUserProfile> {
    let mut guard = tokens.lock().unwrap();
    let tok = guard.as_mut()?;
    let mut changed = false;
    if let Some(ref em) = profile.email {
        if tok.email.as_deref() != Some(em.as_str()) {
            tok.email = Some(em.clone());
            changed = true;
        }
    }
    if let Some(ref pic) = profile.picture_url {
        if tok.picture_url.as_deref() != Some(pic.as_str()) {
            tok.picture_url = Some(pic.clone());
            changed = true;
        }
    }
    if let Some(ref dn) = profile.display_name {
        if tok.display_name.as_deref() != Some(dn.as_str()) {
            tok.display_name = Some(dn.clone());
            changed = true;
        }
    }
    if changed {
        if let Ok(serialized) = serde_json::to_string_pretty(&*tok) {
            let _ = fs::write(token_path, serialized);
        }
    }
    Some(GoogleUserProfile {
        email: tok.email.clone(),
        picture_url: tok.picture_url.clone(),
        display_name: tok.display_name.clone(),
    })
}

fn apply_workspace_update(
    payload: &Arc<Mutex<GoogleWorkspacePayload>>,
    profile: GoogleUserProfile,
    events_res: Result<Vec<CalendarEventItem>, String>,
    files_res: Result<(Vec<DriveFileItem>, Vec<SharedDriveItem>), String>,
) -> Option<GoogleWorkspacePayload> {
    let mut guard = payload.lock().unwrap();
    let prev_snapshot = guard.clone();
    guard.authenticated = true;
    guard.email = profile.email;
    guard.picture_url = profile.picture_url;
    guard.display_name = profile.display_name;

    match events_res {
        Ok(ev) => {
            guard.events = ev;
            guard.last_error = None;
        }
        Err(e) => {
            guard.last_error = Some(e);
        }
    }

    if let Ok((fl, shared_list)) = files_res {
        guard.shared_drives_count = shared_list.len();
        guard.shared_drives = shared_list;
        guard.recent_files = fl;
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

fn apply_contacts_update(
    contacts: &Arc<Mutex<GoogleContactsPayload>>,
    contacts_path: &PathBuf,
    fetched: Result<Vec<GoogleContactItem>, (bool, String)>,
) -> Option<GoogleContactsPayload> {
    let mut cg = contacts.lock().unwrap();
    let prev_c = cg.clone();
    cg.authenticated = true;
    match fetched {
        Ok(items) => {
            cg.has_contacts_access = true;
            cg.contacts_error = None;
            cg.last_sync_unix = Utc::now().timestamp();
            cg.items = items;
            if let Ok(json) = serde_json::to_string(&*cg) {
                let _ = fs::write(contacts_path, json);
            }
        }
        Err((needs_reauth, msg)) => {
            cg.has_contacts_access = !needs_reauth;
            cg.contacts_error = Some(msg);
        }
    }
    if *cg != prev_c {
        Some(cg.clone())
    } else {
        None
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
    let contacts_path = data_dir.join("google_contacts_cache.json");

    let initial_tokens: Option<StoredTokens> = fs::read_to_string(&token_path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok());

    let initial_filter: StoredDriveFilter = fs::read_to_string(&filter_path)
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
        } else if initial_contacts.last_sync_unix == 0 && initial_contacts.contacts_error.is_none() {
            initial_contacts.has_contacts_access = true;
        }
    }
    if initial_tokens.is_none() {
        initial_contacts.has_contacts_access = true;
        initial_contacts.contacts_error = None;
        initial_contacts.items.clear();
        initial_contacts.last_sync_unix = 0;
    }

    let creds_preview = resolve_oauth_credentials(&creds_path)
        .ok()
        .map(|(id, _)| preview_client_id(&id));

    let initial_payload = GoogleWorkspacePayload {
        authenticated: initial_tokens.is_some(),
        can_write_calendar: true,
        has_client_credentials: creds_preview.is_some(),
        configured_client_id_preview: creds_preview,
        email: initial_tokens.as_ref().and_then(|t| t.email.clone()),
        picture_url: initial_tokens.as_ref().and_then(|t| t.picture_url.clone()),
        display_name: initial_tokens.as_ref().and_then(|t| t.display_name.clone()),
        ..Default::default()
    };

    let initial_contacts_stale = Utc::now().timestamp() - initial_contacts.last_sync_unix >= 600;
    let payload = Arc::new(Mutex::new(initial_payload));
    let contacts = Arc::new(Mutex::new(initial_contacts));
    let tokens = Arc::new(Mutex::new(initial_tokens));
    let drive_filter = Arc::new(Mutex::new(initial_filter));
    let contacts_dirty = Arc::new(AtomicBool::new(initial_contacts_stale));
    let refresh_notify = Arc::new(Notify::new());

    let app_handle = app.clone();
    let payload_clone = payload.clone();
    let contacts_clone = contacts.clone();
    let tokens_clone = tokens.clone();
    let filter_clone = drive_filter.clone();
    let token_path_clone = token_path.clone();
    let creds_path_clone = creds_path.clone();
    let contacts_path_clone = contacts_path.clone();
    let contacts_dirty_clone = contacts_dirty.clone();
    let notify_clone = refresh_notify.clone();

    tauri::async_runtime::spawn(async move {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(12))
            .build()
            .expect("Errore creazione client HTTP Google");

        let mut last_contacts_attempt: Option<Instant> = None;
        let mut tried_profile_fetch = false;

        loop {
            if crate::is_widgets_paused() {
                tokio::time::sleep(Duration::from_millis(600)).await;
                continue;
            }
            let current_tokens = read_tokens_snapshot(&tokens_clone);

            if let Some(mut tok) = current_tokens {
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

                        let filter_snapshot = read_drive_filter_snapshot(&filter_clone);
                        let (events_res, files_res) = tokio::join!(
                            fetch_calendar_events(&client, &access_token),
                            fetch_drive_files(&client, &access_token, &filter_snapshot)
                        );

                        if let Some(updated_payload) = apply_workspace_update(
                            &payload_clone,
                            active_profile,
                            events_res,
                            files_res,
                        ) {
                            let _ = app_handle.emit("google:update", &updated_payload);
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
                                if let Some(updated_contacts) = apply_contacts_update(
                                    &contacts_clone,
                                    &contacts_path_clone,
                                    fetched,
                                ) {
                                    let _ = app_handle
                                        .emit("google:contacts-update", &updated_contacts);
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
        filter_path,
        token_path,
        creds_path,
        contacts_path,
        contacts_dirty,
        refresh_notify,
    }
}

async fn ensure_valid_token(
    client: &reqwest::Client,
    tokens: &mut StoredTokens,
    token_path: &PathBuf,
    creds_path: &PathBuf,
    tokens_arc: &Arc<Mutex<Option<StoredTokens>>>,
) -> Result<String, String> {
    let now = Utc::now().timestamp();
    if tokens.expires_at_unix > now + 60 {
        return Ok(tokens.access_token.clone());
    }

    let refresh_tok = tokens
        .refresh_token
        .clone()
        .ok_or_else(|| "Sessione scaduta: ricollega l'account Google".to_string())?;

    let (client_id, client_secret) = resolve_oauth_credentials(creds_path)?;

    let mut form = vec![
        ("client_id", client_id),
        ("refresh_token", refresh_tok),
        ("grant_type", "refresh_token".to_string()),
    ];
    if let Some(secret) = client_secret {
        form.push(("client_secret", secret));
    }

    let resp = client
        .post(GOOGLE_TOKEN_URL)
        .form(&form)
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !resp.status().is_success() {
        return Err(format!("Errore rinnovo token Google ({})", resp.status()));
    }

    let refreshed: TokenEndpointResponse = resp.json().await.map_err(|e| e.to_string())?;
    tokens.access_token = refreshed.access_token.clone();
    tokens.expires_at_unix = Utc::now().timestamp() + refreshed.expires_in;
    if let Some(new_rt) = refreshed.refresh_token {
        tokens.refresh_token = Some(new_rt);
    }
    if let Some(new_scope) = refreshed.scope.filter(|s| !s.trim().is_empty()) {
        tokens.granted_scopes = Some(new_scope);
    }

    if let Ok(serialized) = serde_json::to_string_pretty(&tokens) {
        let _ = fs::write(token_path, serialized);
    }
    *tokens_arc.lock().unwrap() = Some(tokens.clone());

    Ok(tokens.access_token.clone())
}

async fn fetch_calendar_events(
    client: &reqwest::Client,
    access_token: &str,
) -> Result<Vec<CalendarEventItem>, String> {
    let now_local = Local::now();
    let today_naive = now_local.date_naive();
    let today_iso = today_naive.format("%Y-%m-%d").to_string();

    // Carica da inizio mese corrente fino a +60 giorni per popolare sia lista oggi sia vista mese/settimana
    let month_start_naive = NaiveDate::from_ymd_opt(
        chrono::Datelike::year(&today_naive),
        chrono::Datelike::month(&today_naive),
        1,
    )
    .unwrap_or(today_naive)
    .and_hms_opt(0, 0, 0)
    .unwrap();

    let time_min_utc = Local
        .from_local_datetime(&month_start_naive)
        .single()
        .map(|dt| dt.with_timezone(&Utc))
        .unwrap_or_else(Utc::now)
        .to_rfc3339();

    let time_max_utc = (Utc::now() + chrono::Duration::days(60)).to_rfc3339();

    let resp = client
        .get(CALENDAR_EVENTS_URL)
        .bearer_auth(access_token)
        .query(&[
            ("timeMin", time_min_utc.as_str()),
            ("timeMax", time_max_utc.as_str()),
            ("maxResults", "100"),
            ("singleEvents", "true"),
            ("orderBy", "startTime"),
        ])
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Calendar API HTTP {status}: {body}"));
    }

    let data: CalendarListResponse = resp.json().await.map_err(|e| e.to_string())?;

    let events = data
        .items
        .unwrap_or_default()
        .into_iter()
        .filter(|ev| ev.status.as_deref() != Some("cancelled"))
        .map(|ev| {
            let title = ev
                .summary
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "(Senza titolo)".to_string());

            let (date_iso, end_date_iso, time_range, starts_in_minutes, is_all_day, is_past) =
                match (&ev.start, &ev.end) {
                    (Some(s), e_opt) if s.date_time.is_some() => {
                        let start_dt =
                            DateTime::parse_from_rfc3339(s.date_time.as_deref().unwrap())
                                .map(|d| d.with_timezone(&Local));
                        let end_dt = e_opt
                            .as_ref()
                            .and_then(|e| e.date_time.as_deref())
                            .and_then(|raw| DateTime::parse_from_rfc3339(raw).ok())
                            .map(|d| d.with_timezone(&Local));

                        match (start_dt, end_dt) {
                            (Ok(st), Some(en)) => {
                                let start_d = st.date_naive();
                                let adj_en = if en > st {
                                    en - chrono::Duration::seconds(1)
                                } else {
                                    en
                                };
                                let end_d = adj_en.date_naive().max(start_d);
                                let d_iso = start_d.format("%Y-%m-%d").to_string();
                                let end_d_iso = end_d.format("%Y-%m-%d").to_string();
                                let diff_min = (st - now_local).num_minutes();
                                let past = en < now_local;
                                let range = if st == en {
                                    st.format("%H:%M").to_string()
                                } else {
                                    format!("{} - {}", st.format("%H:%M"), en.format("%H:%M"))
                                };
                                (d_iso, end_d_iso, range, Some(diff_min), false, past)
                            }
                            (Ok(st), None) => {
                                let d_iso = st.date_naive().format("%Y-%m-%d").to_string();
                                let diff_min = (st - now_local).num_minutes();
                                let past = st < now_local;
                                (
                                    d_iso.clone(),
                                    d_iso,
                                    st.format("%H:%M").to_string(),
                                    Some(diff_min),
                                    false,
                                    past,
                                )
                            }
                            _ => (
                                today_iso.clone(),
                                today_iso.clone(),
                                "In programma".to_string(),
                                None,
                                false,
                                false,
                            ),
                        }
                    }
                    (Some(s), e_opt) if s.date.is_some() => {
                        let start_parsed = s
                            .date
                            .as_deref()
                            .and_then(|d| NaiveDate::parse_from_str(d, "%Y-%m-%d").ok());

                        match start_parsed {
                            Some(sd) => {
                                // Google Calendar usa end.date esclusivo per eventi giornata intera
                                let ed_inclusive = e_opt
                                    .as_ref()
                                    .and_then(|e| e.date.as_deref())
                                    .and_then(|d| NaiveDate::parse_from_str(d, "%Y-%m-%d").ok())
                                    .and_then(|ed| {
                                        if ed > sd {
                                            ed.pred_opt()
                                        } else {
                                            Some(sd)
                                        }
                                    })
                                    .unwrap_or(sd);

                                let d_iso = sd.format("%Y-%m-%d").to_string();
                                let end_d_iso = ed_inclusive.format("%Y-%m-%d").to_string();
                                let past = ed_inclusive < today_naive;
                                (
                                    d_iso,
                                    end_d_iso,
                                    "Tutto il giorno".to_string(),
                                    None,
                                    true,
                                    past,
                                )
                            }
                            None => (
                                today_iso.clone(),
                                today_iso.clone(),
                                "Tutto il giorno".to_string(),
                                None,
                                true,
                                false,
                            ),
                        }
                    }
                    _ => (
                        today_iso.clone(),
                        today_iso.clone(),
                        "In programma".to_string(),
                        None,
                        false,
                        false,
                    ),
                };

            CalendarEventItem {
                id: ev.id,
                title,
                date_iso,
                end_date_iso,
                time_range,
                starts_in_minutes,
                is_all_day,
                is_past,
                meet_link: ev.hangout_link,
                html_link: ev.html_link,
            }
        })
        .collect();

    Ok(events)
}

async fn fetch_shared_drives_list(
    client: &reqwest::Client,
    access_token: &str,
) -> Vec<SharedDriveItem> {
    let mut list = Vec::new();
    let Ok(resp) = client
        .get(DRIVE_SHARED_DRIVES_URL)
        .bearer_auth(access_token)
        .query(&[("pageSize", "100"), ("fields", "drives(id,name)")])
        .send()
        .await
    else {
        return list;
    };

    if !resp.status().is_success() {
        return list;
    }

    if let Ok(parsed) = resp.json::<SharedDrivesListResponse>().await {
        for d in parsed.drives.unwrap_or_default() {
            let clean_id = d.id.trim().to_string();
            let clean_name = d.name.trim().to_string();
            if !clean_id.is_empty() && !clean_name.is_empty() {
                list.push(SharedDriveItem {
                    id: clean_id,
                    name: clean_name,
                });
            }
        }
    }

    list.sort_by_key(|a| a.name.to_lowercase());
    list
}

fn map_raw_drive_files(
    raw_files: Vec<RawDriveFile>,
    shared_drives_map: &HashMap<String, String>,
    now: DateTime<Utc>,
) -> Vec<(i64, DriveFileItem)> {
    raw_files
        .into_iter()
        .map(|f| {
            let file_type = match f.mime_type.as_str() {
                "application/vnd.google-apps.folder" => "folder",
                "application/vnd.google-apps.document" => "doc",
                "application/vnd.google-apps.spreadsheet" => "sheet",
                "application/vnd.google-apps.presentation" => "slide",
                "application/pdf" => "pdf",
                _ => "file",
            }
            .to_string();

            let parsed_dt = f
                .modified_time
                .as_deref()
                .and_then(|raw| DateTime::parse_from_rfc3339(raw).ok());

            let ts_unix = parsed_dt.map(|dt| dt.timestamp()).unwrap_or(0);
            let modified_label = parsed_dt
                .map(|dt| format_relative_minutes((now - dt.with_timezone(&Utc)).num_minutes()))
                .unwrap_or_else(|| "Recente".to_string());

            let effective_drive_id = f
                .drive_id
                .or(f.team_drive_id)
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());

            let is_shared_drive = effective_drive_id.is_some();
            let shared_drive_name = effective_drive_id
                .as_ref()
                .and_then(|did| shared_drives_map.get(did).cloned());

            let modified_by = f
                .last_modifying_user
                .and_then(|u| u.display_name)
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());

            (
                ts_unix,
                DriveFileItem {
                    id: f.id,
                    name: f.name,
                    file_type,
                    modified_label,
                    modified_by,
                    web_view_link: f.web_view_link,
                    is_shared_drive,
                    shared_drive_id: effective_drive_id,
                    shared_drive_name,
                },
            )
        })
        .collect()
}

async fn query_drive_endpoint(
    client: &reqwest::Client,
    access_token: &str,
    params: &[(&str, &str)],
) -> Result<Vec<RawDriveFile>, String> {
    let resp = client
        .get(DRIVE_FILES_URL)
        .bearer_auth(access_token)
        .query(params)
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !resp.status().is_success() {
        return Err(format!("Drive API HTTP {}", resp.status()));
    }

    let data: DriveListResponse = resp.json().await.map_err(|e| e.to_string())?;
    Ok(data.files.unwrap_or_default())
}

async fn fetch_drive_files(
    client: &reqwest::Client,
    access_token: &str,
    filter: &StoredDriveFilter,
) -> Result<(Vec<DriveFileItem>, Vec<SharedDriveItem>), String> {
    let shared_drives_list = fetch_shared_drives_list(client, access_token).await;
    let shared_drives_map: HashMap<String, String> = shared_drives_list
        .iter()
        .map(|d| (d.id.clone(), d.name.clone()))
        .collect();

    let include_shared = filter.include_shared_drives.unwrap_or(true);
    let selected_ids = filter.enabled_shared_drive_ids.as_ref();

    let fields_str =
        "files(id,name,mimeType,modifiedTime,webViewLink,driveId,lastModifyingUser(displayName))";

    let raw_collected: Vec<RawDriveFile> = if !include_shared
        || matches!(selected_ids, Some(ids) if ids.is_empty())
    {
        // Solo "Il mio Drive"
        query_drive_endpoint(
            client,
            access_token,
            &[
                ("pageSize", "20"),
                ("orderBy", "modifiedTime desc"),
                ("q", "trashed = false"),
                ("corpora", "user"),
                ("fields", fields_str),
            ],
        )
        .await?
    } else if let Some(ids) = selected_ids.filter(|ids| ids.len() <= 5) {
        // Interrogazione mirata: "Il mio Drive" + i singoli Drive condivisi selezionati
        let mut merged = query_drive_endpoint(
            client,
            access_token,
            &[
                ("pageSize", "15"),
                ("orderBy", "modifiedTime desc"),
                ("q", "trashed = false"),
                ("corpora", "user"),
                ("fields", fields_str),
            ],
        )
        .await
        .unwrap_or_default();
        for did in ids {
            if let Ok(mut d_files) = query_drive_endpoint(
                client,
                access_token,
                &[
                    ("pageSize", "15"),
                    ("orderBy", "modifiedTime desc"),
                    ("q", "trashed = false"),
                    ("includeItemsFromAllDrives", "true"),
                    ("supportsAllDrives", "true"),
                    ("corpora", "drive"),
                    ("driveId", did.as_str()),
                    ("fields", fields_str),
                ],
            )
            .await
            {
                merged.append(&mut d_files);
            }
        }
        merged
    } else {
        // Tutti i Drive condivisi abilitati
        query_drive_endpoint(
            client,
            access_token,
            &[
                ("pageSize", "35"),
                ("orderBy", "modifiedTime desc"),
                ("q", "trashed = false"),
                ("includeItemsFromAllDrives", "true"),
                ("supportsAllDrives", "true"),
                ("corpora", "allDrives"),
                ("fields", fields_str),
            ],
        )
        .await?
    };

    let now = Utc::now();
    let mut mapped = map_raw_drive_files(raw_collected, &shared_drives_map, now);
    mapped.sort_by_key(|a| std::cmp::Reverse(a.0));

    let mut seen_ids = std::collections::HashSet::new();
    let mut files = Vec::new();
    for (_, item) in mapped {
        if !seen_ids.insert(item.id.clone()) {
            continue;
        }
        if item.is_shared_drive {
            if !include_shared {
                continue;
            }
            if let Some(allowed_ids) = selected_ids {
                let allowed = item
                    .shared_drive_id
                    .as_ref()
                    .map(|did| allowed_ids.iter().any(|a| a == did))
                    .unwrap_or(false);
                if !allowed {
                    continue;
                }
            }
        }
        files.push(item);
        if files.len() >= 25 {
            break;
        }
    }

    Ok((files, shared_drives_list))
}

fn format_relative_minutes(mins: i64) -> String {
    if mins < 1 {
        "Adesso".to_string()
    } else if mins < 60 {
        format!("{mins}m")
    } else if mins < 24 * 60 {
        format!("{}h", mins / 60)
    } else {
        format!("{}g", mins / (24 * 60))
    }
}

pub fn open_external_url(url: &str) {
    let wide_url = HSTRING::from(url);
    unsafe {
        ShellExecuteW(None, w!("open"), &wide_url, None, None, SW_SHOWNORMAL);
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateCalendarEventInput {
    pub title: String,
    pub date_iso: String,
    pub start_time: Option<String>,
    pub duration_minutes: u32,
    pub is_all_day: bool,
    pub add_google_meet: bool,
}

#[tauri::command]
pub async fn create_google_calendar_event(
    input: CreateCalendarEventInput,
    app: AppHandle,
    state: State<'_, GoogleState>,
) -> Result<CalendarEventItem, String> {
    let CreateCalendarEventInput {
        title,
        date_iso,
        start_time,
        duration_minutes,
        is_all_day,
        add_google_meet,
    } = input;
    let clean_title = title.trim().to_string();
    if clean_title.is_empty() {
        return Err("Inserisci il titolo dell'evento.".to_string());
    }

    let mut tok = state
        .tokens
        .lock()
        .unwrap()
        .clone()
        .ok_or_else(|| "Account Google non collegato.".to_string())?;

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(12))
        .build()
        .map_err(|e| e.to_string())?;

    let access_token = ensure_valid_token(
        &client,
        &mut tok,
        &state.token_path,
        &state.creds_path,
        &state.tokens,
    )
    .await?;

    let parsed_date = NaiveDate::parse_from_str(date_iso.trim(), "%Y-%m-%d")
        .map_err(|_| "Data non valida (formato richiesto YYYY-MM-DD).".to_string())?;

    let (start_obj, end_obj, end_date_iso_out, time_range_out) = if is_all_day {
        let next_day = parsed_date
            .succ_opt()
            .unwrap_or(parsed_date);
        let start_str = parsed_date.format("%Y-%m-%d").to_string();
        let end_str = next_day.format("%Y-%m-%d").to_string();
        (
            serde_json::json!({ "date": start_str }),
            serde_json::json!({ "date": end_str }),
            start_str,
            "Tutto il giorno".to_string(),
        )
    } else {
        let raw_time = start_time
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("09:00");
        let parsed_time = NaiveTime::parse_from_str(raw_time, "%H:%M")
            .or_else(|_| NaiveTime::parse_from_str(raw_time, "%H:%M:%S"))
            .map_err(|_| "Ora di inizio non valida (es. 14:30).".to_string())?;

        let naive_start = NaiveDateTime::new(parsed_date, parsed_time);
        let local_start = Local
            .from_local_datetime(&naive_start)
            .earliest()
            .ok_or_else(|| "Impossibile convertire l'orario locale.".to_string())?;

        let dur_mins = duration_minutes.clamp(15, 24 * 60) as i64;
        let local_end = local_start + chrono::Duration::minutes(dur_mins);

        let range_label = format!(
            "{} - {}",
            local_start.format("%H:%M"),
            local_end.format("%H:%M")
        );
        let end_iso = local_end.date_naive().format("%Y-%m-%d").to_string();

        (
            serde_json::json!({ "dateTime": local_start.to_rfc3339() }),
            serde_json::json!({ "dateTime": local_end.to_rfc3339() }),
            end_iso,
            range_label,
        )
    };

    let mut body = serde_json::json!({
        "summary": clean_title,
        "start": start_obj,
        "end": end_obj,
    });

    if add_google_meet {
        let req_id: String = rand::thread_rng()
            .sample_iter(&Alphanumeric)
            .take(20)
            .map(char::from)
            .collect();
        body["conferenceData"] = serde_json::json!({
            "createRequest": {
                "requestId": req_id,
                "conferenceSolutionKey": {
                    "type": "hangoutsMeet"
                }
            }
        });
    }

    let mut req_builder = client
        .post(CALENDAR_EVENTS_URL)
        .bearer_auth(&access_token)
        .json(&body);

    if add_google_meet {
        req_builder = req_builder.query(&[("conferenceDataVersion", "1")]);
    }

    let resp = req_builder.send().await.map_err(|e| e.to_string())?;
    let status = resp.status();

    if !status.is_success() {
        let err_body = resp.text().await.unwrap_or_default();
        if status.as_u16() == 403 {
            let mut guard = state.payload.lock().unwrap();
            guard.can_write_calendar = false;
            let _ = app.emit("google:update", &*guard);
            return Err(
                "Permessi di scrittura calendario mancanti: ricollega l'account Google per abilitare la creazione eventi."
                    .to_string(),
            );
        }
        return Err(format!("Errore creazione evento ({status}): {err_body}"));
    }

    let created_raw: RawCalendarEvent = resp.json().await.map_err(|e| e.to_string())?;
    let created_item = CalendarEventItem {
        id: created_raw.id,
        title: created_raw.summary.unwrap_or(clean_title),
        date_iso: parsed_date.format("%Y-%m-%d").to_string(),
        end_date_iso: end_date_iso_out,
        time_range: time_range_out,
        starts_in_minutes: None,
        is_all_day,
        is_past: false,
        meet_link: created_raw.hangout_link,
        html_link: created_raw.html_link,
    };

    {
        let mut guard = state.payload.lock().unwrap();
        guard.can_write_calendar = true;
        guard.last_error = None;
        if !guard.events.iter().any(|e| e.id == created_item.id) {
            guard.events.push(created_item.clone());
            guard.events.sort_by(|a, b| {
                a.date_iso
                    .cmp(&b.date_iso)
                    .then_with(|| a.time_range.cmp(&b.time_range))
            });
        }
        let _ = app.emit("google:update", &*guard);
    }

    state.refresh_notify.notify_one();
    Ok(created_item)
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
    let clean_id = clean_credential(&client_id);
    if clean_id.is_empty() {
        return Err("Il Client ID non può essere vuoto.".to_string());
    }
    if !clean_id.ends_with(".apps.googleusercontent.com") {
        return Err(
            "Client ID non valido: deve terminare con .apps.googleusercontent.com".to_string(),
        );
    }

    let prev_client_id = resolve_oauth_credentials(&state.creds_path)
        .ok()
        .map(|(id, _)| id);
    let client_id_changed = prev_client_id
        .as_deref()
        .map(|old| old != clean_id.as_str())
        .unwrap_or(false);

    let clean_secret = client_secret
        .map(|s| clean_credential(&s))
        .filter(|s| !s.is_empty());

    let stored = StoredClientCredentials {
        client_id: clean_id.clone(),
        client_secret: clean_secret,
    };

    let json = serde_json::to_string_pretty(&stored).map_err(|e| e.to_string())?;
    fs::write(&state.creds_path, json)
        .map_err(|e| format!("Errore salvataggio credenziali: {e}"))?;

    // Se è stato inserito un Client ID diverso, rimuove il vecchio token/cache così non resta agganciato al progetto precedente
    if client_id_changed {
        *state.tokens.lock().unwrap() = None;
        let _ = fs::remove_file(&state.token_path);
        let _ = fs::remove_file(&state.contacts_path);
        state.contacts_dirty.store(false, Ordering::SeqCst);
        let mut guard = state.payload.lock().unwrap();
        *guard = GoogleWorkspacePayload {
            has_client_credentials: true,
            configured_client_id_preview: Some(preview_client_id(&clean_id)),
            ..Default::default()
        };
        let _ = app.emit("google:update", &*guard);
        drop(guard);

        let mut cg = state.contacts.lock().unwrap();
        *cg = GoogleContactsPayload {
            authenticated: false,
            has_contacts_access: true,
            contacts_error: None,
            last_sync_unix: 0,
            items: Vec::new(),
        };
        let _ = app.emit("google:contacts-update", &*cg);
    } else {
        let mut guard = state.payload.lock().unwrap();
        guard.has_client_credentials = true;
        guard.configured_client_id_preview = Some(preview_client_id(&clean_id));
        guard.last_error = None;
        let _ = app.emit("google:update", &*guard);
    }
    Ok(())
}

#[tauri::command]
pub fn refresh_google(state: State<'_, GoogleState>) {
    state.refresh_notify.notify_one();
}

#[tauri::command]
pub fn get_google_contacts_state(state: State<'_, GoogleState>) -> GoogleContactsPayload {
    state.contacts.lock().unwrap().clone()
}

fn set_contacts_missing_auth(
    contacts: &Arc<Mutex<GoogleContactsPayload>>,
) -> GoogleContactsPayload {
    let mut cg = contacts.lock().unwrap();
    *cg = GoogleContactsPayload {
        authenticated: false,
        has_contacts_access: true,
        contacts_error: None,
        last_sync_unix: 0,
        items: Vec::new(),
    };
    cg.clone()
}

fn set_contacts_error_state(
    contacts: &Arc<Mutex<GoogleContactsPayload>>,
    needs_reauth: bool,
    msg: String,
) -> GoogleContactsPayload {
    let mut cg = contacts.lock().unwrap();
    cg.authenticated = true;
    cg.has_contacts_access = !needs_reauth;
    cg.contacts_error = Some(msg);
    cg.clone()
}

#[tauri::command]
pub async fn refresh_google_contacts(
    app: AppHandle,
    state: State<'_, GoogleState>,
) -> Result<GoogleContactsPayload, String> {
    let Some(mut tok) = read_tokens_snapshot(&state.tokens) else {
        let empty = set_contacts_missing_auth(&state.contacts);
        let _ = app.emit("google:contacts-update", &empty);
        return Ok(empty);
    };

    if !token_grants_contacts_scope(tok.granted_scopes.as_deref()) {
        let payload = set_contacts_error_state(
            &state.contacts,
            true,
            "Permesso Contatti non concesso nell'accesso Google: premi Ricollega e spunta la casella Contatti."
                .to_string(),
        );
        let _ = app.emit("google:contacts-update", &payload);
        return Ok(payload);
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(12))
        .build()
        .map_err(|e| e.to_string())?;

    let access_token = match ensure_valid_token(
        &client,
        &mut tok,
        &state.token_path,
        &state.creds_path,
        &state.tokens,
    )
    .await
    {
        Ok(t) => t,
        Err(err) => {
            let payload = set_contacts_error_state(&state.contacts, true, err);
            let _ = app.emit("google:contacts-update", &payload);
            return Ok(payload);
        }
    };

    state.contacts_dirty.store(false, Ordering::SeqCst);
    let project_hint = resolve_oauth_credentials(&state.creds_path)
        .ok()
        .and_then(|(id, _)| extract_project_number_from_client_id(&id));

    let fetched = fetch_google_contacts(&client, &access_token, project_hint.as_deref()).await;
    if let Some(updated) = apply_contacts_update(&state.contacts, &state.contacts_path, fetched) {
        let _ = app.emit("google:contacts-update", &updated);
        return Ok(updated);
    }
    Ok(state.contacts.lock().unwrap().clone())
}

fn extract_project_number_from_client_id(client_id: &str) -> Option<String> {
    let prefix = client_id.trim().split('-').next()?;
    if prefix.len() >= 6 && prefix.chars().all(|c| c.is_ascii_digit()) {
        Some(prefix.to_string())
    } else {
        None
    }
}

struct ParsedGoogleApiError {
    reason: Option<String>,
    consumer_project: Option<String>,
    message: Option<String>,
}

fn parse_google_api_error(body: &str) -> ParsedGoogleApiError {
    let Ok(val) = serde_json::from_str::<serde_json::Value>(body) else {
        return ParsedGoogleApiError {
            reason: None,
            consumer_project: None,
            message: None,
        };
    };

    let err_obj = val.get("error");
    let message = err_obj
        .and_then(|e| e.get("message"))
        .and_then(|m| m.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let mut reason: Option<String> = None;
    let mut consumer_project: Option<String> = None;

    if let Some(details) = err_obj.and_then(|e| e.get("details")).and_then(|d| d.as_array()) {
        for detail in details {
            if reason.is_none() {
                if let Some(r) = detail.get("reason").and_then(|v| v.as_str()) {
                    if !r.trim().is_empty() {
                        reason = Some(r.trim().to_string());
                    }
                }
            }
            if consumer_project.is_none() {
                if let Some(c) = detail
                    .get("metadata")
                    .and_then(|m| m.get("consumer"))
                    .and_then(|v| v.as_str())
                {
                    let trimmed = c.trim().strip_prefix("projects/").unwrap_or(c.trim());
                    if !trimmed.is_empty() {
                        consumer_project = Some(trimmed.to_string());
                    }
                }
            }
        }
    }

    if reason.is_none() {
        reason = err_obj
            .and_then(|e| e.get("errors"))
            .and_then(|arr| arr.as_array())
            .and_then(|arr| arr.first())
            .and_then(|first| first.get("reason"))
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
    }

    ParsedGoogleApiError {
        reason,
        consumer_project,
        message,
    }
}

/// Ritorna Ok(items) oppure Err((scope_missing, messaggio_italiano))
async fn fetch_google_contacts(
    client: &reqwest::Client,
    access_token: &str,
    configured_project_num: Option<&str>,
) -> Result<Vec<GoogleContactItem>, (bool, String)> {
    let mut collected: Vec<GoogleContactItem> = Vec::new();
    let mut page_token: Option<String> = None;

    for _page in 0..2 {
        let mut req = client
            .get(PEOPLE_CONNECTIONS_URL)
            .bearer_auth(access_token)
            .query(&[
                ("personFields", "names,emailAddresses,phoneNumbers,photos,memberships"),
                ("pageSize", "1000"),
                ("sortOrder", "FIRST_NAME_ASCENDING"),
            ]);
        if let Some(ref pt) = page_token {
            req = req.query(&[("pageToken", pt.as_str())]);
        }

        let resp = req
            .send()
            .await
            .map_err(|e| (false, format!("Errore connessione Google Contacts: {e}")))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            let low = body.to_lowercase();
            if status.as_u16() == 401 {
                return Err((true, "Sessione scaduta: ricollega l'account Google.".to_string()));
            }
            if status.as_u16() == 403 {
                let parsed_err = parse_google_api_error(&body);
                let reason_up = parsed_err
                    .reason
                    .as_deref()
                    .unwrap_or("")
                    .to_ascii_uppercase();

                if reason_up == "ACCESS_TOKEN_SCOPE_INSUFFICIENT"
                    || reason_up == "INSUFFICIENTPERMISSIONS"
                    || low.contains("insufficient authentication scopes")
                {
                    return Err((
                        true,
                        "Permesso Contatti mancante: ricollega l'account Google per abilitarlo."
                            .to_string(),
                    ));
                }

                let is_service_disabled = reason_up == "SERVICE_DISABLED"
                    || reason_up == "ACCESSNOTCONFIGURED"
                    || low.contains("people api has not been used")
                    || low.contains("people.googleapis.com");

                if is_service_disabled
                    && (reason_up == "SERVICE_DISABLED"
                        || reason_up == "ACCESSNOTCONFIGURED"
                        || low.contains("has not been used in project")
                        || low.contains("is disabled"))
                {
                    let err_proj = parsed_err.consumer_project.as_deref();
                    let detail = match (err_proj, configured_project_num) {
                        (Some(ep), Some(cp)) if ep != cp => format!(
                            "Google People API non attiva sul progetto del token ({ep}); l'app ha configurato il progetto {cp}. Ricollega l'account Google."
                        ),
                        (Some(ep), _) => format!(
                            "Google People API non attiva (o in propagazione) sul progetto {ep}. Verifica il progetto selezionato in Google Cloud Console e premi ↻."
                        ),
                        _ => format!(
                            "Google People API non attiva (HTTP 403 · {}). Verifica il progetto associato al Client ID e riprova.",
                            parsed_err.reason.as_deref().unwrap_or("SERVICE_DISABLED")
                        ),
                    };
                    return Err((false, detail));
                }

                // Altri 403: mostra il motivo reale restituito da Google invece di un falso positivo generico
                let real_reason = parsed_err.reason.as_deref().unwrap_or("PERMISSION_DENIED");
                let real_msg = parsed_err
                    .message
                    .as_deref()
                    .map(|m| m.chars().take(160).collect::<String>())
                    .unwrap_or_else(|| "Accesso negato da Google.".to_string());
                return Err((
                    false,
                    format!("Google Contacts HTTP 403 ({real_reason}): {real_msg}"),
                ));
            }
            let parsed_err = parse_google_api_error(&body);
            let extra = parsed_err
                .message
                .as_deref()
                .map(|m| format!(": {}", m.chars().take(120).collect::<String>()))
                .unwrap_or_default();
            return Err((
                false,
                format!("Impossibile scaricare Google Contacts (HTTP {status}){extra}"),
            ));
        }

        let parsed: PeopleConnectionsResponse = resp
            .json()
            .await
            .map_err(|e| (false, format!("Errore lettura contatti Google: {e}")))?;

        if let Some(connections) = parsed.connections {
            for person in connections {
                let resource_name = person.resource_name.unwrap_or_default();
                if resource_name.is_empty() {
                    continue;
                }

                let email = person
                    .email_addresses
                    .as_ref()
                    .and_then(|list| list.iter().find_map(|e| e.value.as_deref()))
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string);

                let phone = person
                    .phone_numbers
                    .as_ref()
                    .and_then(|list| {
                        list.iter().find_map(|p| {
                            p.canonical_form
                                .as_deref()
                                .filter(|s| !s.trim().is_empty())
                                .or(p.value.as_deref().filter(|s| !s.trim().is_empty()))
                        })
                    })
                    .map(|s| s.trim().to_string());

                let display_name = person
                    .names
                    .as_ref()
                    .and_then(|list| {
                        list.iter().find_map(|n| {
                            if let Some(dn) = n
                                .display_name
                                .as_deref()
                                .map(str::trim)
                                .filter(|s| !s.is_empty())
                            {
                                return Some(dn.to_string());
                            }
                            let joined = [
                                n.given_name.as_deref().unwrap_or("").trim(),
                                n.family_name.as_deref().unwrap_or("").trim(),
                            ]
                            .into_iter()
                            .filter(|s| !s.is_empty())
                            .collect::<Vec<_>>()
                            .join(" ");
                            if joined.is_empty() {
                                None
                            } else {
                                Some(joined)
                            }
                        })
                    })
                    .or_else(|| email.clone())
                    .or_else(|| phone.clone());

                let Some(name) = display_name else {
                    continue;
                };

                let photo_url = person
                    .photos
                    .as_ref()
                    .and_then(|list| {
                        list.iter().find_map(|p| {
                            if p.default.unwrap_or(false) {
                                return None;
                            }
                            p.url
                                .as_deref()
                                .map(str::trim)
                                .filter(|u| u.starts_with("https://"))
                                .map(ToString::to_string)
                        })
                    });

                let is_starred = person
                    .memberships
                    .as_ref()
                    .map(|list| {
                        list.iter().any(|m| {
                            m.contact_group_membership
                                .as_ref()
                                .map(|g| {
                                    g.contact_group_id
                                        .as_deref()
                                        .map(|id| id.eq_ignore_ascii_case("starred"))
                                        .unwrap_or(false)
                                        || g.contact_group_resource_name
                                            .as_deref()
                                            .map(|rn| rn.eq_ignore_ascii_case("contactGroups/starred"))
                                            .unwrap_or(false)
                                })
                                .unwrap_or(false)
                        })
                    })
                    .unwrap_or(false);

                collected.push(GoogleContactItem {
                    resource_name,
                    display_name: name,
                    email,
                    phone,
                    photo_url,
                    is_starred,
                });

                if collected.len() >= 2000 {
                    break;
                }
            }
        }

        if collected.len() >= 2000 {
            break;
        }
        page_token = parsed.next_page_token.filter(|s| !s.trim().is_empty());
        if page_token.is_none() {
            break;
        }
    }

    collected.sort_by(|a, b| {
        b.is_starred
            .cmp(&a.is_starred)
            .then_with(|| a.display_name.to_lowercase().cmp(&b.display_name.to_lowercase()))
    });

    Ok(collected)
}

#[tauri::command]
pub fn set_google_shared_drive_filter(
    include_shared_drives: bool,
    enabled_shared_drive_ids: Option<Vec<String>>,
    state: State<'_, GoogleState>,
) {
    let next_filter = StoredDriveFilter {
        include_shared_drives: Some(include_shared_drives),
        enabled_shared_drive_ids,
    };
    if let Ok(json) = serde_json::to_string_pretty(&next_filter) {
        let _ = fs::write(&state.filter_path, json);
    }
    *state.drive_filter.lock().unwrap() = next_filter;
    state.refresh_notify.notify_one();
}

#[tauri::command]
pub fn open_browser_url(url: String) {
    if url.starts_with("https://") || url.starts_with("http://") {
        open_external_url(&url);
    }
}

#[tauri::command]
pub fn google_logout(app: AppHandle, state: State<'_, GoogleState>) {
    *state.tokens.lock().unwrap() = None;
    let _ = fs::remove_file(&state.token_path);
    let _ = fs::remove_file(&state.contacts_path);
    state.contacts_dirty.store(false, Ordering::SeqCst);

    let creds_preview = resolve_oauth_credentials(&state.creds_path)
        .ok()
        .map(|(id, _)| preview_client_id(&id));

    let mut guard = state.payload.lock().unwrap();
    *guard = GoogleWorkspacePayload {
        has_client_credentials: creds_preview.is_some(),
        configured_client_id_preview: creds_preview,
        ..Default::default()
    };
    let _ = app.emit("google:update", &*guard);

    let mut cg = state.contacts.lock().unwrap();
    *cg = GoogleContactsPayload {
        authenticated: false,
        has_contacts_access: true,
        contacts_error: None,
        last_sync_unix: 0,
        items: Vec::new(),
    };
    let _ = app.emit("google:contacts-update", &*cg);
}

#[tauri::command]
pub async fn start_google_oauth(
    app: AppHandle,
    state: State<'_, GoogleState>,
) -> Result<(), String> {
    let (client_id, client_secret) = resolve_oauth_credentials(&state.creds_path)?;

    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("Impossibile aprire socket OAuth locale: {e}"))?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let redirect_uri = format!("http://127.0.0.1:{port}");

    let code_verifier: String = rand::thread_rng()
        .sample_iter(&Alphanumeric)
        .take(64)
        .map(char::from)
        .collect();

    let mut hasher = Sha256::new();
    hasher.update(code_verifier.as_bytes());
    let code_challenge = URL_SAFE_NO_PAD.encode(hasher.finalize());

    let oauth_state: String = rand::thread_rng()
        .sample_iter(&Alphanumeric)
        .take(24)
        .map(char::from)
        .collect();

    let scopes = [
        "https://www.googleapis.com/auth/calendar.events",
        "https://www.googleapis.com/auth/drive.metadata.readonly",
        "https://www.googleapis.com/auth/contacts.readonly",
        "https://www.googleapis.com/auth/userinfo.email",
        "https://www.googleapis.com/auth/userinfo.profile",
    ]
    .join(" ");

    let mut auth_url = Url::parse(GOOGLE_AUTH_URL).map_err(|e| e.to_string())?;
    auth_url
        .query_pairs_mut()
        .append_pair("client_id", &client_id)
        .append_pair("redirect_uri", &redirect_uri)
        .append_pair("response_type", "code")
        .append_pair("scope", &scopes)
        .append_pair("code_challenge", &code_challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", &oauth_state)
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent");

    {
        let mut guard = state.payload.lock().unwrap();
        guard.auth_in_progress = true;
        guard.last_error = None;
        let _ = app.emit("google:update", &*guard);
    }

    open_external_url(auth_url.as_str());

    let tokens_arc = state.tokens.clone();
    let payload_arc = state.payload.clone();
    let token_path = state.token_path.clone();
    let creds_path = state.creds_path.clone();
    let contacts_path = state.contacts_path.clone();
    let contacts_arc = state.contacts.clone();
    let contacts_dirty_arc = state.contacts_dirty.clone();
    let refresh_notify = state.refresh_notify.clone();

    tauri::async_runtime::spawn(async move {
        let result = handle_oauth_callback(
            listener,
            &client_id,
            client_secret.as_deref(),
            &redirect_uri,
            &code_verifier,
            &oauth_state,
        )
        .await;

        match result {
            Ok(stored) => {
                if let Ok(json) = serde_json::to_string_pretty(&stored) {
                    let _ = fs::write(&token_path, json);
                }
                let has_contacts_scope =
                    token_grants_contacts_scope(stored.granted_scopes.as_deref());
                let access_token_now = stored.access_token.clone();

                let ws_snapshot = {
                    *tokens_arc.lock().unwrap() = Some(stored.clone());
                    let mut guard = payload_arc.lock().unwrap();
                    guard.authenticated = true;
                    guard.can_write_calendar = true;
                    guard.auth_in_progress = false;
                    guard.email = stored.email.clone();
                    guard.picture_url = stored.picture_url.clone();
                    guard.display_name = stored.display_name.clone();
                    guard.last_error = None;
                    guard.clone()
                };
                let _ = app.emit("google:update", &ws_snapshot);

                if !has_contacts_scope {
                    let c_err = set_contacts_error_state(
                        &contacts_arc,
                        true,
                        "Permesso Contatti non concesso nell'accesso Google: premi Ricollega e spunta la casella Contatti."
                            .to_string(),
                    );
                    let _ = app.emit("google:contacts-update", &c_err);
                    contacts_dirty_arc.store(false, Ordering::SeqCst);
                } else {
                    let c_init = {
                        let mut cg = contacts_arc.lock().unwrap();
                        cg.authenticated = true;
                        cg.has_contacts_access = true;
                        cg.contacts_error = None;
                        cg.clone()
                    };
                    let _ = app.emit("google:contacts-update", &c_init);
                    contacts_dirty_arc.store(false, Ordering::SeqCst);

                    // Carica subito i contatti anche se la barra principale è in modalità Ultra-compatta
                    let http_client = reqwest::Client::builder()
                        .timeout(Duration::from_secs(12))
                        .build()
                        .unwrap_or_else(|_| reqwest::Client::new());
                    let project_hint = resolve_oauth_credentials(&creds_path)
                        .ok()
                        .and_then(|(id, _)| extract_project_number_from_client_id(&id));
                    let fetched = fetch_google_contacts(
                        &http_client,
                        &access_token_now,
                        project_hint.as_deref(),
                    )
                    .await;
                    if let Some(updated_contacts) =
                        apply_contacts_update(&contacts_arc, &contacts_path, fetched)
                    {
                        let _ = app.emit("google:contacts-update", &updated_contacts);
                    }
                }
                refresh_notify.notify_one();
            }
            Err(err) => {
                let mut guard = payload_arc.lock().unwrap();
                guard.auth_in_progress = false;
                guard.last_error = Some(err);
                let _ = app.emit("google:update", &*guard);
            }
        }
    });

    Ok(())
}

async fn handle_oauth_callback(
    listener: TcpListener,
    client_id: &str,
    client_secret: Option<&str>,
    redirect_uri: &str,
    code_verifier: &str,
    expected_state: &str,
) -> Result<StoredTokens, String> {
    let (mut socket, _) = tokio::time::timeout(Duration::from_secs(180), listener.accept())
        .await
        .map_err(|_| "Timeout autenticazione Google (3 minuti)".to_string())?
        .map_err(|e| e.to_string())?;

    let mut buf = [0u8; 4096];
    let n = socket.read(&mut buf).await.map_err(|e| e.to_string())?;
    let request_raw = String::from_utf8_lossy(&buf[..n]);

    let first_line = request_raw.lines().next().unwrap_or_default();
    let path = first_line.split_whitespace().nth(1).unwrap_or("/");
    let parsed_url =
        Url::parse(&format!("http://127.0.0.1{path}")).map_err(|e| e.to_string())?;

    let mut code: Option<String> = None;
    let mut returned_state: Option<String> = None;
    let mut auth_error: Option<String> = None;

    for (k, v) in parsed_url.query_pairs() {
        match k.as_ref() {
            "code" => code = Some(v.into_owned()),
            "state" => returned_state = Some(v.into_owned()),
            "error" => auth_error = Some(v.into_owned()),
            _ => {}
        }
    }

    let html_body = if auth_error.is_none() && code.is_some() {
        "<html><body style='font-family:system-ui;background:#09090b;color:#fafafa;display:flex;align-items:center;justify-content:center;height:100vh;margin:0'><div style='text-align:center'><h2>Account Google collegato</h2><p style='opacity:.7'>Puoi chiudere questa scheda e tornare alla Dynamic Island.</p></div></body></html>"
    } else {
        "<html><body style='font-family:system-ui;background:#09090b;color:#fca5a5;display:flex;align-items:center;justify-content:center;height:100vh;margin:0'><div style='text-align:center'><h2>Autenticazione non riuscita</h2><p style='opacity:.7'>Torna all'app e riprova.</p></div></body></html>"
    };

    let http_response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        html_body.len(),
        html_body
    );
    let _ = socket.write_all(http_response.as_bytes()).await;
    let _ = socket.flush().await;

    if let Some(err) = auth_error {
        return Err(format!("Accesso negato da Google: {err}"));
    }

    if returned_state.as_deref() != Some(expected_state) {
        return Err("Verifica di sicurezza OAuth (state) non valida".to_string());
    }

    let auth_code = code.ok_or_else(|| "Codice OAuth mancante nella risposta".to_string())?;

    let client = reqwest::Client::new();
    let mut form = vec![
        ("client_id", client_id.to_string()),
        ("code", auth_code),
        ("code_verifier", code_verifier.to_string()),
        ("grant_type", "authorization_code".to_string()),
        ("redirect_uri", redirect_uri.to_string()),
    ];
    if let Some(secret) = client_secret {
        form.push(("client_secret", secret.to_string()));
    }

    let token_resp = client
        .post(GOOGLE_TOKEN_URL)
        .form(&form)
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !token_resp.status().is_success() {
        let body = token_resp.text().await.unwrap_or_default();
        return Err(format!("Scambio token fallito: {body}"));
    }

    let tok_data: TokenEndpointResponse = token_resp.json().await.map_err(|e| e.to_string())?;

    let profile = fetch_google_userinfo(&client, &tok_data.access_token)
        .await
        .unwrap_or_default();

    Ok(StoredTokens {
        access_token: tok_data.access_token,
        refresh_token: tok_data.refresh_token,
        expires_at_unix: Utc::now().timestamp() + tok_data.expires_in,
        email: profile.email,
        picture_url: profile.picture_url,
        display_name: profile.display_name,
        granted_scopes: tok_data.scope.filter(|s| !s.trim().is_empty()),
    })
}
