use super::helpers::{
    calc_savings_pct, cancelled_result, emit_file_tool_progress, ensure_extension,
    file_display_name, format_bytes, resolve_batch_output_dir, resolve_single_output_target,
};
use super::models::FileToolResult;
use super::rename::sanitize_windows_filename_part;
use crate::plugins::dropshelf::pick_save_file_with_dialog;
use chrono::Local;
use std::ffi::OsString;
use std::fs;
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::AppHandle;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

const SUPPORTED_ARCHIVE_SUFFIXES: &[&str] = &[
    ".tar.gz",
    ".tar.bz2",
    ".tar.xz",
    ".zip",
    ".tar",
    ".tgz",
    ".tbz2",
    ".txz",
];

const MAX_DIR_SCAN_DEPTH: u8 = 16;

fn strip_supported_archive_suffix(name: &str) -> Option<&str> {
    let trimmed = name.trim();
    let lower = trimmed.to_ascii_lowercase();
    for suffix in SUPPORTED_ARCHIVE_SUFFIXES {
        if lower.ends_with(suffix) && trimmed.len() >= suffix.len() {
            let cut = trimmed.len() - suffix.len();
            if trimmed.is_char_boundary(cut) {
                return Some(&trimmed[..cut]);
            }
        }
    }
    None
}

pub(super) fn is_supported_archive_name(name: &str) -> bool {
    let lower = name.trim().to_ascii_lowercase();
    SUPPORTED_ARCHIVE_SUFFIXES
        .iter()
        .any(|suffix| lower.ends_with(suffix))
}

pub(super) fn archive_extract_folder_name(file_name: &str) -> String {
    let raw_stem = strip_supported_archive_suffix(file_name).unwrap_or(file_name);
    let sanitized = sanitize_windows_filename_part(raw_stem.trim());
    let clean = sanitized.trim_matches(|c: char| c == ' ' || c == '.');
    if clean.is_empty() {
        "Archivio_estratto".to_string()
    } else {
        clean.to_string()
    }
}

pub(super) fn sanitize_archive_stem(raw: &str, fallback_stem: &str) -> String {
    let trimmed = raw.trim();
    let without_zip = if trimmed.to_ascii_lowercase().ends_with(".zip") && trimmed.len() >= 4 {
        let cut = trimmed.len() - 4;
        if trimmed.is_char_boundary(cut) {
            &trimmed[..cut]
        } else {
            trimmed
        }
    } else {
        trimmed
    };
    let sanitized = sanitize_windows_filename_part(without_zip.trim());
    let clean = sanitized.trim_matches(|c: char| c == ' ' || c == '.');
    if clean.is_empty() {
        fallback_stem.to_string()
    } else {
        clean.to_string()
    }
}

pub(super) fn unique_output_dir(parent: &Path, base_name: &str) -> PathBuf {
    let candidate = parent.join(base_name);
    if !candidate.exists() {
        return candidate;
    }
    for i in 1..10_000u32 {
        let next = parent.join(format!("{base_name}_{i}"));
        if !next.exists() {
            return next;
        }
    }
    let stamp = Local::now().format("%H%M%S");
    parent.join(format!("{base_name}_{stamp}"))
}

pub(super) fn build_compress_zip_args(zip_file: &Path, inputs: &[PathBuf]) -> Vec<OsString> {
    let mut args = vec![
        OsString::from("-a"),
        OsString::from("-c"),
        OsString::from("-f"),
        zip_file.as_os_str().to_os_string(),
    ];
    for p in inputs {
        if let Some(name) = p.file_name() {
            let parent = p
                .parent()
                .filter(|d| !d.as_os_str().is_empty())
                .unwrap_or_else(|| Path::new("."));
            args.push(OsString::from("-C"));
            args.push(parent.as_os_str().to_os_string());
            args.push(name.to_os_string());
        }
    }
    args
}

pub(super) fn build_extract_archive_args(archive_file: &Path, dest_dir: &Path) -> Vec<OsString> {
    vec![
        OsString::from("-x"),
        OsString::from("-f"),
        archive_file.as_os_str().to_os_string(),
        OsString::from("-C"),
        dest_dir.as_os_str().to_os_string(),
    ]
}

