use super::contacts::{fetch_google_contacts, set_contacts_error_state};
use super::models::{
    ContactsSyncOutcome, CredentialsUiInfo, GoogleContactsPayload, GooglePathsRef,
    GoogleUserProfile, GoogleWorkspacePayload, ParsedGoogleApiError, ResolvedOAuthCredentials,
    StoredClientCredentials, StoredTokens, TokenEndpointResponse, UserInfoResponse,
};
use super::{
    open_external_url, process_contacts_fetch_result, read_tokens_snapshot,
    request_drive_force_refresh, GoogleState,
};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use chrono::Utc;
use rand::{distributions::Alphanumeric, Rng};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use url::Url;

pub(super) const GOOGLE_AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
pub(super) const GOOGLE_TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
pub(super) const GOOGLE_USERINFO_URL: &str = "https://www.googleapis.com/oauth2/v2/userinfo";

pub(super) fn token_grants_contacts_scope(granted_scopes: Option<&str>) -> bool {
    let Some(scopes) = granted_scopes.map(str::trim).filter(|s| !s.is_empty()) else {
        // Token salvato da versioni precedenti senza campo `scope`: verifica via API
        return true;
    };
    scopes
        .split_whitespace()
        .any(|s| s.to_ascii_lowercase().contains("auth/contacts"))
}

pub(super) fn token_grants_gmail_scope(granted_scopes: Option<&str>) -> bool {
    let Some(scopes) = granted_scopes.map(str::trim).filter(|s| !s.is_empty()) else {
        return false;
    };
    scopes.split_whitespace().any(|s| {
        let low = s.to_ascii_lowercase();
        low.contains("auth/gmail") || low.contains("mail.google.com")
    })
}

pub(super) fn token_grants_drive_scope(granted_scopes: Option<&str>) -> bool {
    let Some(scopes) = granted_scopes.map(str::trim).filter(|s| !s.is_empty()) else {
        // Token salvato da versioni precedenti senza campo `scope`: verifica via API
        return true;
    };
    scopes
        .split_whitespace()
        .any(|s| s.to_ascii_lowercase().contains("auth/drive"))
}

pub(super) fn token_grants_shared_drives_scope(granted_scopes: Option<&str>) -> bool {
    let Some(scopes) = granted_scopes.map(str::trim).filter(|s| !s.is_empty()) else {
        // Token salvato da versioni precedenti senza campo `scope`: verifica via API
        return true;
    };
    scopes.split_whitespace().any(|s| {
        let low = s.to_ascii_lowercase();
        low == "https://www.googleapis.com/auth/drive"
            || low == "https://www.googleapis.com/auth/drive.readonly"
    })
}

pub(super) async fn fetch_google_userinfo(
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
    let email = u
        .email
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let picture_url = u
        .picture
        .map(|s| s.trim().to_string())
        .filter(|s| s.starts_with("https://"));
    let display_name = u
        .name
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    Some(GoogleUserProfile {
        email,
        picture_url,
        display_name,
    })
}

pub(super) fn clean_credential(raw: &str) -> String {
    raw.trim()
        .trim_matches('"')
        .trim_matches('\'')
        .trim()
        .to_string()
}

pub(super) fn preview_client_id(id: &str) -> String {
    if id.len() > 18 {
        format!("{}...{}", &id[..8], &id[id.len() - 10..])
    } else {
        id.to_string()
    }
}

