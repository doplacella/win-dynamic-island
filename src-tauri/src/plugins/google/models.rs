use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub(super) struct StoredClientCredentials {
    pub(super) client_id: String,
    pub(super) client_secret: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub(super) struct StoredTokens {
    pub(super) access_token: String,
    pub(super) refresh_token: Option<String>,
    pub(super) expires_at_unix: i64,
    pub(super) email: Option<String>,
    #[serde(default)]
    pub(super) picture_url: Option<String>,
    #[serde(default)]
    pub(super) display_name: Option<String>,
    #[serde(default)]
    pub(super) granted_scopes: Option<String>,
    #[serde(default)]
    pub(super) client_id: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub(super) struct GoogleUserProfile {
    pub(super) email: Option<String>,
    pub(super) picture_url: Option<String>,
    pub(super) display_name: Option<String>,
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
    pub location: Option<String>,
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
    pub drive_error: Option<String>,
    pub shared_drives: Vec<SharedDriveItem>,
    pub shared_drives_count: usize,
    pub shared_drives_error: Option<String>,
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
            drive_error: None,
            shared_drives: Vec::new(),
            shared_drives_count: 0,
            shared_drives_error: None,
            unread_mail_count: 0,
            has_gmail_access: false,
            gmail_error: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub(super) struct StoredDriveFilter {
    pub(super) include_shared_drives: Option<bool>,
    pub(super) enabled_shared_drive_ids: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub(super) struct StoredCalendarFilter {
    pub(super) enabled_calendar_ids: Option<Vec<String>>,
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

#[derive(Deserialize)]
pub(super) struct TokenEndpointResponse {
    pub(super) access_token: String,
    pub(super) expires_in: i64,
    pub(super) refresh_token: Option<String>,
    #[serde(default)]
    pub(super) scope: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct GmailLabelResponse {
    pub(super) messages_unread: Option<u32>,
    pub(super) threads_unread: Option<u32>,
}

pub(super) enum GmailFetchError {
    ScopeMissing(String),
    Other(String),
}

#[derive(Deserialize)]
pub(super) struct UserInfoResponse {
    pub(super) email: Option<String>,
    pub(super) picture: Option<String>,
    pub(super) name: Option<String>,
}

#[derive(Deserialize)]
pub(super) struct UserCalendarsResponse {
    pub(super) items: Option<Vec<RawUserCalendar>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct RawUserCalendar {
    pub(super) id: String,
    pub(super) summary: Option<String>,
    pub(super) summary_override: Option<String>,
    pub(super) background_color: Option<String>,
    pub(super) primary: Option<bool>,
    pub(super) access_role: Option<String>,
    pub(super) selected: Option<bool>,
    pub(super) deleted: Option<bool>,
}

#[derive(Deserialize)]
pub(super) struct CalendarListResponse {
    pub(super) items: Option<Vec<RawCalendarEvent>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct RawCalendarEvent {
    pub(super) id: String,
    pub(super) summary: Option<String>,
    pub(super) status: Option<String>,
    pub(super) start: Option<EventDateTime>,
    pub(super) end: Option<EventDateTime>,
    pub(super) location: Option<String>,
    pub(super) hangout_link: Option<String>,
    pub(super) html_link: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct EventDateTime {
    pub(super) date_time: Option<String>,
    pub(super) date: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct SharedDrivesListResponse {
    pub(super) drives: Option<Vec<RawSharedDrive>>,
    pub(super) next_page_token: Option<String>,
}

#[derive(Deserialize)]
pub(super) struct RawSharedDrive {
    pub(super) id: String,
    pub(super) name: String,
}

#[derive(Deserialize)]
pub(super) struct DriveListResponse {
    pub(super) files: Option<Vec<RawDriveFile>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct RawDriveFile {
    pub(super) id: String,
    pub(super) name: String,
    pub(super) mime_type: String,
    pub(super) modified_time: Option<String>,
    pub(super) web_view_link: Option<String>,
    pub(super) drive_id: Option<String>,
    pub(super) team_drive_id: Option<String>,
    pub(super) last_modifying_user: Option<DriveUser>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct DriveUser {
    pub(super) display_name: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct PeopleConnectionsResponse {
    pub(super) connections: Option<Vec<RawPerson>>,
    pub(super) next_page_token: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct RawPerson {
    pub(super) resource_name: Option<String>,
    pub(super) names: Option<Vec<RawPersonName>>,
    pub(super) email_addresses: Option<Vec<RawPersonEmail>>,
    pub(super) phone_numbers: Option<Vec<RawPersonPhone>>,
    pub(super) photos: Option<Vec<RawPersonPhoto>>,
    pub(super) memberships: Option<Vec<RawPersonMembership>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct RawPersonName {
    pub(super) display_name: Option<String>,
    pub(super) display_name_last_first: Option<String>,
    pub(super) given_name: Option<String>,
    pub(super) family_name: Option<String>,
}

#[derive(Deserialize)]
pub(super) struct RawPersonEmail {
    pub(super) value: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct RawPersonPhone {
    pub(super) canonical_form: Option<String>,
    pub(super) value: Option<String>,
}

#[derive(Deserialize)]
pub(super) struct RawPersonPhoto {
    pub(super) url: Option<String>,
    pub(super) default: Option<bool>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct RawPersonMembership {
    pub(super) contact_group_membership: Option<RawContactGroupMembership>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct RawContactGroupMembership {
    pub(super) contact_group_id: Option<String>,
    pub(super) contact_group_resource_name: Option<String>,
}

#[derive(Debug, Clone)]
pub(super) struct ResolvedOAuthCredentials {
    pub(super) client_id: String,
    pub(super) client_secret: Option<String>,
    pub(super) source: &'static str,
    pub(super) source_label: &'static str,
}

#[derive(Debug, Clone, Default)]
pub(super) struct CredentialsUiInfo {
    pub(super) has_client_credentials: bool,
    pub(super) configured_client_id_preview: Option<String>,
    pub(super) configured_project_number: Option<String>,
    pub(super) credentials_source: Option<String>,
    pub(super) credentials_source_label: Option<String>,
    pub(super) has_local_override: bool,
}

pub(super) struct GooglePathsRef<'a> {
    pub(super) token_path: &'a PathBuf,
    pub(super) contacts_path: &'a PathBuf,
    pub(super) creds_path: &'a PathBuf,
}

pub(super) enum ContactsFetchError {
    ScopeMissing(String),
    ProjectMismatch(String),
    Other(String),
}

pub(super) enum ContactsSyncOutcome {
    Unchanged,
    Updated(Box<GoogleContactsPayload>),
    ProjectReset(Box<GoogleWorkspacePayload>, Box<GoogleContactsPayload>),
}

pub(super) struct DriveFetchOutcome {
    pub(super) files: Vec<DriveFileItem>,
    pub(super) files_ok: bool,
    pub(super) files_error: Option<String>,
    pub(super) shared_drives: Vec<SharedDriveItem>,
    pub(super) shared_drives_ok: bool,
    pub(super) shared_drives_error: Option<String>,
}
pub(super) type CalendarFetchResult =
    Result<(Vec<CalendarEventItem>, Vec<CalendarListItem>, bool), String>;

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
    #[serde(default)]
    pub location: Option<String>,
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
    #[serde(default)]
    pub location: Option<String>,
}

pub(super) struct ParsedGoogleApiError {
    pub(super) reason: Option<String>,
    pub(super) consumer_project: Option<String>,
    pub(super) message: Option<String>,
}
