use super::helpers::{
    cancelled_result, emit_file_tool_progress, file_display_name, resolve_batch_output_dir,
};
use super::models::{BatchRenameOptions, FileToolResult};
use chrono::Local;
use std::collections::BTreeSet;
use std::fs;
use std::path::PathBuf;
use tauri::AppHandle;

pub(super) fn sanitize_windows_filename_part(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            _ => c,
        })
        .collect()
}

fn compute_renamed_stem(
    orig_stem: &str,
    index: usize,
    total: usize,
    date_str: &str,
    opts: &BatchRenameOptions,
) -> String {
    let mut core = if opts.keep_original_name {
        if !opts.find_text.is_empty() {
            orig_stem.replace(&opts.find_text, &opts.replace_text)
        } else {
            orig_stem.to_string()
        }
    } else {
        String::new()
    };

    let num_part = if opts.use_numbering {
        let width = if total >= 100 { 3 } else { 2 };
        let val = opts.start_number.saturating_add(index as u32);
        format!("{val:0width$}")
    } else {
        String::new()
    };

    let mut result = String::new();
    if opts.add_date_prefix {
        result.push_str(date_str);
        result.push('_');
    }
    if !opts.prefix.is_empty() {
        result.push_str(&opts.prefix);
    }
    if !core.is_empty() {
        result.push_str(&core);
    }
    if !num_part.is_empty() {
        if !result.is_empty()
            && !result.ends_with('_')
            && !result.ends_with('-')
            && !result.ends_with(' ')
        {
            result.push('_');
        }
        result.push_str(&num_part);
    }
    if !opts.suffix.is_empty() {
        result.push_str(&opts.suffix);
    }

    let cleaned = sanitize_windows_filename_part(result.trim());
    if cleaned.is_empty() {
        core = if orig_stem.is_empty() {
            format!("file_{}", index + 1)
        } else {
            orig_stem.to_string()
        };
        core
    } else {
        cleaned
    }
}

