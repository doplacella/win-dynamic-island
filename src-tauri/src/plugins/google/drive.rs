use super::auth::parse_google_api_error;
use super::models::{
    DriveFetchOutcome, DriveFileItem, DriveListResponse, RawDriveFile, SharedDriveItem,
    SharedDrivesListResponse, StoredDriveFilter,
};
use super::GoogleState;
use chrono::{DateTime, Utc};
use std::collections::{HashMap, HashSet};
use std::fs;
use tauri::State;

pub(super) const DRIVE_FILES_URL: &str = "https://www.googleapis.com/drive/v3/files";
pub(super) const DRIVE_SHARED_DRIVES_URL: &str = "https://www.googleapis.com/drive/v3/drives";
const MAX_SHARED_DRIVE_PAGES: usize = 5;

fn format_drive_api_error(context: &str, status: reqwest::StatusCode, body: &str) -> String {
    let parsed = parse_google_api_error(body);
    let reason_up = parsed
        .reason
        .as_deref()
        .unwrap_or("")
        .to_ascii_uppercase();
    let low = body.to_lowercase();

    if status.as_u16() == 401 {
        return "Sessione Google scaduta: ricollega l'account.".to_string();
    }
    if status.as_u16() == 403
        && (reason_up == "ACCESS_TOKEN_SCOPE_INSUFFICIENT"
            || reason_up == "INSUFFICIENTPERMISSIONS"
            || low.contains("insufficient authentication scopes"))
    {
        return "Permesso Google Drive insufficiente (serve accesso in lettura drive.readonly): premi Ricollega spuntando la casella di lettura Google Drive. Se il messaggio persiste, verifica che https://www.googleapis.com/auth/drive.readonly sia aggiunto negli scope OAuth del progetto Google Cloud."
            .to_string();
    }
    if status.as_u16() == 403
        && (reason_up == "SERVICE_DISABLED"
            || reason_up == "ACCESSNOTCONFIGURED"
            || low.contains("drive api has not been used")
            || low.contains("drive.googleapis.com"))
    {
        return "Google Drive API non attiva nel progetto Google Cloud configurato."
            .to_string();
    }

    match parsed.message {
        Some(msg) => {
            let short: String = msg.chars().take(160).collect();
            format!("{context} (HTTP {status}): {short}")
        }
        None => format!("{context} (HTTP {status})."),
    }
}

async fn fetch_shared_drives_list(
    client: &reqwest::Client,
    access_token: &str,
) -> Result<Vec<SharedDriveItem>, String> {
    let mut list = Vec::new();
    let mut seen_ids = HashSet::new();
    let mut page_token: Option<String> = None;

    for _page in 0..MAX_SHARED_DRIVE_PAGES {
        let mut req = client
            .get(DRIVE_SHARED_DRIVES_URL)
            .bearer_auth(access_token)
            .query(&[
                ("pageSize", "100"),
                ("fields", "nextPageToken,drives(id,name)"),
            ]);
        if let Some(ref pt) = page_token {
            req = req.query(&[("pageToken", pt.as_str())]);
        }

        let resp = req
            .send()
            .await
            .map_err(|e| format!("Errore connessione Drive condivisi: {e}"))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            return Err(format_drive_api_error(
                "Impossibile leggere i Drive condivisi",
                status,
                &body,
            ));
        }

        let parsed: SharedDrivesListResponse = resp
            .json()
            .await
            .map_err(|e| format!("Errore lettura risposta Drive condivisi: {e}"))?;

        for d in parsed.drives.unwrap_or_default() {
            let clean_id = d.id.trim().to_string();
            let clean_name = d.name.trim().to_string();
            if !clean_id.is_empty() && !clean_name.is_empty() && seen_ids.insert(clean_id.clone()) {
                list.push(SharedDriveItem {
                    id: clean_id,
                    name: clean_name,
                });
            }
        }

        page_token = parsed.next_page_token.filter(|s| !s.trim().is_empty());
        if page_token.is_none() {
            break;
        }
    }

    list.sort_by_key(|a| a.name.to_lowercase());
    Ok(list)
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
        .map_err(|e| format!("Errore connessione Google Drive: {e}"))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format_drive_api_error(
            "Impossibile leggere i file Google Drive",
            status,
            &body,
        ));
    }

    let data: DriveListResponse = resp
        .json()
        .await
        .map_err(|e| format!("Errore lettura risposta Google Drive: {e}"))?;
    Ok(data.files.unwrap_or_default())
}