fn path_size_bytes(path: &Path, depth: u8) -> u64 {
    if depth > MAX_DIR_SCAN_DEPTH {
        return 0;
    }
    let Ok(meta) = fs::symlink_metadata(path) else {
        return 0;
    };
    if meta.file_type().is_symlink() {
        return 0;
    }
    if meta.is_file() {
        return meta.len();
    }
    if meta.is_dir() {
        let Ok(entries) = fs::read_dir(path) else {
            return 0;
        };
        let mut total = 0u64;
        for entry in entries.flatten() {
            total = total.saturating_add(path_size_bytes(&entry.path(), depth + 1));
        }
        return total;
    }
    0
}

fn count_dir_entries(dir: &Path) -> usize {
    fs::read_dir(dir).map(|it| it.flatten().count()).unwrap_or(0)
}

fn run_tar_command(args: &[OsString]) -> Result<(), String> {
    let mut cmd = Command::new("tar.exe");
    cmd.args(args);
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let output = cmd
        .output()
        .map_err(|e| format!("Errore avvio tar.exe nativo di Windows: {e}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            "Operazione tar.exe non riuscita (archivio danneggiato, protetto da password o formato non supportato)".to_string()
        } else {
            stderr
        });
    }
    Ok(())
}

pub(super) async fn create_zip_archive(
    paths: Vec<String>,
    archive_name: String,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    tokio::task::spawn_blocking(move || {
        let valid_paths: Vec<PathBuf> = paths
            .into_iter()
            .map(PathBuf::from)
            .filter(|p| p.exists())
            .collect();
        if valid_paths.is_empty() {
            return Err("Nessun file o cartella valida da comprimere".to_string());
        }

        let total = valid_paths.len();
        let total_before: u64 = valid_paths
            .iter()
            .map(|p| path_size_bytes(p, 0))
            .fold(0u64, u64::saturating_add);

        let preferred_parent = valid_paths[0]
            .parent()
            .filter(|d| !d.as_os_str().is_empty())
            .map(PathBuf::from);
        let stamp = Local::now().format("%Y-%m-%d_%H%M%S");
        let default_fallback = if total == 1 {
            let single_stem = valid_paths[0]
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| format!("Archivio_{stamp}"));
            sanitize_archive_stem(&single_stem, &format!("Archivio_{stamp}"))
        } else {
            format!("Archivio_{stamp}")
        };
        let default_stem = if archive_name.trim().is_empty() {
            default_fallback
        } else {
            sanitize_archive_stem(&archive_name, &default_fallback)
        };

        let Some((mut out_path, mut used_dialog)) = resolve_single_output_target(
            preferred_parent.as_deref(),
            &default_stem,
            "zip",
            "Scegli dove salvare l'archivio ZIP",
            "Archivio ZIP (*.zip)|*.zip",
        ) else {
            return Ok(cancelled_result(total_before, Vec::new()));
        };

        emit_file_tool_progress(
            &app,
            "archive",
            1,
            total.max(1),
            &file_display_name(&out_path),
        );

        let args = build_compress_zip_args(&out_path, &valid_paths);
        if let Err(err) = run_tar_command(&args) {
            let _ = fs::remove_file(&out_path);
            if !used_dialog {
                let default_name = format!("{default_stem}.zip");
                if let Some(chosen) = pick_save_file_with_dialog(
                    "Impossibile salvare nella cartella d'origine: scegli dove salvare lo ZIP",
                    "Archivio ZIP (*.zip)|*.zip",
                    &default_name,
                    "zip",
                ) {
                    let chosen_zip = ensure_extension(chosen, "zip");
                    let retry_args = build_compress_zip_args(&chosen_zip, &valid_paths);
                    if let Err(retry_err) = run_tar_command(&retry_args) {
                        let _ = fs::remove_file(&chosen_zip);
                        return Err(format!("Errore creazione ZIP: {retry_err}"));
                    }
                    out_path = chosen_zip;
                    used_dialog = true;
                } else {
                    return Ok(cancelled_result(total_before, Vec::new()));
                }
            } else {
                return Err(format!("Errore creazione ZIP: {err}"));
            }
        }

        if !out_path.exists() {
            return Err("Impossibile verificare l'archivio ZIP creato".to_string());
        }

        emit_file_tool_progress(
            &app,
            "archive",
            total.max(1),
            total.max(1),
            &file_display_name(&out_path),
        );

        let dst_size = fs::metadata(&out_path).map(|m| m.len()).unwrap_or(0);
        let savings = calc_savings_pct(total_before, dst_size);
        let delta = if savings >= 0 {
            format!("−{savings}%")
        } else {
            format!("+{}%", -savings)
        };
        let dest_note = if used_dialog {
            " · cartella scelta"
        } else {
            ""
        };
        let dir_str = out_path.parent().map(|d| d.to_string_lossy().to_string());

        Ok(FileToolResult {
            processed_count: total,
            failed_count: 0,
            output_paths: vec![out_path.to_string_lossy().to_string()],
            output_dir: dir_str,
            total_before_bytes: total_before,
            total_after_bytes: dst_size,
            savings_percent: savings,
            message: format!(
                "ZIP creato con {total} {} ({} → {} · {delta}{dest_note})",
                if total == 1 { "elemento" } else { "elementi" },
                format_bytes(total_before),
                format_bytes(dst_size)
            ),
            errors: Vec::new(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

pub(super) async fn extract_archive_files(
    paths: Vec<String>,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    tokio::task::spawn_blocking(move || {
        let valid_archives: Vec<PathBuf> = paths
            .into_iter()
            .map(PathBuf::from)
            .filter(|p| {
                p.exists() && p.is_file() && is_supported_archive_name(&file_display_name(p))
            })
            .collect();
        if valid_archives.is_empty() {
            return Err(
                "Nessun archivio supportato trovato (ZIP, TAR, TGZ, TAR.GZ)".to_string(),
            );
        }

        let total = valid_archives.len();
        let mut processed_count = 0usize;
        let mut total_before = 0u64;
        let mut total_after = 0u64;
        let mut total_items = 0usize;
        let mut output_paths: Vec<String> = Vec::new();
        let mut errors: Vec<String> = Vec::new();
        let mut fallback_dir: Option<PathBuf> = None;
        let mut last_parent: Option<String> = None;
        let mut used_fallback = false;

        for (idx, src) in valid_archives.iter().enumerate() {
            let display = file_display_name(src);
            emit_file_tool_progress(&app, "archive", idx + 1, total, &display);
            let src_size = fs::metadata(src).map(|m| m.len()).unwrap_or(0);
            total_before = total_before.saturating_add(src_size);

            let preferred_parent = src
                .parent()
                .filter(|d| !d.as_os_str().is_empty())
                .map(PathBuf::from);
            let Some((target_parent, is_fb)) = resolve_batch_output_dir(
                preferred_parent.as_deref(),
                &mut fallback_dir,
                "Scegli dove estrarre gli archivi",
            ) else {
                return Ok(cancelled_result(total_before, errors));
            };
            if is_fb {
                used_fallback = true;
            }

            let folder_name = archive_extract_folder_name(&display);
            let dest_dir = unique_output_dir(&target_parent, &folder_name);
            if let Err(err) = fs::create_dir_all(&dest_dir) {
                errors.push(format!("{display}: impossibile creare cartella ({err})"));
                continue;
            }

            let args = build_extract_archive_args(src, &dest_dir);
            if let Err(err) = run_tar_command(&args) {
                let _ = fs::remove_dir(&dest_dir);
                errors.push(format!("{display}: {err}"));
                continue;
            }

            let extracted_size = path_size_bytes(&dest_dir, 0);
            let entries = count_dir_entries(&dest_dir);
            total_after = total_after.saturating_add(extracted_size);
            total_items = total_items.saturating_add(entries);
            processed_count += 1;
            last_parent = Some(target_parent.to_string_lossy().to_string());
            output_paths.push(dest_dir.to_string_lossy().to_string());
        }

        let failed_count = errors.len();
        let output_dir = if output_paths.len() == 1 {
            output_paths.first().cloned()
        } else {
            last_parent
        };
        let dest_note = if used_fallback {
            " · cartella scelta"
        } else {
            ""
        };
        let message = if processed_count == 0 {
            "Nessun archivio estratto".to_string()
        } else if processed_count == 1 {
            format!(
                "Archivio estratto ({total_items} {} · {}{dest_note})",
                if total_items == 1 {
                    "elemento"
                } else {
                    "elementi"
                },
                format_bytes(total_after)
            )
        } else {
            format!(
                "{processed_count} archivi estratti ({total_items} elementi · {}{dest_note})",
                format_bytes(total_after)
            )
        };

        Ok(FileToolResult {
            processed_count,
            failed_count,
            output_paths,
            output_dir,
            total_before_bytes: total_before,
            total_after_bytes: total_after,
            savings_percent: 0,
            message,
            errors,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recognizes_supported_archive_extensions() {
        assert!(is_supported_archive_name("backup.zip"));
        assert!(is_supported_archive_name("FOTO.ZIP"));
        assert!(is_supported_archive_name("logs.tar.gz"));
        assert!(is_supported_archive_name("bundle.tgz"));
        assert!(is_supported_archive_name("dump.tar.xz"));
        assert!(!is_supported_archive_name("report.pdf"));
        assert!(!is_supported_archive_name("foto.jpg"));
    }

    #[test]
    fn derives_clean_extract_folder_names() {
        assert_eq!(archive_extract_folder_name("progetto.zip"), "progetto");
        assert_eq!(archive_extract_folder_name("backup.tar.gz"), "backup");
        assert_eq!(
            archive_extract_folder_name("Vacanzè_2026.ZIP"),
            "Vacanzè_2026"
        );
        assert_eq!(archive_extract_folder_name("a:b?c.zip"), "a_b_c");
        assert_eq!(archive_extract_folder_name(".zip"), "Archivio_estratto");
    }

    #[test]
    fn sanitizes_archive_stem_and_strips_zip_extension() {
        assert_eq!(sanitize_archive_stem("backup.zip", "def"), "backup");
        assert_eq!(sanitize_archive_stem("Report:2026*.", "def"), "Report_2026_");
        assert_eq!(sanitize_archive_stem("   .zip ", "Archivio"), "Archivio");
    }

    #[test]
    fn builds_tar_compress_and_extract_argument_lists() {
        let zip = PathBuf::from("out/test.zip");
        let inputs = vec![PathBuf::from("dir_a/one.txt"), PathBuf::from("two.txt")];
        let c_args = build_compress_zip_args(&zip, &inputs);
        assert_eq!(c_args[0], OsString::from("-a"));
        assert_eq!(c_args[1], OsString::from("-c"));
        assert_eq!(c_args[2], OsString::from("-f"));
        assert_eq!(c_args[3], OsString::from("out/test.zip"));
        assert_eq!(c_args[4], OsString::from("-C"));
        assert_eq!(c_args[5], OsString::from("dir_a"));
        assert_eq!(c_args[6], OsString::from("one.txt"));
        assert_eq!(c_args[7], OsString::from("-C"));
        assert_eq!(c_args[8], OsString::from("."));
        assert_eq!(c_args[9], OsString::from("two.txt"));

        let dest = PathBuf::from("out/extracted");
        let x_args = build_extract_archive_args(&zip, &dest);
        assert_eq!(
            x_args,
            vec![
                OsString::from("-x"),
                OsString::from("-f"),
                OsString::from("out/test.zip"),
                OsString::from("-C"),
                OsString::from("out/extracted"),
            ]
        );
    }

    #[test]
    fn creates_unique_extract_directory_suffix_when_exists() {
        let tmp = std::env::temp_dir().join(format!("wdi_archive_test_{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        fs::create_dir_all(tmp.join("bundle")).unwrap();
        let next = unique_output_dir(&tmp, "bundle");
        assert_eq!(next.file_name().unwrap(), "bundle_1");
        let _ = fs::remove_dir_all(&tmp);
    }
}
