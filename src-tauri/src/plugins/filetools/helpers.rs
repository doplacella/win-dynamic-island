use super::models::{FileToolProgressPayload, FileToolResult};
use crate::plugins::dropshelf::{pick_folder_with_dialog, pick_save_file_with_dialog};
use chrono::Local;
use std::fs::{self, OpenOptions};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter};

pub(super) fn emit_file_tool_progress(
    app: &AppHandle,
    tool: &str,
    current: usize,
    total: usize,
    file_name: &str,
) {
    let safe_total = total.max(1);
    let pct = (((current.min(safe_total) as f64) / (safe_total as f64)) * 100.0)
        .round()
        .clamp(0.0, 100.0) as u8;
    let _ = app.emit(
        "filetools:progress",
        &FileToolProgressPayload {
            tool: tool.to_string(),
            current: current.min(safe_total),
            total: safe_total,
            file_name: file_name.to_string(),
            percent: pct,
        },
    );
}

pub(super) fn format_bytes(bytes: u64) -> String {
    const KB: f64 = 1024.0;
    const MB: f64 = 1024.0 * 1024.0;
    let b = bytes as f64;
    if b >= MB {
        format!("{:.1} MB", b / MB)
    } else if b >= KB {
        format!("{:.0} KB", (b / KB).max(1.0))
    } else {
        format!("{bytes} B")
    }
}

pub(super) fn calc_savings_pct(before: u64, after: u64) -> i32 {
    if before == 0 {
        return 0;
    }
    let diff = (before as f64) - (after as f64);
    ((diff / (before as f64)) * 100.0).round() as i32
}

fn is_dir_writable(dir: &Path) -> bool {
    if !dir.exists() || !dir.is_dir() {
        return false;
    }
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let probe = dir.join(format!(
        ".__wdi_write_probe_{}_{nanos}__",
        std::process::id()
    ));
    match OpenOptions::new().write(true).create_new(true).open(&probe) {
        Ok(f) => {
            drop(f);
            let _ = fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}

pub(super) fn ensure_extension(path: PathBuf, ext: &str) -> PathBuf {
    let clean_ext = ext.trim_start_matches('.').to_ascii_lowercase();
    let has_match = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case(&clean_ext))
        .unwrap_or(false);
    if has_match {
        path
    } else {
        path.with_extension(clean_ext)
    }
}

/// Risolve la destinazione per un singolo file di output: usa la cartella di origine
/// se accessibile in scrittura, altrimenti chiede dove salvare con SaveFileDialog.
pub(super) fn resolve_single_output_target(
    preferred_dir: Option<&Path>,
    default_stem: &str,
    ext: &str,
    dialog_title: &str,
    dialog_filter: &str,
) -> Option<(PathBuf, bool)> {
    if let Some(dir) = preferred_dir {
        if is_dir_writable(dir) {
            return Some((unique_output_path(dir, default_stem, ext), false));
        }
    }
    let default_name = format!("{default_stem}.{}", ext.trim_start_matches('.'));
    let chosen = pick_save_file_with_dialog(dialog_title, dialog_filter, &default_name, ext)?;
    Some((ensure_extension(chosen, ext), true))
}

/// Risolve la cartella per operazioni batch: usa la cartella di origine se scrivibile,
/// altrimenti chiede una volta sola all'utente una cartella alternativa con FolderBrowserDialog.
pub(super) fn resolve_batch_output_dir(
    preferred_dir: Option<&Path>,
    fallback_cache: &mut Option<PathBuf>,
    dialog_title: &str,
) -> Option<(PathBuf, bool)> {
    if let Some(dir) = preferred_dir {
        if is_dir_writable(dir) {
            return Some((dir.to_path_buf(), false));
        }
    }
    if let Some(ref cached) = fallback_cache {
        if is_dir_writable(cached) {
            return Some((cached.clone(), true));
        }
    }
    let chosen = pick_folder_with_dialog(dialog_title, None)?;
    if !is_dir_writable(&chosen) {
        return None;
    }
    *fallback_cache = Some(chosen.clone());
    Some((chosen, true))
}

pub(super) fn cancelled_result(total_before: u64, errors: Vec<String>) -> FileToolResult {
    FileToolResult {
        processed_count: 0,
        failed_count: errors.len(),
        output_paths: Vec::new(),
        output_dir: None,
        total_before_bytes: total_before,
        total_after_bytes: 0,
        savings_percent: 0,
        message: "Salvataggio annullato dall'utente".to_string(),
        errors,
    }
}

pub(super) fn unique_output_path(dir: &Path, stem: &str, ext: &str) -> PathBuf {
    let clean_ext = ext.trim_start_matches('.').to_ascii_lowercase();
    let candidate = dir.join(format!("{stem}.{clean_ext}"));
    if !candidate.exists() {
        return candidate;
    }
    for i in 1..10_000u32 {
        let next = dir.join(format!("{stem}_{i}.{clean_ext}"));
        if !next.exists() {
            return next;
        }
    }
    let stamp = Local::now().format("%H%M%S");
    dir.join(format!("{stem}_{stamp}.{clean_ext}"))
}

pub(super) fn file_display_name(path: &Path) -> String {
    path.file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.to_string_lossy().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_bytes_and_savings_percentage() {
        assert_eq!(format_bytes(512), "512 B");
        assert_eq!(format_bytes(2048), "2 KB");
        assert_eq!(format_bytes(5 * 1024 * 1024), "5.0 MB");
        assert_eq!(calc_savings_pct(0, 100), 0);
        assert_eq!(calc_savings_pct(1000, 750), 25);
        assert_eq!(calc_savings_pct(1000, 1200), -20);
    }
}
