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
const CALENDAR_LIST_URL: &str = "https://www.googleapis.com/calendar/v3/users/me/calendarList";
const CALENDAR_EVENTS_BASE_URL: &str = "https://www.googleapis.com/calendar/v3/calendars";

fn encode_path_segment(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for b in raw.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            _ => {
                out.push('%');
                out.push_str(&format!("{b:02X}"));
            }
        }
    }
    out
}

fn calendar_events_url(calendar_id: &str) -> String {
    format!(
        "{CALENDAR_EVENTS_BASE_URL}/{}/events",
        encode_path_segment(calendar_id)
    )
}

fn sanitize_calendar_id(raw: Option<&str>) -> String {
    let clean = raw.map(str::trim).filter(|s| !s.is_empty());
    match clean {
        Some(id) if !id.contains("..") => id.to_string(),
        _ => "primary".to_string(),
    }
}
const DRIVE_FILES_URL: &str = "https://www.googleapis.com/drive/v3/files";
const DRIVE_SHARED_DRIVES_URL: &str = "https://www.googleapis.com/drive/v3/drives";
const PEOPLE_CONNECTIONS_URL: &str = "https://people.googleapis.com/v1/people/me/connections";
const GMAIL_INBOX_LABEL_URL: &str = "https://gmail.googleapis.com/gmail/v1/users/me/labels/INBOX";

static GOOGLE_MAIL_LIVE_IN_ULTRA: AtomicBool = AtomicBool::new(false);
static GOOGLE_CAL_LIVE_IN_ULTRA: AtomicBool = AtomicBool::new(false);

pub fn set_google_live_in_ultra(mail: bool, calendar: bool) {
    GOOGLE_MAIL_LIVE_IN_ULTRA.store(mail, Ordering::SeqCst);
    GOOGLE_CAL_LIVE_IN_ULTRA.store(calendar, Ordering::SeqCst);
}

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
    #[serde(default)]
    client_id: Option<String>,
}

