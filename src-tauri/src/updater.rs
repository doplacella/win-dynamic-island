use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::AppHandle;
#[cfg(desktop)]
use tauri::Emitter;
#[cfg(desktop)]
use tauri_plugin_updater::UpdaterExt;

static UPDATE_IN_PROGRESS: AtomicBool = AtomicBool::new(false);

struct UpdateFlagGuard;

impl Drop for UpdateFlagGuard {
    fn drop(&mut self) {
        UPDATE_IN_PROGRESS.store(false, Ordering::SeqCst);
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdaterStatus {
    pub configured: bool,
    pub current_version: String,
    pub endpoint: Option<String>,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub available: bool,
    pub current_version: String,
    pub version: Option<String>,
    pub date: Option<String>,
    pub body: Option<String>,
}

#[cfg(desktop)]
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateProgressEvent {
    phase: String,
    downloaded: u64,
    total: Option<u64>,
}

fn is_valid_updater_pubkey(raw: &str) -> bool {
    let trimmed = raw.trim();
    trimmed.len() >= 20
        && !trimmed.contains('<')
        && !trimmed.contains('>')
        && !trimmed.chars().any(char::is_whitespace)
}

fn extract_updater_config(plugins_json: &serde_json::Value) -> (Option<String>, Option<String>) {
    let Some(updater) = plugins_json.get("updater") else {
        return (None, None);
    };
    let pubkey = updater
        .get("pubkey")
        .and_then(serde_json::Value::as_str)
        .map(str::trim)
        .filter(|s| is_valid_updater_pubkey(s))
        .map(ToString::to_string);
    let endpoint = updater
        .get("endpoints")
        .and_then(serde_json::Value::as_array)
        .and_then(|arr| arr.first())
        .and_then(serde_json::Value::as_str)
        .map(str::trim)
        .filter(|s| s.starts_with("https://"))
        .map(ToString::to_string);
    (pubkey, endpoint)
}

fn read_configured_updater(app: &AppHandle) -> (Option<String>, Option<String>) {
    let Ok(val) = serde_json::to_value(&app.config().plugins) else {
        return (None, None);
    };
    extract_updater_config(&val)
}

#[tauri::command]
pub fn get_updater_status(app: AppHandle) -> UpdaterStatus {
    let current_version = app.package_info().version.to_string();
    let (pubkey, endpoint) = read_configured_updater(&app);
    let configured = pubkey.is_some() && endpoint.is_some();
    let reason = if configured {
        None
    } else if pubkey.is_none() {
        Some("Chiave pubblica di firma (pubkey) non ancora configurata.".to_string())
    } else {
        Some("Endpoint HTTPS di aggiornamento non configurato.".to_string())
    };
    UpdaterStatus {
        configured,
        current_version,
        endpoint,
        reason,
    }
}

#[tauri::command]
pub async fn check_for_updates(app: AppHandle) -> Result<UpdateCheckResult, String> {
    let current_version = app.package_info().version.to_string();
    let (pubkey, endpoint) = read_configured_updater(&app);
    if pubkey.is_none() || endpoint.is_none() {
        return Err(
            "Updater non ancora configurato: aggiungi la chiave pubblica in tauri.conf.json."
                .to_string(),
        );
    }

    #[cfg(desktop)]
    {
        let updater = app
            .updater()
            .map_err(|e| format!("Impossibile inizializzare l'updater: {e}"))?;
        let found = updater
            .check()
            .await
            .map_err(|e| format!("Controllo aggiornamenti fallito: {e}"))?;

        if let Some(update) = found {
            Ok(UpdateCheckResult {
                available: true,
                current_version: update.current_version,
                version: Some(update.version),
                date: update.date.map(|d| d.to_string()),
                body: update.body,
            })
        } else {
            Ok(UpdateCheckResult {
                available: false,
                current_version,
                version: None,
                date: None,
                body: None,
            })
        }
    }

    #[cfg(not(desktop))]
    {
        let _ = current_version;
        Err("Aggiornamento automatico disponibile solo su desktop.".to_string())
    }
}

#[tauri::command]
pub async fn install_available_update(app: AppHandle) -> Result<(), String> {
    let (pubkey, endpoint) = read_configured_updater(&app);
    if pubkey.is_none() || endpoint.is_none() {
        return Err(
            "Updater non ancora configurato: aggiungi la chiave pubblica in tauri.conf.json."
                .to_string(),
        );
    }

    if UPDATE_IN_PROGRESS
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Err("Un aggiornamento è già in corso.".to_string());
    }
    let _guard = UpdateFlagGuard;

    #[cfg(desktop)]
    {
        let updater = app
            .updater()
            .map_err(|e| format!("Impossibile inizializzare l'updater: {e}"))?;
        let Some(update) = updater
            .check()
            .await
            .map_err(|e| format!("Verifica aggiornamento fallita: {e}"))?
        else {
            return Err("Nessun nuovo aggiornamento disponibile.".to_string());
        };

        let mut downloaded: u64 = 0;
        let app_prog = app.clone();
        let app_done = app.clone();
        update
            .download_and_install(
                move |chunk_len, content_len| {
                    downloaded = downloaded.saturating_add(chunk_len as u64);
                    let _ = app_prog.emit(
                        "updater:progress",
                        UpdateProgressEvent {
                            phase: "downloading".to_string(),
                            downloaded,
                            total: content_len,
                        },
                    );
                },
                move || {
                    let _ = app_done.emit(
                        "updater:progress",
                        UpdateProgressEvent {
                            phase: "installing".to_string(),
                            downloaded: 0,
                            total: None,
                        },
                    );
                },
            )
            .await
            .map_err(|e| format!("Errore download/installazione aggiornamento: {e}"))?;

        Ok(())
    }

    #[cfg(not(desktop))]
    {
        Err("Aggiornamento automatico disponibile solo su desktop.".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::{extract_updater_config, is_valid_updater_pubkey};
    use serde_json::json;

    #[test]
    fn validates_updater_pubkey_and_skips_placeholders() {
        assert!(!is_valid_updater_pubkey(""));
        assert!(!is_valid_updater_pubkey("   "));
        assert!(!is_valid_updater_pubkey("<INCOLLA_PUBKEY>"));
        assert!(!is_valid_updater_pubkey("troppocorta"));
        assert!(!is_valid_updater_pubkey("chiave con spazi molto lunga"));
        assert!(is_valid_updater_pubkey(
            "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk="
        ));
    }

    #[test]
    fn extracts_updater_config_from_plugins_json() {
        let empty = json!({});
        assert_eq!(extract_updater_config(&empty), (None, None));

        let unconfigured = json!({
            "updater": {
                "pubkey": "",
                "endpoints": ["https://github.com/example/app/releases/latest/download/latest.json"]
            }
        });
        assert_eq!(
            extract_updater_config(&unconfigured),
            (
                None,
                Some("https://github.com/example/app/releases/latest/download/latest.json".into())
            )
        );

        let insecure = json!({
            "updater": {
                "pubkey": "ABCDEF1234567890ABCDEF1234567890",
                "endpoints": ["http://example.com/latest.json"]
            }
        });
        assert_eq!(
            extract_updater_config(&insecure),
            (Some("ABCDEF1234567890ABCDEF1234567890".into()), None)
        );
    }
}
