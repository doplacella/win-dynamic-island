use super::auth::{
    check_token_matches_credentials, clear_session_files_and_state, ensure_valid_token,
    parse_google_api_error,
};
use super::models::{
    CalendarEventItem, CalendarFetchResult, CalendarListItem, CalendarListResponse,
    CreateCalendarEventInput, GooglePathsRef, RawCalendarEvent, StoredCalendarFilter,
    UpdateCalendarEventInput, UserCalendarsResponse,
};
use super::{read_tokens_snapshot, GoogleState};
use chrono::{DateTime, Local, NaiveDate, NaiveDateTime, NaiveTime, TimeZone, Utc};
use rand::{distributions::Alphanumeric, Rng};
use std::fs;
use tauri::{AppHandle, Emitter, State};

pub(super) const CALENDAR_LIST_URL: &str = "https://www.googleapis.com/calendar/v3/users/me/calendarList";
pub(super) const CALENDAR_EVENTS_BASE_URL: &str = "https://www.googleapis.com/calendar/v3/calendars";

pub(super) fn encode_path_segment(raw: &str) -> String {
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

pub(super) fn calendar_events_url(calendar_id: &str) -> String {
    format!(
        "{CALENDAR_EVENTS_BASE_URL}/{}/events",
        encode_path_segment(calendar_id)
    )
}

pub(super) fn normalize_event_location(raw: Option<&str>) -> Option<String> {
    let cleaned = raw?
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    if cleaned.is_empty() {
        None
    } else {
        Some(cleaned)
    }
}

fn sanitize_calendar_id(raw: Option<&str>) -> String {
    let clean = raw.map(str::trim).filter(|s| !s.is_empty());
    match clean {
        Some(id) if !id.contains("..") => id.to_string(),
        _ => "primary".to_string(),
    }
}

pub(super) fn fallback_primary_calendar() -> CalendarListItem {
    CalendarListItem {
        id: "primary".to_string(),
        summary: "Principale".to_string(),
        background_color: Some("#6366f1".to_string()),
        primary: true,
        access_role: "owner".to_string(),
        selected: true,
    }
}

pub(super) async fn fetch_user_calendars(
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

struct CalendarFetchWindow<'a> {
    time_min_utc: &'a str,
    time_max_utc: &'a str,
    now_local: DateTime<Local>,
    today_naive: NaiveDate,
    today_iso: &'a str,
}

async fn fetch_events_for_single_calendar(
    client: &reqwest::Client,
    access_token: &str,
    cal: &CalendarListItem,
    window: &CalendarFetchWindow<'_>,
) -> Result<Vec<CalendarEventItem>, String> {
    let url = calendar_events_url(&cal.id);
    let resp = client
        .get(&url)
        .bearer_auth(access_token)
        .query(&[
            ("timeMin", window.time_min_utc),
            ("timeMax", window.time_max_utc),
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
                                let diff_min = (st - window.now_local).num_minutes();
                                let past = en < window.now_local;
                                let range = if st == en {
                                    st.format("%H:%M").to_string()
                                } else {
                                    format!("{} - {}", st.format("%H:%M"), en.format("%H:%M"))
                                };
                                (d_iso, end_d_iso, range, Some(diff_min), false, past)
                            }
                            (Ok(st), None) => {
                                let d_iso = st.date_naive().format("%Y-%m-%d").to_string();
                                let diff_min = (st - window.now_local).num_minutes();
                                let past = st < window.now_local;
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
                                window.today_iso.to_string(),
                                window.today_iso.to_string(),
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
                                let past = ed_inclusive < window.today_naive;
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
                                window.today_iso.to_string(),
                                window.today_iso.to_string(),
                                "Tutto il giorno".to_string(),
                                None,
                                true,
                                false,
                            ),
                        }
                    }
                    _ => (
                        window.today_iso.to_string(),
                        window.today_iso.to_string(),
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
                location: normalize_event_location(ev.location.as_deref()),
                meet_link: ev.hangout_link,
                html_link: ev.html_link,
            }
        })
        .collect();

    Ok(events)
}

pub(super) async fn fetch_calendar_events(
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

    let window = CalendarFetchWindow {
        time_min_utc: &time_min_utc,
        time_max_utc: &time_max_utc,
        now_local,
        today_naive,
        today_iso: &today_iso,
    };

    for cal in active_calendars.into_iter().take(12) {
        match fetch_events_for_single_calendar(client, access_token, cal, &window).await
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

pub(super) async fn create_google_calendar_event(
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
        location,
    } = input;
    let clean_location = normalize_event_location(location.as_deref());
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
    if let Some(ref loc) = clean_location {
        body["location"] = serde_json::Value::String(loc.clone());
    }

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
        location: normalize_event_location(created_raw.location.as_deref()).or(clean_location),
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

pub(super) fn canonicalize_calendar_id(raw: &str, calendars: &[CalendarListItem]) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed == "primary" {
        return "primary".to_string();
    }
    if calendars.iter().any(|c| c.primary && c.id == trimmed) {
        return "primary".to_string();
    }
    trimmed.to_string()
}

pub(super) fn validate_calendar_event_id(raw: &str) -> Result<String, String> {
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

pub(super) async fn update_google_calendar_event(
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
        location,
    } = input;
    let location_patch = location.map(|raw| normalize_event_location(Some(&raw)).unwrap_or_default());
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

    let mut body = serde_json::json!({
        "summary": clean_title,
        "start": start_obj,
        "end": end_obj,
    });
    if let Some(ref loc) = location_patch {
        body["location"] = serde_json::Value::String(loc.clone());
    }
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
        location: normalize_event_location(final_raw.location.as_deref()),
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

pub(super) async fn delete_google_calendar_event(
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

pub(super) fn set_google_calendar_filter(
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

    #[test]
    fn normalizes_calendar_event_location_strings() {
        assert_eq!(normalize_event_location(None), None);
        assert_eq!(normalize_event_location(Some("   \n\t  ")), None);
        assert_eq!(
            normalize_event_location(Some("  Edificio 2,\n  Piano 3  ")),
            Some("Edificio 2, Piano 3".to_string())
        );
    }
}