pub(super) fn resolve_oauth_credentials_with_source(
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

pub(super) fn resolve_oauth_credentials(
    creds_path: &PathBuf,
) -> Result<(String, Option<String>), String> {
    let resolved = resolve_oauth_credentials_with_source(creds_path)?;
    Ok((resolved.client_id, resolved.client_secret))
}

pub(super) fn build_credentials_info(creds_path: &PathBuf) -> CredentialsUiInfo {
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

pub(super) fn apply_creds_info_to_payload(
    payload: &mut GoogleWorkspacePayload,
    info: CredentialsUiInfo,
) {
    payload.has_client_credentials = info.has_client_credentials;
    payload.configured_client_id_preview = info.configured_client_id_preview;
    payload.configured_project_number = info.configured_project_number;
    payload.credentials_source = info.credentials_source;
    payload.credentials_source_label = info.credentials_source_label;
    payload.has_local_override = info.has_local_override;
}

pub(super) fn check_token_matches_credentials(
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

pub(super) fn clear_session_files_and_state(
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

pub(super) fn save_userinfo_to_tokens(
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

pub(super) async fn ensure_valid_token(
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

pub(super) fn save_google_credentials(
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

pub(super) fn reset_google_local_credentials(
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
            (Some(o), Some(n)) if o != n => {
                format!("Override locale rimosso ({o} → {n}): token azzerato. Accedi di nuovo.")
            }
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

pub(super) fn extract_project_number_from_client_id(client_id: &str) -> Option<String> {
    let prefix = client_id.trim().split('-').next()?;
    if prefix.len() >= 6 && prefix.chars().all(|c| c.is_ascii_digit()) {
        Some(prefix.to_string())
    } else {
        None
    }
}

pub(super) fn parse_google_api_error(body: &str) -> ParsedGoogleApiError {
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

    if let Some(details) = err_obj
        .and_then(|e| e.get("details"))
        .and_then(|d| d.as_array())
    {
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

pub(super) async fn start_google_oauth(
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
        "https://www.googleapis.com/auth/drive.readonly",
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
                let has_gmail_scope = token_grants_gmail_scope(stored.granted_scopes.as_deref());
                let has_drive_scope = token_grants_drive_scope(stored.granted_scopes.as_deref());
                let has_shared_drives_scope =
                    token_grants_shared_drives_scope(stored.granted_scopes.as_deref());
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
                    guard.drive_error = if has_drive_scope {
                        None
                    } else {
                        Some("Permesso Google Drive non concesso: premi Ricollega e spunta la casella Google Drive.".to_string())
                    };
                    guard.shared_drives_error = if has_shared_drives_scope {
                        None
                    } else {
                        Some("Permesso Drive condivisi mancante (serve accesso in lettura drive.readonly): premi Ricollega e spunta la casella di lettura Google Drive.".to_string())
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
                request_drive_force_refresh();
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

pub(super) async fn handle_oauth_callback(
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
    let parsed_url = Url::parse(&format!("http://127.0.0.1{path}")).map_err(|e| e.to_string())?;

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
    fn checks_contacts_and_gmail_oauth_scopes() {
        assert!(token_grants_contacts_scope(None));
        assert!(token_grants_contacts_scope(Some("")));
        assert!(token_grants_contacts_scope(Some(
            "openid email https://www.googleapis.com/auth/contacts.readonly"
        )));
        assert!(!token_grants_contacts_scope(Some("openid email profile")));

        assert!(!token_grants_gmail_scope(None));
        assert!(!token_grants_gmail_scope(Some("openid email")));
        assert!(token_grants_gmail_scope(Some(
            "https://www.googleapis.com/auth/gmail.readonly"
        )));
        assert!(token_grants_gmail_scope(Some("https://mail.google.com/")));

        assert!(token_grants_drive_scope(None));
        assert!(token_grants_drive_scope(Some(
            "openid https://www.googleapis.com/auth/drive.metadata.readonly"
        )));
        assert!(token_grants_drive_scope(Some(
            "openid https://www.googleapis.com/auth/drive.readonly"
        )));
        assert!(!token_grants_drive_scope(Some("openid email profile")));

        assert!(token_grants_shared_drives_scope(None));
        assert!(!token_grants_shared_drives_scope(Some(
            "openid https://www.googleapis.com/auth/drive.metadata.readonly"
        )));
        assert!(!token_grants_shared_drives_scope(Some(
            "openid https://www.googleapis.com/auth/drive.file"
        )));
        assert!(token_grants_shared_drives_scope(Some(
            "openid https://www.googleapis.com/auth/drive.readonly"
        )));
        assert!(token_grants_shared_drives_scope(Some(
            "openid https://www.googleapis.com/auth/drive"
        )));
    }

    #[test]
    fn cleans_and_previews_oauth_credentials() {
        assert_eq!(clean_credential("  'abc123'  "), "abc123");
        assert_eq!(clean_credential(" \"secret\" "), "secret");
        assert_eq!(preview_client_id("short-id"), "short-id");
        assert_eq!(
            preview_client_id("1234567890-abcdef123456.apps.googleusercontent.com"),
            "12345678...ontent.com"
        );
    }

    #[test]
    fn extracts_google_project_number_from_client_id() {
        assert_eq!(
            extract_project_number_from_client_id("  123456789-abc.apps.googleusercontent.com"),
            Some("123456789".to_string())
        );
        assert_eq!(extract_project_number_from_client_id("12345-abc"), None);
        assert_eq!(extract_project_number_from_client_id("abc123456-xyz"), None);
    }

    #[test]
    fn parses_google_api_error_details_and_fallback_errors() {
        let details_body = r#"{
            "error": {
                "message": " API has not been used ",
                "details": [
                    {
                        "reason": "SERVICE_DISABLED",
                        "metadata": { "consumer": "projects/987654321" }
                    }
                ]
            }
        }"#;
        let parsed = parse_google_api_error(details_body);
        assert_eq!(parsed.message.as_deref(), Some("API has not been used"));
        assert_eq!(parsed.reason.as_deref(), Some("SERVICE_DISABLED"));
        assert_eq!(parsed.consumer_project.as_deref(), Some("987654321"));

        let fallback_body = r#"{
            "error": {
                "errors": [{ "reason": "insufficientPermissions" }]
            }
        }"#;
        let fallback = parse_google_api_error(fallback_body);
        assert_eq!(fallback.reason.as_deref(), Some("insufficientPermissions"));
        assert_eq!(fallback.consumer_project, None);
    }
}