#[derive(Debug, Clone, Default)]
struct GoogleUserProfile {
    email: Option<String>,
    picture_url: Option<String>,
    display_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CalendarListItem {
    pub id: String,
    pub summary: String,
    pub background_color: Option<String>,
    pub primary: bool,
    pub access_role: String,
    pub selected: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CalendarEventItem {
    pub id: String,
    pub calendar_id: String,
    pub calendar_name: Option<String>,
    pub calendar_color: Option<String>,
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
    pub configured_project_number: Option<String>,
    pub credentials_source: Option<String>,
    pub credentials_source_label: Option<String>,
    pub has_local_override: bool,
    pub token_project_number: Option<String>,
    pub email: Option<String>,
    pub picture_url: Option<String>,
    pub display_name: Option<String>,
    pub auth_in_progress: bool,
    pub last_error: Option<String>,
    pub events: Vec<CalendarEventItem>,
    pub calendars: Vec<CalendarListItem>,
    pub enabled_calendar_ids: Option<Vec<String>>,
    pub has_calendar_list_access: bool,
    pub recent_files: Vec<DriveFileItem>,
    pub shared_drives: Vec<SharedDriveItem>,
    pub shared_drives_count: usize,
    pub unread_mail_count: u32,
    pub has_gmail_access: bool,
    pub gmail_error: Option<String>,
}

impl Default for GoogleWorkspacePayload {
    fn default() -> Self {
        Self {
            authenticated: false,
            can_write_calendar: true,
            has_client_credentials: false,
            configured_client_id_preview: None,
            configured_project_number: None,
            credentials_source: None,
            credentials_source_label: None,
            has_local_override: false,
            token_project_number: None,
            email: None,
            picture_url: None,
            display_name: None,
            auth_in_progress: false,
            last_error: None,
            events: Vec::new(),
            calendars: Vec::new(),
            enabled_calendar_ids: None,
            has_calendar_list_access: true,
            recent_files: Vec::new(),
            shared_drives: Vec::new(),
            shared_drives_count: 0,
            unread_mail_count: 0,
            has_gmail_access: false,
            gmail_error: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct StoredDriveFilter {
    include_shared_drives: Option<bool>,
    enabled_shared_drive_ids: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct StoredCalendarFilter {
    enabled_calendar_ids: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct GoogleContactItem {
    pub resource_name: String,
    pub display_name: String,
    #[serde(default)]
    pub display_name_last_first: Option<String>,
    #[serde(default)]
    pub given_name: Option<String>,
    #[serde(default)]
    pub family_name: Option<String>,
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
    #[serde(default)]
    pub truncated: bool,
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

fn token_grants_gmail_scope(granted_scopes: Option<&str>) -> bool {
    let Some(scopes) = granted_scopes.map(str::trim).filter(|s| !s.is_empty()) else {
        return false;
    };
    scopes.split_whitespace().any(|s| {
        let low = s.to_ascii_lowercase();
        low.contains("auth/gmail") || low.contains("mail.google.com")
    })
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GmailLabelResponse {
    messages_unread: Option<u32>,
    threads_unread: Option<u32>,
}

enum GmailFetchError {
    ScopeMissing(String),
    Other(String),
}

async fn fetch_gmail_unread_count(
    client: &reqwest::Client,
    access_token: &str,
) -> Result<u32, GmailFetchError> {
    let resp = client
        .get(GMAIL_INBOX_LABEL_URL)
        .bearer_auth(access_token)
        .send()
        .await
        .map_err(|e| GmailFetchError::Other(e.to_string()))?;

    let status = resp.status();
    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        let low = body.to_lowercase();
        if status.as_u16() == 403
            && (low.contains("insufficient")
                || low.contains("scope")
                || low.contains("access_token_scope_insufficient"))
        {
            return Err(GmailFetchError::ScopeMissing(
                "Permesso Gmail non concesso: premi Ricollega nell'account Google e abilita la lettura Gmail."
                    .to_string(),
            ));
        }
        if status.as_u16() == 403
            && (low.contains("gmail api has not been used")
                || low.contains("disabled")
                || low.contains("accessnotconfigured"))
        {
            return Err(GmailFetchError::Other(
                "Gmail API non abilitata nel progetto Google Cloud.".to_string(),
            ));
        }
        return Err(GmailFetchError::Other(format!("Errore Gmail ({status})")));
    }

    let label: GmailLabelResponse = resp
        .json()
        .await
        .map_err(|e| GmailFetchError::Other(e.to_string()))?;
    Ok(label
        .messages_unread
        .or(label.threads_unread)
        .unwrap_or(0))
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
struct UserCalendarsResponse {
    items: Option<Vec<RawUserCalendar>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawUserCalendar {
    id: String,
    summary: Option<String>,
    summary_override: Option<String>,
    background_color: Option<String>,
    primary: Option<bool>,
    access_role: Option<String>,
    selected: Option<bool>,
    deleted: Option<bool>,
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
    display_name_last_first: Option<String>,
    given_name: Option<String>,
    family_name: Option<String>,
}

fn format_contact_last_first(
    dnlf: Option<&str>,
    given: Option<&str>,
    family: Option<&str>,
    display_name: &str,
) -> String {
    if let (Some(raw), Some(fam)) = (
        dnlf.map(str::trim).filter(|s| !s.is_empty()),
        family.map(str::trim).filter(|s| !s.is_empty()),
    ) {
        let prefix = format!("{fam}, ");
        if let Some(rest) = raw.strip_prefix(&prefix) {
            let rest_trim = rest.trim();
            if !rest_trim.is_empty() {
                return format!("{fam} {rest_trim}");
            }
        }
        return raw.to_string();
    }

    let joined = [family.unwrap_or("").trim(), given.unwrap_or("").trim()]
        .into_iter()
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join(" ");
    if !joined.is_empty() {
        return joined;
    }

    dnlf.map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string)
        .unwrap_or_else(|| display_name.to_string())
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

#[derive(Debug, Clone)]
struct ResolvedOAuthCredentials {
    client_id: String,
    client_secret: Option<String>,
    source: &'static str,
    source_label: &'static str,
}

#[derive(Debug, Clone, Default)]
struct CredentialsUiInfo {
    has_client_credentials: bool,
    configured_client_id_preview: Option<String>,
    configured_project_number: Option<String>,
    credentials_source: Option<String>,
    credentials_source_label: Option<String>,
    has_local_override: bool,
}

struct GooglePathsRef<'a> {
    token_path: &'a PathBuf,
    contacts_path: &'a PathBuf,
    creds_path: &'a PathBuf,
}

enum ContactsFetchError {
    ScopeMissing(String),
    ProjectMismatch(String),
    Other(String),
}

enum ContactsSyncOutcome {
    Unchanged,
    Updated(Box<GoogleContactsPayload>),
    ProjectReset(Box<GoogleWorkspacePayload>, Box<GoogleContactsPayload>),
}

fn resolve_oauth_credentials_with_source(
    creds_path: &PathBuf,
) -> Result<ResolvedOAuthCredentials, String> {
    if let Ok(raw_json) = fs::read_to_string(creds_path) {
        if let Ok(saved) = serde_json::from_str::<StoredClientCredentials>(&raw_json) {
            let id = clean_credential(&saved.client_id);
            if !id.is_empty() {
                let secret = saved
                    .client_secret
                    .map(|s| clean_credential(&s))
                    .filter(|s| !s.is_empty());
                return Ok(ResolvedOAuthCredentials {
                    client_id: id,
                    client_secret: secret,
                    source: "local_file",
                    source_label: "File locale (google_client_config.json)",
                });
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
            return Ok(ResolvedOAuthCredentials {
                client_id: id,
                client_secret: secret,
                source: "env",
                source_label: "Variabile d'ambiente (GOOGLE_CLIENT_ID)",
            });
        }
    }

    if let Some(compile_id) = option_env!("GOOGLE_CLIENT_ID") {
        let id = clean_credential(compile_id);
        if !id.is_empty() {
            let secret = option_env!("GOOGLE_CLIENT_SECRET")
                .map(clean_credential)
                .filter(|s| !s.is_empty());
            return Ok(ResolvedOAuthCredentials {
                client_id: id,
                client_secret: secret,
                source: "build_secret",
                source_label: "Build / GitHub Secret",
            });
        }
    }

    Err("Inserisci Client ID e Client Secret di Google Cloud (App desktop).".to_string())
}

fn resolve_oauth_credentials(creds_path: &PathBuf) -> Result<(String, Option<String>), String> {
    let resolved = resolve_oauth_credentials_with_source(creds_path)?;
    Ok((resolved.client_id, resolved.client_secret))
}

fn build_credentials_info(creds_path: &PathBuf) -> CredentialsUiInfo {
    match resolve_oauth_credentials_with_source(creds_path) {
        Ok(creds) => CredentialsUiInfo {
            has_client_credentials: true,
            configured_client_id_preview: Some(preview_client_id(&creds.client_id)),
            configured_project_number: extract_project_number_from_client_id(&creds.client_id),
            credentials_source: Some(creds.source.to_string()),
            credentials_source_label: Some(creds.source_label.to_string()),
            has_local_override: creds.source == "local_file",
        },
        Err(_) => CredentialsUiInfo::default(),
    }
}

fn apply_creds_info_to_payload(payload: &mut GoogleWorkspacePayload, info: CredentialsUiInfo) {
    payload.has_client_credentials = info.has_client_credentials;
    payload.configured_client_id_preview = info.configured_client_id_preview;
    payload.configured_project_number = info.configured_project_number;
    payload.credentials_source = info.credentials_source;
    payload.credentials_source_label = info.credentials_source_label;
    payload.has_local_override = info.has_local_override;
}

fn check_token_matches_credentials(
    tok: &StoredTokens,
    creds_path: &PathBuf,
) -> Result<(), String> {
    let Some(ref saved_cid) = tok.client_id else {
        // Token legacy senza client_id registrato: non azzeriamo alla cieca; verrà verificato da refresh/People API
        return Ok(());
    };

    let Ok(curr) = resolve_oauth_credentials_with_source(creds_path) else {
        return Err(
            "Nessun Client ID Google configurato: token locale azzerato. Inserisci le credenziali per accedere."
                .to_string(),
        );
    };

    let saved_proj = extract_project_number_from_client_id(saved_cid);
    let curr_proj = extract_project_number_from_client_id(&curr.client_id);
    let proj_diff = matches!(
        (saved_proj.as_deref(), curr_proj.as_deref()),
        (Some(sp), Some(cp)) if sp != cp
    );

    if proj_diff || saved_cid != &curr.client_id {
        let old_lbl = saved_proj.as_deref().unwrap_or("precedente");
        let new_lbl = curr_proj.as_deref().unwrap_or("nuovo");
        return Err(format!(
            "Progetto Google cambiato ({old_lbl} → {new_lbl}): token azzerato. Accedi di nuovo."
        ));
    }

    Ok(())
}

fn clear_session_files_and_state(
    tokens: &Arc<Mutex<Option<StoredTokens>>>,
    payload: &Arc<Mutex<GoogleWorkspacePayload>>,
    contacts: &Arc<Mutex<GoogleContactsPayload>>,
    paths: GooglePathsRef<'_>,
    contacts_dirty: &Arc<AtomicBool>,
    notice: Option<String>,
) -> (GoogleWorkspacePayload, GoogleContactsPayload) {
    *tokens.lock().unwrap() = None;
    let _ = fs::remove_file(paths.token_path);
    let _ = fs::remove_file(paths.contacts_path);
    contacts_dirty.store(false, Ordering::SeqCst);

    let creds_info = build_credentials_info(paths.creds_path);
    let ws_snapshot = {
        let mut guard = payload.lock().unwrap();
        let mut next = GoogleWorkspacePayload {
            last_error: notice,
            ..Default::default()
        };
        apply_creds_info_to_payload(&mut next, creds_info);
        *guard = next;
        guard.clone()
    };

    let c_snapshot = {
        let mut cg = contacts.lock().unwrap();
        *cg = GoogleContactsPayload {
            authenticated: false,
            has_contacts_access: true,
            contacts_error: None,
            last_sync_unix: 0,
            items: Vec::new(),
            truncated: false,
        };
        cg.clone()
    };

    (ws_snapshot, c_snapshot)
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

type DriveFilesFetchResult = Result<(Vec<DriveFileItem>, Vec<SharedDriveItem>), String>;
type CalendarFetchResult = Result<(Vec<CalendarEventItem>, Vec<CalendarListItem>, bool), String>;

fn apply_workspace_update(
    payload: &Arc<Mutex<GoogleWorkspacePayload>>,
    profile: GoogleUserProfile,
    token_project_number: Option<String>,
    events_res: Option<CalendarFetchResult>,
    files_res: Option<DriveFilesFetchResult>,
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

    if let Some(Ok((fl, shared_list))) = files_res {
        guard.shared_drives_count = shared_list.len();
        guard.shared_drives = shared_list;
        guard.recent_files = fl;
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

    let creds_info = build_credentials_info(&creds_path);
    let initial_token_proj = initial_tokens
        .as_ref()
        .and_then(|t| t.client_id.as_deref())
        .and_then(extract_project_number_from_client_id);

    let initial_has_gmail = initial_tokens
        .as_ref()
        .map(|t| token_grants_gmail_scope(t.granted_scopes.as_deref()))
        .unwrap_or(false);
    let mut initial_payload = GoogleWorkspacePayload {
        authenticated: initial_tokens.is_some(),
        can_write_calendar: true,
        has_gmail_access: initial_has_gmail,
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
            if paused && !live_mail && !live_cal {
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
                        let cal_filter_snapshot = read_calendar_filter_snapshot(&cal_filter_clone);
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
                            let gm_opt = if live_mail && has_gmail_scope {
                                Some(fetch_gmail_unread_count(&client, &access_token).await)
                            } else {
                                None
                            };
                            (ev_opt, None, gm_opt)
                        } else {
                            let filter_snapshot = read_drive_filter_snapshot(&filter_clone);
                            let (ev, fl) = tokio::join!(
                                fetch_calendar_events(
                                    &client,
                                    &access_token,
                                    &cal_filter_snapshot,
                                ),
                                fetch_drive_files(&client, &access_token, &filter_snapshot)
                            );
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
    if let Some(ref saved_cid) = tokens.client_id {
        if saved_cid != &client_id {
            return Err("Progetto Google cambiato: token azzerato. Accedi di nuovo.".to_string());
        }
    }

    let mut form = vec![
        ("client_id", client_id.clone()),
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
    tokens.client_id = Some(client_id);

    if let Ok(serialized) = serde_json::to_string_pretty(&tokens) {
        let _ = fs::write(token_path, serialized);
    }
    *tokens_arc.lock().unwrap() = Some(tokens.clone());

    Ok(tokens.access_token.clone())
}

fn fallback_primary_calendar() -> CalendarListItem {
    CalendarListItem {
        id: "primary".to_string(),
        summary: "Principale".to_string(),
        background_color: Some("#6366f1".to_string()),
        primary: true,
        access_role: "owner".to_string(),
        selected: true,
    }
}

async fn fetch_user_calendars(
    client: &reqwest::Client,
    access_token: &str,
) -> (Vec<CalendarListItem>, bool) {
    let Ok(resp) = client
        .get(CALENDAR_LIST_URL)
        .bearer_auth(access_token)
        .query(&[("minAccessRole", "reader"), ("maxResults", "50")])
        .send()
        .await
    else {
        return (vec![fallback_primary_calendar()], true);
    };

    let status = resp.status();
    if status.as_u16() == 403 || status.as_u16() == 401 {
        return (vec![fallback_primary_calendar()], false);
    }
    if !status.is_success() {
        return (vec![fallback_primary_calendar()], true);
    }

    let Ok(parsed) = resp.json::<UserCalendarsResponse>().await else {
        return (vec![fallback_primary_calendar()], true);
    };

    let mut list: Vec<CalendarListItem> = parsed
        .items
        .unwrap_or_default()
        .into_iter()
        .filter(|c| !c.deleted.unwrap_or(false))
        .map(|c| {
            let summary = c
                .summary_override
                .or(c.summary)
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| c.id.clone());
            let primary = c.primary.unwrap_or(false);
            CalendarListItem {
                id: c.id,
                summary,
                background_color: c.background_color.filter(|s| !s.trim().is_empty()),
                primary,
                access_role: c.access_role.unwrap_or_else(|| "reader".to_string()),
                selected: c.selected.unwrap_or(primary),
            }
        })
        .collect();

    if list.is_empty() {
        return (vec![fallback_primary_calendar()], true);
    }

    list.sort_by(|a, b| {
        b.primary
            .cmp(&a.primary)
            .then_with(|| a.summary.to_lowercase().cmp(&b.summary.to_lowercase()))
    });

    (list, true)
}

async fn fetch_events_for_single_calendar(
    client: &reqwest::Client,
    access_token: &str,
    cal: &CalendarListItem,
    time_min_utc: &str,
    time_max_utc: &str,
    now_local: DateTime<Local>,
    today_naive: NaiveDate,
    today_iso: &str,
) -> Result<Vec<CalendarEventItem>, String> {
    let url = calendar_events_url(&cal.id);
    let resp = client
        .get(&url)
        .bearer_auth(access_token)
        .query(&[
            ("timeMin", time_min_utc),
            ("timeMax", time_max_utc),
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
                                today_iso.to_string(),
                                today_iso.to_string(),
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
                                today_iso.to_string(),
                                today_iso.to_string(),
                                "Tutto il giorno".to_string(),
                                None,
                                true,
                                false,
                            ),
                        }
                    }
                    _ => (
                        today_iso.to_string(),
                        today_iso.to_string(),
                        "In programma".to_string(),
                        None,
                        false,
                        false,
                    ),
                };

            CalendarEventItem {
                id: ev.id,
                calendar_id: if cal.primary {
                    "primary".to_string()
                } else {
                    cal.id.clone()
                },
                calendar_name: Some(cal.summary.clone()),
                calendar_color: cal.background_color.clone(),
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

async fn fetch_calendar_events(
    client: &reqwest::Client,
    access_token: &str,
    filter: &StoredCalendarFilter,
) -> CalendarFetchResult {
    let now_local = Local::now();
    let today_naive = now_local.date_naive();
    let today_iso = today_naive.format("%Y-%m-%d").to_string();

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

    let (calendars, has_list_access) = fetch_user_calendars(client, access_token).await;

    let active_calendars: Vec<&CalendarListItem> = match filter.enabled_calendar_ids.as_ref() {
        Some(ids) => calendars
            .iter()
            .filter(|c| ids.iter().any(|id| id == &c.id || (c.primary && id == "primary")))
            .collect(),
        None => {
            let sel: Vec<&CalendarListItem> = calendars.iter().filter(|c| c.selected || c.primary).collect();
            if sel.is_empty() {
                calendars.iter().take(1).collect()
            } else {
                sel
            }
        }
    };

    if active_calendars.is_empty() {
        return Ok((Vec::new(), calendars, has_list_access));
    }

    let mut all_events: Vec<CalendarEventItem> = Vec::new();
    let mut first_err: Option<String> = None;
    let mut any_ok = false;

    for cal in active_calendars.into_iter().take(12) {
        match fetch_events_for_single_calendar(
            client,
            access_token,
            cal,
            &time_min_utc,
            &time_max_utc,
            now_local,
            today_naive,
            &today_iso,
        )
        .await
        {
            Ok(mut evs) => {
                any_ok = true;
                all_events.append(&mut evs);
            }
            Err(e) => {
                if first_err.is_none() {
                    first_err = Some(e);
                }
            }
        }
    }

    if !any_ok {
        if let Some(err) = first_err {
            return Err(err);
        }
    }

    all_events.sort_by(|a, b| {
        a.date_iso
            .cmp(&b.date_iso)
            .then_with(|| b.is_all_day.cmp(&a.is_all_day))
            .then_with(|| a.time_range.cmp(&b.time_range))
    });

    Ok((all_events, calendars, has_list_access))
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
) -> DriveFilesFetchResult {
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
    #[serde(default)]
    pub calendar_id: Option<String>,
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
        calendar_id,
        title,
        date_iso,
        start_time,
        duration_minutes,
        is_all_day,
        add_google_meet,
    } = input;
    let target_cal_id = sanitize_calendar_id(calendar_id.as_deref());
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

    if let Err(reason) = check_token_matches_credentials(&tok, &state.creds_path) {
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
            Some(reason.clone()),
        );
        let _ = app.emit("google:update", &ws_snap);
        let _ = app.emit("google:contacts-update", &c_snap);
        return Err(reason);
    }

    let client = crate::http_client::shared_http_client().clone();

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

    let create_url = calendar_events_url(&target_cal_id);
    let mut req_builder = client
        .post(&create_url)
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
    let (cal_name_opt, cal_color_opt) = {
        let g = state.payload.lock().unwrap();
        g.calendars
            .iter()
            .find(|c| c.id == target_cal_id || (c.primary && target_cal_id == "primary"))
            .map(|c| (Some(c.summary.clone()), c.background_color.clone()))
            .unwrap_or((None, None))
    };
    let created_item = CalendarEventItem {
        id: created_raw.id,
        calendar_id: target_cal_id,
        calendar_name: cal_name_opt,
        calendar_color: cal_color_opt,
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

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCalendarEventInput {
    pub event_id: String,
    #[serde(default)]
    pub calendar_id: Option<String>,
    #[serde(default)]
    pub destination_calendar_id: Option<String>,
    pub title: String,
    pub date_iso: String,
    pub start_time: Option<String>,
    pub duration_minutes: u32,
    pub is_all_day: bool,
}

fn canonicalize_calendar_id(raw: &str, calendars: &[CalendarListItem]) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed == "primary" {
        return "primary".to_string();
    }
    if calendars.iter().any(|c| c.primary && c.id == trimmed) {
        return "primary".to_string();
    }
    trimmed.to_string()
}

fn validate_calendar_event_id(raw: &str) -> Result<String, String> {
    let clean = raw.trim();
    if clean.is_empty()
        || clean.contains('/')
        || clean.contains('\\')
        || clean.contains('?')
        || clean.contains('#')
        || clean.contains("..")
    {
        return Err("ID evento Google Calendar non valido.".to_string());
    }
    Ok(clean.to_string())
}

#[tauri::command]
pub async fn update_google_calendar_event(
    input: UpdateCalendarEventInput,
    app: AppHandle,
    state: State<'_, GoogleState>,
) -> Result<CalendarEventItem, String> {
    let UpdateCalendarEventInput {
        event_id,
        calendar_id,
        destination_calendar_id,
        title,
        date_iso,
        start_time,
        duration_minutes,
        is_all_day,
    } = input;
    let clean_id = validate_calendar_event_id(&event_id)?;
    let source_cal_id = sanitize_calendar_id(calendar_id.as_deref());
    let requested_dest_cal_id = destination_calendar_id
        .as_deref()
        .map(|s| sanitize_calendar_id(Some(s)))
        .unwrap_or_else(|| source_cal_id.clone());
    let clean_title = title.trim().to_string();
    if clean_title.is_empty() {
        return Err("Inserisci il titolo dell'evento.".to_string());
    }

    let mut tok = read_tokens_snapshot(&state.tokens)
        .ok_or_else(|| "Account Google non collegato.".to_string())?;

    if let Err(reason) = check_token_matches_credentials(&tok, &state.creds_path) {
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
            Some(reason.clone()),
        );
        let _ = app.emit("google:update", &ws_snap);
        let _ = app.emit("google:contacts-update", &c_snap);
        return Err(reason);
    }

    let client = crate::http_client::shared_http_client().clone();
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
        let next_day = parsed_date.succ_opt().unwrap_or(parsed_date);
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

    let body = serde_json::json!({
        "summary": clean_title,
        "start": start_obj,
        "end": end_obj,
    });
    let url = format!("{}/{clean_id}", calendar_events_url(&source_cal_id));
    let resp = client
        .patch(&url)
        .bearer_auth(&access_token)
        .json(&body)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let status = resp.status();

    if !status.is_success() {
        let err_body = resp.text().await.unwrap_or_default();
        if status.as_u16() == 403 {
            let ws_snap = {
                let mut guard = state.payload.lock().unwrap();
                guard.can_write_calendar = false;
                guard.clone()
            };
            let _ = app.emit("google:update", &ws_snap);
            return Err(
                "Permessi di scrittura calendario mancanti: ricollega l'account Google per abilitare la modifica eventi."
                    .to_string(),
            );
        }
        return Err(format!("Errore modifica evento ({status}): {err_body}"));
    }

    let mut final_raw: RawCalendarEvent = resp.json().await.map_err(|e| e.to_string())?;
    let (src_canon, dst_canon) = {
        let g = state.payload.lock().unwrap();
        (
            canonicalize_calendar_id(&source_cal_id, &g.calendars),
            canonicalize_calendar_id(&requested_dest_cal_id, &g.calendars),
        )
    };

    let mut final_cal_id = src_canon.clone();
    let mut move_error_msg: Option<String> = None;

    if dst_canon != src_canon {
        let move_url = format!(
            "{}/{clean_id}/move",
            calendar_events_url(&source_cal_id)
        );
        match client
            .post(&move_url)
            .bearer_auth(&access_token)
            .query(&[("destination", requested_dest_cal_id.as_str())])
            .header("Content-Length", "0")
            .send()
            .await
        {
            Ok(move_resp) if move_resp.status().is_success() => {
                if let Ok(moved_raw) = move_resp.json::<RawCalendarEvent>().await {
                    final_raw = moved_raw;
                }
                final_cal_id = dst_canon;
            }
            Ok(move_resp) => {
                let st = move_resp.status();
                let body = move_resp.text().await.unwrap_or_default();
                let detail = parse_google_api_error(&body)
                    .message
                    .unwrap_or_else(|| "verifica permessi del calendario di destinazione".to_string());
                move_error_msg = Some(format!(
                    "Contenuto salvato, ma spostamento non riuscito (HTTP {st}): {detail}"
                ));
            }
            Err(e) => {
                move_error_msg = Some(format!(
                    "Contenuto salvato, ma spostamento non riuscito: {e}"
                ));
            }
        }
    }

    let (cal_name_opt, cal_color_opt) = {
        let g = state.payload.lock().unwrap();
        g.calendars
            .iter()
            .find(|c| c.id == final_cal_id || (c.primary && final_cal_id == "primary"))
            .map(|c| (Some(c.summary.clone()), c.background_color.clone()))
            .unwrap_or((None, None))
    };
    let updated_item = CalendarEventItem {
        id: final_raw.id,
        calendar_id: final_cal_id,
        calendar_name: cal_name_opt,
        calendar_color: cal_color_opt,
        title: final_raw.summary.unwrap_or(clean_title),
        date_iso: parsed_date.format("%Y-%m-%d").to_string(),
        end_date_iso: end_date_iso_out,
        time_range: time_range_out,
        starts_in_minutes: None,
        is_all_day,
        is_past: false,
        meet_link: final_raw.hangout_link,
        html_link: final_raw.html_link,
    };

    let ws_snap = {
        let mut guard = state.payload.lock().unwrap();
        guard.can_write_calendar = true;
        guard.last_error = None;
        guard
            .events
            .retain(|e| e.id != clean_id && e.id != updated_item.id);
        guard.events.push(updated_item.clone());
        guard.events.sort_by(|a, b| {
            a.date_iso
                .cmp(&b.date_iso)
                .then_with(|| a.time_range.cmp(&b.time_range))
        });
        guard.clone()
    };
    let _ = app.emit("google:update", &ws_snap);
    state.refresh_notify.notify_one();

    if let Some(err) = move_error_msg {
        return Err(err);
    }
    Ok(updated_item)
}

#[tauri::command]
pub async fn delete_google_calendar_event(
    event_id: String,
    calendar_id: Option<String>,
    app: AppHandle,
    state: State<'_, GoogleState>,
) -> Result<(), String> {
    let clean_id = validate_calendar_event_id(&event_id)?;
    let target_cal_id = sanitize_calendar_id(calendar_id.as_deref());
    let mut tok = read_tokens_snapshot(&state.tokens)
        .ok_or_else(|| "Account Google non collegato.".to_string())?;

    if let Err(reason) = check_token_matches_credentials(&tok, &state.creds_path) {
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
            Some(reason.clone()),
        );
        let _ = app.emit("google:update", &ws_snap);
        let _ = app.emit("google:contacts-update", &c_snap);
        return Err(reason);
    }

    let client = crate::http_client::shared_http_client().clone();
    let access_token = ensure_valid_token(
        &client,
        &mut tok,
        &state.token_path,
        &state.creds_path,
        &state.tokens,
    )
    .await?;

    let url = format!("{}/{clean_id}", calendar_events_url(&target_cal_id));
    let resp = client
        .delete(&url)
        .bearer_auth(&access_token)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let status = resp.status();

    if !status.is_success() && status.as_u16() != 404 && status.as_u16() != 410 {
        let err_body = resp.text().await.unwrap_or_default();
        if status.as_u16() == 403 {
            let ws_snap = {
                let mut guard = state.payload.lock().unwrap();
                guard.can_write_calendar = false;
                guard.clone()
            };
            let _ = app.emit("google:update", &ws_snap);
            return Err(
                "Permessi di scrittura calendario mancanti: ricollega l'account Google per eliminare eventi."
                    .to_string(),
            );
        }
        return Err(format!("Errore eliminazione evento ({status}): {err_body}"));
    }

    let ws_snap = {
        let mut guard = state.payload.lock().unwrap();
        guard.events.retain(|e| e.id != clean_id);
        guard.last_error = None;
        guard.clone()
    };
    let _ = app.emit("google:update", &ws_snap);
    state.refresh_notify.notify_one();
    Ok(())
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
    let prev_proj = prev_client_id
        .as_deref()
        .and_then(extract_project_number_from_client_id);
    let new_proj = extract_project_number_from_client_id(&clean_id);
    let tok_client_id = read_tokens_snapshot(&state.tokens).and_then(|t| t.client_id);
    let tok_proj = tok_client_id
        .as_deref()
        .and_then(extract_project_number_from_client_id);

    let client_id_changed = prev_client_id
        .as_deref()
        .map(|old| old != clean_id.as_str())
        .unwrap_or(false)
        || tok_client_id
            .as_deref()
            .map(|old| old != clean_id.as_str())
            .unwrap_or(false)
        || matches!((prev_proj.as_deref(), new_proj.as_deref()), (Some(a), Some(b)) if a != b)
        || matches!((tok_proj.as_deref(), new_proj.as_deref()), (Some(a), Some(b)) if a != b);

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

    // Se è stato inserito un Client ID/progetto diverso, rimuove subito token e cache contatti del progetto precedente
    if client_id_changed {
        let old_lbl = tok_proj
            .as_deref()
            .or(prev_proj.as_deref())
            .unwrap_or("precedente");
        let new_lbl = new_proj.as_deref().unwrap_or("nuovo");
        let notice = format!(
            "Progetto Google cambiato ({old_lbl} → {new_lbl}): token azzerato. Accedi di nuovo."
        );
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
            Some(notice),
        );
        let _ = app.emit("google:update", &ws_snap);
        let _ = app.emit("google:contacts-update", &c_snap);
    } else {
        let creds_info = build_credentials_info(&state.creds_path);
        let mut guard = state.payload.lock().unwrap();
        apply_creds_info_to_payload(&mut guard, creds_info);
        guard.last_error = None;
        let _ = app.emit("google:update", &*guard);
    }
    Ok(())
}

#[tauri::command]
pub fn reset_google_local_credentials(
    app: AppHandle,
    state: State<'_, GoogleState>,
) -> Result<(), String> {
    let prev_cid = resolve_oauth_credentials(&state.creds_path)
        .ok()
        .map(|(id, _)| id);

    if state.creds_path.exists() {
        fs::remove_file(&state.creds_path)
            .map_err(|e| format!("Impossibile rimuovere il file credenziali locale: {e}"))?;
    }

    let next_cid = resolve_oauth_credentials(&state.creds_path)
        .ok()
        .map(|(id, _)| id);
    let tok_cid = read_tokens_snapshot(&state.tokens).and_then(|t| t.client_id);

    let changed = match (tok_cid.as_deref(), next_cid.as_deref()) {
        (Some(tc), Some(nc)) => tc != nc,
        (Some(_), None) => true,
        _ => prev_cid != next_cid,
    };

    if changed {
        let old_p = prev_cid
            .as_deref()
            .and_then(extract_project_number_from_client_id);
        let new_p = next_cid
            .as_deref()
            .and_then(extract_project_number_from_client_id);
        let notice = match (old_p.as_deref(), new_p.as_deref()) {
            (Some(o), Some(n)) if o != n => format!(
                "Override locale rimosso ({o} → {n}): token azzerato. Accedi di nuovo."
            ),
            (_, Some(n)) => format!(
                "Override locale rimosso (progetto attivo {n}): token azzerato. Accedi di nuovo."
            ),
            _ => "Override locale rimosso: token azzerato. Configura le credenziali per accedere."
                .to_string(),
        };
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
            Some(notice),
        );
        let _ = app.emit("google:update", &ws_snap);
        let _ = app.emit("google:contacts-update", &c_snap);
    } else {
        let creds_info = build_credentials_info(&state.creds_path);
        let mut guard = state.payload.lock().unwrap();
        apply_creds_info_to_payload(&mut guard, creds_info);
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
        truncated: false,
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

    if let Err(reason) = check_token_matches_credentials(&tok, &state.creds_path) {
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
            Some(reason),
        );
        let _ = app.emit("google:update", &ws_snap);
        let _ = app.emit("google:contacts-update", &c_snap);
        return Ok(c_snap);
    }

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

    let client = crate::http_client::shared_http_client().clone();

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
    match process_contacts_fetch_result(
        &state.tokens,
        &state.payload,
        &state.contacts,
        GooglePathsRef {
            token_path: &state.token_path,
            contacts_path: &state.contacts_path,
            creds_path: &state.creds_path,
        },
        &state.contacts_dirty,
        fetched,
    ) {
        ContactsSyncOutcome::Updated(updated) => {
            let _ = app.emit("google:contacts-update", &*updated);
            Ok(*updated)
        }
        ContactsSyncOutcome::ProjectReset(ws_snap, c_snap) => {
            let _ = app.emit("google:update", &*ws_snap);
            let _ = app.emit("google:contacts-update", &*c_snap);
            Ok(*c_snap)
        }
        ContactsSyncOutcome::Unchanged => Ok(state.contacts.lock().unwrap().clone()),
    }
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

const MAX_GOOGLE_CONTACTS: usize = 10_000;
const MAX_GOOGLE_CONTACTS_PAGES: usize = 15;

async fn fetch_google_contacts(
    client: &reqwest::Client,
    access_token: &str,
    configured_project_num: Option<&str>,
) -> Result<(Vec<GoogleContactItem>, bool), ContactsFetchError> {
    let mut collected: Vec<GoogleContactItem> = Vec::new();
    let mut page_token: Option<String> = None;
    let mut truncated = false;

    for page_idx in 0..MAX_GOOGLE_CONTACTS_PAGES {
        let mut req = client
            .get(PEOPLE_CONNECTIONS_URL)
            .bearer_auth(access_token)
            .query(&[
                ("personFields", "names,emailAddresses,phoneNumbers,photos,memberships"),
                ("pageSize", "1000"),
                ("sortOrder", "LAST_NAME_ASCENDING"),
            ]);
        if let Some(ref pt) = page_token {
            req = req.query(&[("pageToken", pt.as_str())]);
        }

        let resp = req
            .send()
            .await
            .map_err(|e| ContactsFetchError::Other(format!("Errore connessione Google Contacts: {e}")))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            let low = body.to_lowercase();
            if status.as_u16() == 401 {
                return Err(ContactsFetchError::ScopeMissing(
                    "Sessione scaduta: ricollega l'account Google.".to_string(),
                ));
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
                    return Err(ContactsFetchError::ScopeMissing(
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
                    if let (Some(ep), Some(cp)) = (err_proj, configured_project_num) {
                        if ep != cp {
                            return Err(ContactsFetchError::ProjectMismatch(format!(
                                "Il token salvato apparteneva al progetto {ep}, mentre l'app è configurata sul progetto {cp}. Token azzerato: accedi di nuovo."
                            )));
                        }
                    }
                    let detail = match err_proj {
                        Some(ep) => format!(
                            "Google People API non attiva (o in propagazione) sul progetto {ep}. Verifica il progetto selezionato in Google Cloud Console e premi Aggiorna."
                        ),
                        None => format!(
                            "Google People API non attiva (HTTP 403 · {}). Verifica il progetto associato al Client ID e riprova.",
                            parsed_err.reason.as_deref().unwrap_or("SERVICE_DISABLED")
                        ),
                    };
                    return Err(ContactsFetchError::Other(detail));
                }

                // Altri 403: mostra il motivo reale restituito da Google invece di un falso positivo generico
                let real_reason = parsed_err.reason.as_deref().unwrap_or("PERMISSION_DENIED");
                let real_msg = parsed_err
                    .message
                    .as_deref()
                    .map(|m| m.chars().take(160).collect::<String>())
                    .unwrap_or_else(|| "Accesso negato da Google.".to_string());
                return Err(ContactsFetchError::Other(format!(
                    "Google Contacts HTTP 403 ({real_reason}): {real_msg}"
                )));
            }
            let parsed_err = parse_google_api_error(&body);
            let extra = parsed_err
                .message
                .as_deref()
                .map(|m| format!(": {}", m.chars().take(120).collect::<String>()))
                .unwrap_or_default();
            return Err(ContactsFetchError::Other(format!(
                "Impossibile scaricare Google Contacts (HTTP {status}){extra}"
            )));
        }

        let parsed: PeopleConnectionsResponse = resp
            .json()
            .await
            .map_err(|e| ContactsFetchError::Other(format!("Errore lettura contatti Google: {e}")))?;

        if let Some(connections) = parsed.connections {
            let connections_len = connections.len();
            for (person_idx, person) in connections.into_iter().enumerate() {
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

                let extracted_name = person.names.as_ref().and_then(|list| {
                    list.iter().find_map(|n| {
                        let given = n
                            .given_name
                            .as_deref()
                            .map(str::trim)
                            .filter(|s| !s.is_empty())
                            .map(ToString::to_string);
                        let family = n
                            .family_name
                            .as_deref()
                            .map(str::trim)
                            .filter(|s| !s.is_empty())
                            .map(ToString::to_string);
                        let dnlf_raw = n
                            .display_name_last_first
                            .as_deref()
                            .map(str::trim)
                            .filter(|s| !s.is_empty());
                        let dn = n
                            .display_name
                            .as_deref()
                            .map(str::trim)
                            .filter(|s| !s.is_empty())
                            .map(ToString::to_string)
                            .or_else(|| {
                                let joined = [
                                    given.as_deref().unwrap_or(""),
                                    family.as_deref().unwrap_or(""),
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
                            .or_else(|| dnlf_raw.map(ToString::to_string));

                        let first_last = dn?;
                        let last_first = format_contact_last_first(
                            dnlf_raw,
                            given.as_deref(),
                            family.as_deref(),
                            &first_last,
                        );
                        Some((first_last, Some(last_first), given, family))
                    })
                });

                let (name, display_name_last_first, given_name, family_name) =
                    if let Some(tuple) = extracted_name {
                        tuple
                    } else if let Some(fallback) = email.clone().or_else(|| phone.clone()) {
                        (fallback, None, None, None)
                    } else {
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
                    display_name_last_first,
                    given_name,
                    family_name,
                    email,
                    phone,
                    photo_url,
                    is_starred,
                });

                if collected.len() >= MAX_GOOGLE_CONTACTS {
                    if person_idx + 1 < connections_len {
                        truncated = true;
                    }
                    break;
                }
            }
        }

        page_token = parsed.next_page_token.filter(|s| !s.trim().is_empty());
        if collected.len() >= MAX_GOOGLE_CONTACTS {
            if page_token.is_some() {
                truncated = true;
            }
            break;
        }
        if page_token.is_none() {
            break;
        }
        if page_idx + 1 >= MAX_GOOGLE_CONTACTS_PAGES {
            truncated = true;
        }
    }

    collected.sort_by(|a, b| {
        let ka = a
            .display_name_last_first
            .as_deref()
            .unwrap_or(&a.display_name)
            .to_lowercase();
        let kb = b
            .display_name_last_first
            .as_deref()
            .unwrap_or(&b.display_name)
            .to_lowercase();
        b.is_starred.cmp(&a.is_starred).then_with(|| ka.cmp(&kb))
    });

    Ok((collected, truncated))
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
pub fn set_google_calendar_filter(
    enabled_calendar_ids: Option<Vec<String>>,
    app: AppHandle,
    state: State<'_, GoogleState>,
) {
    let next_filter = StoredCalendarFilter {
        enabled_calendar_ids: enabled_calendar_ids.clone(),
    };
    if let Ok(json) = serde_json::to_string_pretty(&next_filter) {
        let _ = fs::write(&state.calendar_filter_path, json);
    }
    *state.calendar_filter.lock().unwrap() = next_filter;
    let ws_snap = {
        let mut guard = state.payload.lock().unwrap();
        guard.enabled_calendar_ids = enabled_calendar_ids;
        guard.clone()
    };
    let _ = app.emit("google:update", &ws_snap);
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
        "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
        "https://www.googleapis.com/auth/drive.metadata.readonly",
        "https://www.googleapis.com/auth/contacts.readonly",
        "https://www.googleapis.com/auth/gmail.readonly",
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
                let has_gmail_scope =
                    token_grants_gmail_scope(stored.granted_scopes.as_deref());
                let access_token_now = stored.access_token.clone();

                let creds_info_now = build_credentials_info(&creds_path);
                let token_proj_now = stored
                    .client_id
                    .as_deref()
                    .and_then(extract_project_number_from_client_id);
                let ws_snapshot = {
                    *tokens_arc.lock().unwrap() = Some(stored.clone());
                    let mut guard = payload_arc.lock().unwrap();
                    apply_creds_info_to_payload(&mut guard, creds_info_now);
                    guard.authenticated = true;
                    guard.can_write_calendar = true;
                    guard.has_gmail_access = has_gmail_scope;
                    guard.unread_mail_count = 0;
                    guard.gmail_error = if has_gmail_scope {
                        None
                    } else {
                        Some("Permesso Gmail non concesso: premi Ricollega per abilitare il contatore mail non lette.".to_string())
                    };
                    guard.auth_in_progress = false;
                    guard.token_project_number = token_proj_now;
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
                    let http_client = crate::http_client::shared_http_client().clone();
                    let project_hint = resolve_oauth_credentials(&creds_path)
                        .ok()
                        .and_then(|(id, _)| extract_project_number_from_client_id(&id));
                    let fetched = fetch_google_contacts(
                        &http_client,
                        &access_token_now,
                        project_hint.as_deref(),
                    )
                    .await;
                    match process_contacts_fetch_result(
                        &tokens_arc,
                        &payload_arc,
                        &contacts_arc,
                        GooglePathsRef {
                            token_path: &token_path,
                            contacts_path: &contacts_path,
                            creds_path: &creds_path,
                        },
                        &contacts_dirty_arc,
                        fetched,
                    ) {
                        ContactsSyncOutcome::Updated(updated_contacts) => {
                            let _ = app.emit("google:contacts-update", &*updated_contacts);
                        }
                        ContactsSyncOutcome::ProjectReset(ws_snap, c_snap) => {
                            let _ = app.emit("google:update", &*ws_snap);
                            let _ = app.emit("google:contacts-update", &*c_snap);
                        }
                        ContactsSyncOutcome::Unchanged => {}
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

    let client = crate::http_client::shared_http_client().clone();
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
        client_id: Some(client_id.to_string()),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_calendar_id_segment_safely() {
        assert_eq!(encode_path_segment("primary"), "primary");
        assert_eq!(
            encode_path_segment("team+dev@group.calendar.google.com"),
            "team%2Bdev%40group.calendar.google.com"
        );
        assert_eq!(encode_path_segment("a/b#c"), "a%2Fb%23c");
    }

    #[test]
    fn builds_calendar_events_url_with_encoded_id() {
        assert_eq!(
            calendar_events_url("user@example.com"),
            "https://www.googleapis.com/calendar/v3/calendars/user%40example.com/events"
        );
    }

    #[test]
    fn sanitizes_and_canonicalizes_calendar_ids() {
        assert_eq!(sanitize_calendar_id(None), "primary");
        assert_eq!(sanitize_calendar_id(Some("   ")), "primary");
        assert_eq!(sanitize_calendar_id(Some("../evil")), "primary");
        assert_eq!(sanitize_calendar_id(Some("work@example.com")), "work@example.com");

        let cals = vec![
            CalendarListItem {
                id: "me@gmail.com".to_string(),
                summary: "Personale".to_string(),
                background_color: None,
                primary: true,
                access_role: "owner".to_string(),
                selected: true,
            },
            CalendarListItem {
                id: "work@group.calendar.google.com".to_string(),
                summary: "Lavoro".to_string(),
                background_color: None,
                primary: false,
                access_role: "writer".to_string(),
                selected: true,
            },
        ];
        assert_eq!(canonicalize_calendar_id("me@gmail.com", &cals), "primary");
        assert_eq!(canonicalize_calendar_id("primary", &cals), "primary");
        assert_eq!(
            canonicalize_calendar_id("work@group.calendar.google.com", &cals),
            "work@group.calendar.google.com"
        );
    }

    #[test]
    fn validates_calendar_event_id() {
        assert_eq!(validate_calendar_event_id("  abc123_def  ").unwrap(), "abc123_def");
        assert!(validate_calendar_event_id("").is_err());
        assert!(validate_calendar_event_id("id/with/slash").is_err());
        assert!(validate_calendar_event_id("id?query=1").is_err());
        assert!(validate_calendar_event_id("id#hash").is_err());
        assert!(validate_calendar_event_id("..parent").is_err());
    }
}