pub(super) async fn batch_rename_files(
    paths: Vec<String>,
    options: BatchRenameOptions,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    if paths.is_empty() {
        return Err("Nessun file selezionato".to_string());
    }

    tokio::task::spawn_blocking(move || {
        let date_str = Local::now().format("%Y-%m-%d").to_string();
        let total = paths.len();
        let mut inplace_plan: Vec<(PathBuf, PathBuf, PathBuf)> = Vec::new();
        let mut copy_plan: Vec<(PathBuf, PathBuf)> = Vec::new();
        let mut fallback_dir_cache: Option<PathBuf> = None;
        let mut errors: Vec<String> = Vec::new();
        let mut last_dir: Option<String> = None;
        let mut reserved_targets: BTreeSet<String> = BTreeSet::new();
        let mut cancelled = false;

        // Fase 1: usa la cartella di origine se scrivibile (rinomina sul posto), altrimenti chiede dove copiare con i nuovi nomi
        for (idx, raw) in paths.iter().enumerate() {
            let src = PathBuf::from(raw);
            emit_file_tool_progress(&app, "rename", idx + 1, total, &file_display_name(&src));
            if !src.exists() {
                errors.push(format!("{}: file non trovato", file_display_name(&src)));
                continue;
            }
            let Some((target_dir, is_copy_fallback)) = resolve_batch_output_dir(
                src.parent(),
                &mut fallback_dir_cache,
                "Cartella origine protetta: scegli dove salvare i file rinominati",
            ) else {
                cancelled = true;
                break;
            };

            let orig_stem = src
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_default();
            let ext = src
                .extension()
                .map(|e| e.to_string_lossy().to_string())
                .unwrap_or_default();

            let new_stem = compute_renamed_stem(&orig_stem, idx, total, &date_str, &options);
            let mut dst = if ext.is_empty() {
                target_dir.join(&new_stem)
            } else {
                target_dir.join(format!("{new_stem}.{ext}"))
            };

            let src_low = src.to_string_lossy().to_lowercase();
            let mut dst_low = dst.to_string_lossy().to_lowercase();

            if !is_copy_fallback && dst_low == src_low {
                continue; // Nome invariato nella stessa cartella
            }

            if (dst.exists() && dst_low != src_low) || reserved_targets.contains(&dst_low) {
                for n in 1..10_000u32 {
                    dst = if ext.is_empty() {
                        target_dir.join(format!("{new_stem}_{n}"))
                    } else {
                        target_dir.join(format!("{new_stem}_{n}.{ext}"))
                    };
                    dst_low = dst.to_string_lossy().to_lowercase();
                    if !dst.exists() && !reserved_targets.contains(&dst_low) {
                        break;
                    }
                }
            }
            reserved_targets.insert(dst_low);
            last_dir = Some(target_dir.to_string_lossy().to_string());

            if is_copy_fallback {
                copy_plan.push((src, dst));
            } else {
                let tmp = target_dir.join(format!(
                    ".__wdi_rename_tmp_{}_{idx}__",
                    Local::now().timestamp_millis()
                ));
                inplace_plan.push((src, tmp, dst));
            }
        }

        if cancelled && inplace_plan.is_empty() && copy_plan.is_empty() {
            return Ok(cancelled_result(0, errors));
        }

        if inplace_plan.is_empty() && copy_plan.is_empty() {
            return Ok(FileToolResult {
                processed_count: 0,
                failed_count: errors.len(),
                output_paths: Vec::new(),
                output_dir: last_dir,
                total_before_bytes: 0,
                total_after_bytes: 0,
                savings_percent: 0,
                message: "Nessuna rinomina necessaria (nomi invariati)".to_string(),
                errors,
            });
        }

        let mut output_paths = Vec::new();
        let mut renamed_in_place = 0usize;
        let mut copied_to_fallback = 0usize;

        // Fase 2A: rinomina sicura in due passaggi per i file nella cartella di origine
        let mut staged: Vec<(PathBuf, PathBuf, PathBuf)> = Vec::new();
        for (src, tmp, dst) in inplace_plan {
            match fs::rename(&src, &tmp) {
                Ok(()) => staged.push((src, tmp, dst)),
                Err(e) => {
                    // Se la rinomina sul posto fallisce (permessi/blocco), ripiega su copia in cartella scelta
                    if let Some((alt_dir, _)) = resolve_batch_output_dir(
                        None,
                        &mut fallback_dir_cache,
                        "Impossibile rinominare nella cartella d'origine: scegli dove salvare la copia",
                    ) {
                        let fname = dst.file_name().unwrap_or_else(|| std::ffi::OsStr::new("file"));
                        let alt_dst = alt_dir.join(fname);
                        match fs::copy(&src, &alt_dst) {
                            Ok(_) => {
                                last_dir = Some(alt_dir.to_string_lossy().to_string());
                                copied_to_fallback += 1;
                                output_paths.push(alt_dst.to_string_lossy().to_string());
                            }
                            Err(ce) => errors.push(format!("{}: {ce}", file_display_name(&src))),
                        }
                    } else {
                        errors.push(format!("{}: {e}", file_display_name(&src)));
                    }
                }
            }
        }

        for (src, tmp, dst) in staged {
            match fs::rename(&tmp, &dst) {
                Ok(()) => {
                    renamed_in_place += 1;
                    output_paths.push(dst.to_string_lossy().to_string());
                }
                Err(e) => {
                    let _ = fs::rename(&tmp, &src);
                    errors.push(format!("{}: {e}", file_display_name(&dst)));
                }
            }
        }

        // Fase 2B: copia con nuovo nome per file provenienti da cartelle non scrivibili
        for (src, dst) in copy_plan {
            match fs::copy(&src, &dst) {
                Ok(_) => {
                    copied_to_fallback += 1;
                    output_paths.push(dst.to_string_lossy().to_string());
                }
                Err(e) => errors.push(format!("{}: {e}", file_display_name(&src))),
            }
        }

        let processed_count = output_paths.len();
        let message = if copied_to_fallback > 0 && renamed_in_place > 0 {
            format!(
                "{renamed_in_place} rinominati in origine · {copied_to_fallback} copiati nella cartella scelta"
            )
        } else if copied_to_fallback > 0 {
            format!("{copied_to_fallback} file salvati con il nuovo nome nella cartella scelta")
        } else {
            format!("{renamed_in_place} file rinominati nella cartella d'origine")
        };

        Ok(FileToolResult {
            processed_count,
            failed_count: errors.len(),
            output_paths,
            output_dir: last_dir,
            total_before_bytes: 0,
            total_after_bytes: 0,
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
    fn sanitizes_windows_filename_chars() {
        assert_eq!(
            sanitize_windows_filename_part(r#"a<b>c:d"e/f\g|h?i*j"#),
            "a_b_c_d_e_f_g_h_i_j"
        );
    }

    #[test]
    fn computes_renamed_stem_with_date_prefix_replace_and_numbering() {
        let opts = BatchRenameOptions {
            prefix: "foto_".to_string(),
            suffix: "_ok".to_string(),
            add_date_prefix: true,
            find_text: "old".to_string(),
            replace_text: "new".to_string(),
            use_numbering: true,
            start_number: 5,
            keep_original_name: true,
        };
        assert_eq!(
            compute_renamed_stem("old_vacanza", 2, 10, "2026-12-19", &opts),
            "2026-12-19_foto_new_vacanza_07_ok"
        );
        assert_eq!(
            compute_renamed_stem("old_vacanza", 2, 120, "2026-12-19", &opts),
            "2026-12-19_foto_new_vacanza_007_ok"
        );
    }
}
