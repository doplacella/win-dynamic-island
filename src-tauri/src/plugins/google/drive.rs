use super::models::{
    DriveFileItem, DriveFilesFetchResult, DriveListResponse, RawDriveFile, SharedDriveItem,
    SharedDrivesListResponse, StoredDriveFilter,
};
use super::GoogleState;
use chrono::{DateTime, Utc};
use std::collections::HashMap;
use std::fs;
use tauri::State;

pub(super) const DRIVE_FILES_URL: &str = "https://www.googleapis.com/drive/v3/files";
pub(super) const DRIVE_SHARED_DRIVES_URL: &str = "https://www.googleapis.com/drive/v3/drives";

pub(super) async fn fetch_shared_drives_list(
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

pub(super) fn map_raw_drive_files(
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

pub(super) async fn query_drive_endpoint(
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

pub(super) async fn fetch_drive_files(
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
}
