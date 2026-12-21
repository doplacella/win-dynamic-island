use super::dropshelf::{pick_files_with_dialog, pick_folder_with_dialog};
use serde::Serialize;
use std::path::Path;
use url::Url;
use windows::core::{w, HSTRING};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LauncherPickResult {
    pub path: String,
    pub label: String,
    pub kind: String,
}

fn is_url_scheme_like(raw: &str) -> bool {
    if let Some((scheme, _)) = raw.split_once(':') {
        // Esclude le lettere di unità Windows (es. C:\...)
        scheme.len() > 1 && scheme.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '+' | '-' | '.'))
    } else {
        false
    }
}

fn validate_custom_launcher_target(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.contains(['\0', '\r', '\n']) {
        return Err("Percorso o URL non valido.".to_string());
    }

    if is_url_scheme_like(trimmed) {
        let parsed = Url::parse(trimmed).map_err(|_| "URL non valido.".to_string())?;
        if !matches!(parsed.scheme(), "http" | "https") {
            return Err("Sono consentiti solo URL http:// o https:// oppure percorsi locali.".to_string());
        }
        if parsed.host_str().is_none() {
            return Err("URL privo di host valido.".to_string());
        }
        return Ok(trimmed.to_string());
    }

    let p = Path::new(trimmed);
    if !p.exists() {
        return Err("File o cartella non trovati sul PC.".to_string());
    }
    Ok(trimmed.to_string())
}

fn infer_label_from_path(raw: &str) -> String {
    let trimmed = raw.trim();
    if let Ok(parsed) = Url::parse(trimmed) {
        if matches!(parsed.scheme(), "http" | "https") {
            if let Some(host) = parsed.host_str() {
                let clean = host.strip_prefix("www.").unwrap_or(host);
                return clean.to_string();
            }
        }
    }

    let p = Path::new(trimmed);
    if let Some(stem) = p.file_stem().and_then(|s| s.to_str()).filter(|s| !s.trim().is_empty()) {
        return stem.to_string();
    }
    if let Some(name) = p.file_name().and_then(|s| s.to_str()).filter(|s| !s.trim().is_empty()) {
        return name.to_string();
    }
    "Scorciatoia".to_string()
}

#[tauri::command]
pub async fn pick_launcher_target(kind: String) -> Result<Option<LauncherPickResult>, String> {
    let is_folder = kind.trim().eq_ignore_ascii_case("folder");
    let picked = tokio::task::spawn_blocking(move || {
        if is_folder {
            pick_folder_with_dialog("Seleziona una cartella per il Launcher", None)
        } else {
            pick_files_with_dialog(
                "Seleziona un'app o collegamento per il Launcher",
                "App e collegamenti (*.exe;*.lnk;*.bat;*.cmd;*.url;*.msc)|*.exe;*.lnk;*.bat;*.cmd;*.url;*.msc|Tutti i file (*.*)|*.*",
                false,
            )
            .into_iter()
            .next()
        }
    })
    .await
    .map_err(|e| format!("Errore selezione scorciatoia: {e}"))?;

    let Some(path) = picked else {
        return Ok(None);
    };
    let path_str = path.to_string_lossy().to_string();
    let label = infer_label_from_path(&path_str);
    Ok(Some(LauncherPickResult {
        path: path_str,
        label,
        kind: if is_folder {
            "folder".to_string()
        } else {
            "app".to_string()
        },
    }))
}

#[tauri::command]
pub fn launch_custom_target(target_path: String) -> Result<(), String> {
    let valid = validate_custom_launcher_target(&target_path)?;
    let wide = HSTRING::from(valid);
    let res = unsafe {
        ShellExecuteW(None, w!("open"), &wide, None, None, SW_SHOWNORMAL)
    };
    if (res.0 as isize) <= 32 {
        return Err("Impossibile aprire la scorciatoia selezionata.".to_string());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_safe_launcher_urls_and_rejects_dangerous_schemes() {
        assert_eq!(
            validate_custom_launcher_target("https://github.com/doplacella").unwrap(),
            "https://github.com/doplacella"
        );
        assert!(validate_custom_launcher_target("http://example.com").is_ok());
        assert!(validate_custom_launcher_target("javascript:alert(1)").is_err());
        assert!(validate_custom_launcher_target("file:///C:/Windows/win.ini").is_err());
        assert!(validate_custom_launcher_target("data:text/html,hi").is_err());
        assert!(validate_custom_launcher_target("  ").is_err());
        assert!(validate_custom_launcher_target("https://example.com\nfoo").is_err());
        assert!(!is_url_scheme_like(r"C:\Program Files\App\app.exe"));
        assert!(is_url_scheme_like("javascript:void(0)"));
    }

    #[test]
    fn infers_friendly_launcher_labels_from_paths_and_urls() {
        assert_eq!(infer_label_from_path("https://www.github.com/user"), "github.com");
        assert_eq!(infer_label_from_path(r"C:\Tools\Notepad++.exe"), "Notepad++");
        assert_eq!(infer_label_from_path(r"C:\Users\me\Documents"), "Documents");
        assert_eq!(infer_label_from_path(""), "Scorciatoia");
    }
}
