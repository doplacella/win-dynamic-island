use super::auth::{
    check_token_matches_credentials, clear_session_files_and_state, ensure_valid_token,
    extract_project_number_from_client_id, parse_google_api_error, resolve_oauth_credentials,
    token_grants_contacts_scope,
};
use super::models::{
    ContactsFetchError, ContactsSyncOutcome, GoogleContactItem, GoogleContactsPayload,
    GooglePathsRef, PeopleConnectionsResponse,
};
use super::{process_contacts_fetch_result, read_tokens_snapshot, GoogleState};
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, State};

pub(super) const PEOPLE_CONNECTIONS_URL: &str =
    "https://people.googleapis.com/v1/people/me/connections";

pub(super) fn format_contact_last_first(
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

pub(super) fn set_contacts_missing_auth(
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

pub(super) fn set_contacts_error_state(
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

pub(super) async fn refresh_google_contacts(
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

pub(super) const MAX_GOOGLE_CONTACTS: usize = 10_000;
pub(super) const MAX_GOOGLE_CONTACTS_PAGES: usize = 15;

pub(super) async fn fetch_google_contacts(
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
                (
                    "personFields",
                    "names,emailAddresses,phoneNumbers,photos,memberships",
                ),
                ("pageSize", "1000"),
                ("sortOrder", "LAST_NAME_ASCENDING"),
            ]);
        if let Some(ref pt) = page_token {
            req = req.query(&[("pageToken", pt.as_str())]);
        }

        let resp = req.send().await.map_err(|e| {
            ContactsFetchError::Other(format!("Errore connessione Google Contacts: {e}"))
        })?;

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

        let parsed: PeopleConnectionsResponse = resp.json().await.map_err(|e| {
            ContactsFetchError::Other(format!("Errore lettura contatti Google: {e}"))
        })?;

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

                let photo_url = person.photos.as_ref().and_then(|list| {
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
                                            .map(|rn| {
                                                rn.eq_ignore_ascii_case("contactGroups/starred")
                                            })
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_contact_names_last_first_with_fallbacks() {
        assert_eq!(
            format_contact_last_first(
                Some("Rossi, Mario"),
                Some("Mario"),
                Some("Rossi"),
                "Mario Rossi"
            ),
            "Rossi Mario"
        );
        assert_eq!(
            format_contact_last_first(None, Some("Elena"), Some("Bianchi"), "Elena Bianchi"),
            "Bianchi Elena"
        );
        assert_eq!(
            format_contact_last_first(Some("  SoloNome  "), None, None, "Fallback"),
            "SoloNome"
        );
        assert_eq!(
            format_contact_last_first(None, None, None, "Display Only"),
            "Display Only"
        );
    }
}