pub(super) async fn fetch_drive_files(
    client: &reqwest::Client,
    access_token: &str,
    filter: &StoredDriveFilter,
    has_shared_drives_scope: bool,
) -> DriveFetchOutcome {
    let (shared_drives_list, shared_drives_ok, shared_drives_error) = if has_shared_drives_scope {
        match fetch_shared_drives_list(client, access_token).await {
            Ok(list) => (list, true, None),
            Err(err) => (Vec::new(), false, Some(err)),
        }
    } else {
        (
            Vec::new(),
            true,
            Some(
                "Permesso Drive condivisi mancante (il token attuale ha solo metadati): premi Ricollega per concedere l'accesso in lettura (drive.readonly)."
                    .to_string(),
            ),
        )
    };

    let shared_drives_map: HashMap<String, String> = shared_drives_list
        .iter()
        .map(|d| (d.id.clone(), d.name.clone()))
        .collect();

    let include_shared = filter.include_shared_drives.unwrap_or(true);
    let selected_ids = filter.enabled_shared_drive_ids.as_ref();

    let fields_str =
        "files(id,name,mimeType,modifiedTime,webViewLink,driveId,lastModifyingUser(displayName))";

    let files_query_res: Result<Vec<RawDriveFile>, String> = if !include_shared
        || !has_shared_drives_scope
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
        .await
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
        let mut first_err: Option<String> = None;
        for did in ids {
            match query_drive_endpoint(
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
                Ok(mut d_files) => merged.append(&mut d_files),
                Err(err) => {
                    if first_err.is_none() {
                        first_err = Some(err);
                    }
                }
            }
        }
        if merged.is_empty() {
            if let Some(err) = first_err {
                Err(err)
            } else {
                Ok(merged)
            }
        } else {
            Ok(merged)
        }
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
        .await
    };

    let (raw_collected, files_ok, files_error) = match files_query_res {
        Ok(list) => (list, true, None),
        Err(err) => (Vec::new(), false, Some(err)),
    };

    let now = Utc::now();
    let mut mapped = map_raw_drive_files(raw_collected, &shared_drives_map, now);
    mapped.sort_by_key(|a| std::cmp::Reverse(a.0));

    let mut seen_ids = HashSet::new();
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

    DriveFetchOutcome {
        files,
        files_ok,
        files_error,
        shared_drives: shared_drives_list,
        shared_drives_ok,
        shared_drives_error,
    }
}

pub(super) fn format_relative_minutes(mins: i64) -> String {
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

pub(super) fn set_google_shared_drive_filter(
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
    super::request_drive_force_refresh();
    state.refresh_notify.notify_one();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_relative_minutes_in_italian() {
        assert_eq!(format_relative_minutes(0), "Adesso");
        assert_eq!(format_relative_minutes(-3), "Adesso");
        assert_eq!(format_relative_minutes(15), "15m");
        assert_eq!(format_relative_minutes(125), "2h");
        assert_eq!(format_relative_minutes(3 * 24 * 60 + 10), "3g");
    }

    #[test]
    fn deserializes_shared_drives_list_response_with_next_page_token() {
        let raw = r#"{
            "nextPageToken": "tok_abc",
            "drives": [
                { "id": "0A123", "name": "Team Progetti" }
            ]
        }"#;
        let parsed: SharedDrivesListResponse = serde_json::from_str(raw).unwrap();
        assert_eq!(parsed.next_page_token.as_deref(), Some("tok_abc"));
        let drives = parsed.drives.unwrap();
        assert_eq!(drives.len(), 1);
        assert_eq!(drives[0].id, "0A123");
        assert_eq!(drives[0].name, "Team Progetti");
    }

    #[test]
    fn formats_403_scope_error_mentioning_drive_readonly() {
        let body = r#"{
            "error": {
                "message": "Request had insufficient authentication scopes.",
                "details": [{ "reason": "ACCESS_TOKEN_SCOPE_INSUFFICIENT" }]
            }
        }"#;
        let msg = format_drive_api_error(
            "Impossibile leggere i Drive condivisi",
            reqwest::StatusCode::FORBIDDEN,
            body,
        );
        assert!(msg.contains("drive.readonly"));
        assert!(msg.contains("Ricollega"));
    }
}
