use super::dropshelf::{pick_files_with_dialog, pick_folder_with_dialog, pick_save_file_with_dialog};
use chrono::Local;
use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{DynamicImage, ExtendedColorType, GenericImageView, ImageFormat, ImageReader, Rgb, RgbImage};
use lopdf::{Dictionary, Document, Object, ObjectId};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashMap};
use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileToolProgressPayload {
    pub tool: String,
    pub current: usize,
    pub total: usize,
    pub file_name: String,
    pub percent: u8,
}

fn emit_file_tool_progress(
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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileToolResult {
    pub processed_count: usize,
    pub failed_count: usize,
    pub output_paths: Vec<String>,
    pub output_dir: Option<String>,
    pub total_before_bytes: u64,
    pub total_after_bytes: u64,
    pub savings_percent: i32,
    pub message: String,
    pub errors: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfInfoPayload {
    pub file_path: String,
    pub page_count: usize,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchRenameOptions {
    pub prefix: String,
    pub suffix: String,
    pub add_date_prefix: bool,
    pub find_text: String,
    pub replace_text: String,
    pub use_numbering: bool,
    pub start_number: u32,
    pub keep_original_name: bool,
}

fn format_bytes(bytes: u64) -> String {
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

fn calc_savings_pct(before: u64, after: u64) -> i32 {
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
    let probe = dir.join(format!(".__wdi_write_probe_{}_{nanos}__", std::process::id()));
    match OpenOptions::new().write(true).create_new(true).open(&probe) {
        Ok(f) => {
            drop(f);
            let _ = fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}

fn ensure_extension(path: PathBuf, ext: &str) -> PathBuf {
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
fn resolve_single_output_target(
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
fn resolve_batch_output_dir(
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

fn cancelled_result(total_before: u64, errors: Vec<String>) -> FileToolResult {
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

fn unique_output_path(dir: &Path, stem: &str, ext: &str) -> PathBuf {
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

fn flatten_to_rgb8(img: &DynamicImage) -> RgbImage {
    if !img.color().has_alpha() {
        return img.to_rgb8();
    }
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    let mut rgb = RgbImage::new(w, h);
    for (x, y, px) in rgba.enumerate_pixels() {
        let a = (px[3] as f32) / 255.0;
        let inv = 1.0 - a;
        let r = (px[0] as f32 * a + 255.0 * inv).round().clamp(0.0, 255.0) as u8;
        let g = (px[1] as f32 * a + 255.0 * inv).round().clamp(0.0, 255.0) as u8;
        let b = (px[2] as f32 * a + 255.0 * inv).round().clamp(0.0, 255.0) as u8;
        rgb.put_pixel(x, y, Rgb([r, g, b]));
    }
    rgb
}

fn encode_jpeg_bytes(img: &DynamicImage, quality: u8) -> Result<Vec<u8>, String> {
    let rgb = flatten_to_rgb8(img);
    let mut buf: Vec<u8> = Vec::new();
    let mut encoder = JpegEncoder::new_with_quality(&mut buf, quality.clamp(10, 100));
    encoder
        .encode(
            rgb.as_raw(),
            rgb.width(),
            rgb.height(),
            ExtendedColorType::Rgb8,
        )
        .map_err(|e| format!("Errore codifica JPEG: {e}"))?;
    Ok(buf)
}

fn parse_target_format(fmt: &str) -> Result<(ImageFormat, &'static str), String> {
    match fmt.trim().to_ascii_lowercase().as_str() {
        "jpg" | "jpeg" => Ok((ImageFormat::Jpeg, "jpg")),
        "png" => Ok((ImageFormat::Png, "png")),
        "webp" => Ok((ImageFormat::WebP, "webp")),
        "bmp" => Ok((ImageFormat::Bmp, "bmp")),
        other => Err(format!("Formato non supportato: {other}")),
    }
}

fn write_image_to_path(
    img: &DynamicImage,
    out_path: &Path,
    format: ImageFormat,
    quality: u8,
) -> Result<(), String> {
    match format {
        ImageFormat::Jpeg => {
            let bytes = encode_jpeg_bytes(img, quality)?;
            fs::write(out_path, bytes).map_err(|e| format!("Errore scrittura file: {e}"))
        }
        other => {
            let mut file =
                File::create(out_path).map_err(|e| format!("Errore creazione file: {e}"))?;
            img.write_to(&mut file, other)
                .map_err(|e| format!("Errore salvataggio immagine: {e}"))
        }
    }
}

fn is_image_path(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| {
            matches!(
                e.to_ascii_lowercase().as_str(),
                "png" | "jpg" | "jpeg" | "bmp" | "webp"
            )
        })
        .unwrap_or(false)
}

fn file_display_name(path: &Path) -> String {
    path.file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn pick_files_for_tool(mode: String) -> Result<Vec<String>, String> {
    let paths = tokio::task::spawn_blocking(move || match mode.as_str() {
        "images" => pick_files_with_dialog(
            "Seleziona immagini",
            "Immagini (*.jpg;*.jpeg;*.png;*.webp;*.bmp)|*.jpg;*.jpeg;*.png;*.webp;*.bmp|Tutti i file (*.*)|*.*",
            true,
        ),
        "pdf" => pick_files_with_dialog(
            "Seleziona file PDF",
            "Documenti PDF (*.pdf)|*.pdf|Tutti i file (*.*)|*.*",
            true,
        ),
        _ => pick_files_with_dialog(
            "Seleziona file",
            "Tutti i file (*.*)|*.*",
            true,
        ),
    })
    .await
    .map_err(|e| e.to_string())?;

    Ok(paths
        .into_iter()
        .map(|p| p.to_string_lossy().to_string())
        .collect())
}

#[tauri::command]
pub fn open_folder_path(folder_path: String) {
    let p = Path::new(&folder_path);
    if !p.exists() {
        return;
    }
    let dir = if p.is_file() {
        p.parent().unwrap_or(p)
    } else {
        p
    };
    let _ = Command::new("explorer").arg(dir).spawn();
}

#[tauri::command]
pub async fn resize_compress_images(
    paths: Vec<String>,
    scale_percent: u32,
    quality_percent: u8,
    convert_to_jpeg: bool,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    if paths.is_empty() {
        return Err("Nessuna immagine selezionata".to_string());
    }
    let scale = (scale_percent.clamp(10, 100) as f64) / 100.0;
    let quality = quality_percent.clamp(10, 100);

    tokio::task::spawn_blocking(move || {
        let total_files = paths.len();
        let mut processed_count = 0usize;
        let mut failed_count = 0usize;
        let mut output_paths = Vec::new();
        let mut errors = Vec::new();
        let mut total_before = 0u64;
        let mut total_after = 0u64;
        let mut last_dir: Option<String> = None;
        let mut fallback_dir_cache: Option<PathBuf> = None;
        let mut used_fallback = false;
        let mut cancelled = false;

        for (idx, raw) in paths.into_iter().enumerate() {
            let p = PathBuf::from(&raw);
            emit_file_tool_progress(&app, "resize", idx + 1, total_files, &file_display_name(&p));
            if !p.exists() || !p.is_file() || !is_image_path(&p) {
                failed_count += 1;
                errors.push(format!("{}: formato immagine non valido o mancante", file_display_name(&p)));
                continue;
            }

            let Some((dest_dir, is_alt)) = resolve_batch_output_dir(
                p.parent(),
                &mut fallback_dir_cache,
                "Cartella origine non scrivibile: scegli dove salvare le immagini ridimensionate",
            ) else {
                cancelled = true;
                break;
            };
            if is_alt {
                used_fallback = true;
            }

            let src_size = fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
            let stem = p
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| "immagine".to_string());
            let orig_ext = p
                .extension()
                .map(|e| e.to_string_lossy().to_ascii_lowercase())
                .unwrap_or_else(|| "jpg".to_string());

            let img = match ImageReader::open(&p)
                .map_err(|e| e.to_string())
                .and_then(|r| r.with_guessed_format().map_err(|e| e.to_string()))
                .and_then(|r| r.decode().map_err(|e| e.to_string()))
            {
                Ok(im) => im,
                Err(e) => {
                    failed_count += 1;
                    errors.push(format!("{}: {e}", file_display_name(&p)));
                    continue;
                }
            };

            let (orig_w, orig_h) = img.dimensions();
            let final_img = if scale_percent < 100 {
                let new_w = ((orig_w as f64) * scale).round().max(1.0) as u32;
                let new_h = ((orig_h as f64) * scale).round().max(1.0) as u32;
                img.resize(new_w, new_h, FilterType::Lanczos3)
            } else {
                img
            };

            let (target_fmt, target_ext) = if convert_to_jpeg || orig_ext == "jpg" || orig_ext == "jpeg" {
                (ImageFormat::Jpeg, "jpg")
            } else {
                parse_target_format(&orig_ext).unwrap_or((ImageFormat::Png, "png"))
            };

            let suffix = if scale_percent < 100 {
                format!("_{scale_percent}pct")
            } else {
                format!("_q{quality}")
            };
            let out_stem = format!("{stem}{suffix}");
            let mut out_path = unique_output_path(&dest_dir, &out_stem, target_ext);
            let mut final_dir = dest_dir.clone();

            let mut write_res = write_image_to_path(&final_img, &out_path, target_fmt, quality);
            if write_res.is_err() && !is_alt {
                if let Some((alt_dir, _)) = resolve_batch_output_dir(
                    None,
                    &mut fallback_dir_cache,
                    "Impossibile salvare nella cartella d'origine: scegli un'altra cartella",
                ) {
                    used_fallback = true;
                    out_path = unique_output_path(&alt_dir, &out_stem, target_ext);
                    final_dir = alt_dir;
                    write_res = write_image_to_path(&final_img, &out_path, target_fmt, quality);
                } else {
                    cancelled = true;
                    break;
                }
            }

            match write_res {
                Ok(()) => {
                    let dst_size = fs::metadata(&out_path).map(|m| m.len()).unwrap_or(0);
                    total_before += src_size;
                    total_after += dst_size;
                    processed_count += 1;
                    last_dir = Some(final_dir.to_string_lossy().to_string());
                    output_paths.push(out_path.to_string_lossy().to_string());
                }
                Err(e) => {
                    failed_count += 1;
                    errors.push(format!("{}: {e}", file_display_name(&p)));
                }
            }
        }

        if cancelled && processed_count == 0 {
            return Ok(cancelled_result(total_before, errors));
        }

        let savings = calc_savings_pct(total_before, total_after);
        let msg = if processed_count > 0 {
            let delta = if savings >= 0 {
                format!("−{savings}%")
            } else {
                format!("+{}%", -savings)
            };
            let dest_note = if used_fallback {
                " · cartella scelta"
            } else {
                ""
            };
            format!(
                "{processed_count} immagini salvate ({} → {} · {delta}{dest_note})",
                format_bytes(total_before),
                format_bytes(total_after)
            )
        } else {
            "Nessuna immagine elaborata".to_string()
        };

        Ok(FileToolResult {
            processed_count,
            failed_count,
            output_paths,
            output_dir: last_dir,
            total_before_bytes: total_before,
            total_after_bytes: total_after,
            savings_percent: savings,
            message: msg,
            errors,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn convert_images_format(
    paths: Vec<String>,
    target_format: String,
    jpeg_quality: u8,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    if paths.is_empty() {
        return Err("Nessuna immagine selezionata".to_string());
    }
    let (fmt, ext) = parse_target_format(&target_format)?;
    let quality = jpeg_quality.clamp(10, 100);

    tokio::task::spawn_blocking(move || {
        let total_files = paths.len();
        let mut processed_count = 0usize;
        let mut failed_count = 0usize;
        let mut output_paths = Vec::new();
        let mut errors = Vec::new();
        let mut total_before = 0u64;
        let mut total_after = 0u64;
        let mut last_dir: Option<String> = None;
        let mut fallback_dir_cache: Option<PathBuf> = None;
        let mut used_fallback = false;
        let mut cancelled = false;

        for (idx, raw) in paths.into_iter().enumerate() {
            let p = PathBuf::from(&raw);
            emit_file_tool_progress(&app, "convert", idx + 1, total_files, &file_display_name(&p));
            if !p.exists() || !p.is_file() || !is_image_path(&p) {
                failed_count += 1;
                errors.push(format!("{}: immagine non valida", file_display_name(&p)));
                continue;
            }
            let Some((dest_dir, is_alt)) = resolve_batch_output_dir(
                p.parent(),
                &mut fallback_dir_cache,
                "Cartella origine non scrivibile: scegli dove salvare le immagini convertite",
            ) else {
                cancelled = true;
                break;
            };
            if is_alt {
                used_fallback = true;
            }
            let src_size = fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
            let stem = p
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| "immagine".to_string());

            let img = match ImageReader::open(&p)
                .map_err(|e| e.to_string())
                .and_then(|r| r.with_guessed_format().map_err(|e| e.to_string()))
                .and_then(|r| r.decode().map_err(|e| e.to_string()))
            {
                Ok(im) => im,
                Err(e) => {
                    failed_count += 1;
                    errors.push(format!("{}: {e}", file_display_name(&p)));
                    continue;
                }
            };

            let mut out_path = unique_output_path(&dest_dir, &stem, ext);
            let mut final_dir = dest_dir.clone();

            let mut write_res = write_image_to_path(&img, &out_path, fmt, quality);
            if write_res.is_err() && !is_alt {
                if let Some((alt_dir, _)) = resolve_batch_output_dir(
                    None,
                    &mut fallback_dir_cache,
                    "Impossibile salvare nella cartella d'origine: scegli un'altra cartella",
                ) {
                    used_fallback = true;
                    out_path = unique_output_path(&alt_dir, &stem, ext);
                    final_dir = alt_dir;
                    write_res = write_image_to_path(&img, &out_path, fmt, quality);
                } else {
                    cancelled = true;
                    break;
                }
            }

            match write_res {
                Ok(()) => {
                    let dst_size = fs::metadata(&out_path).map(|m| m.len()).unwrap_or(0);
                    total_before += src_size;
                    total_after += dst_size;
                    processed_count += 1;
                    last_dir = Some(final_dir.to_string_lossy().to_string());
                    output_paths.push(out_path.to_string_lossy().to_string());
                }
                Err(e) => {
                    failed_count += 1;
                    errors.push(format!("{}: {e}", file_display_name(&p)));
                }
            }
        }

        if cancelled && processed_count == 0 {
            return Ok(cancelled_result(total_before, errors));
        }

        let savings = calc_savings_pct(total_before, total_after);
        let msg = if processed_count > 0 {
            let dest_note = if used_fallback {
                " · cartella scelta"
            } else {
                ""
            };
            format!(
                "{processed_count} immagini convertite in {} ({} → {}{dest_note})",
                ext.to_ascii_uppercase(),
                format_bytes(total_before),
                format_bytes(total_after)
            )
        } else {
            "Nessuna immagine convertita".to_string()
        };

        Ok(FileToolResult {
            processed_count,
            failed_count,
            output_paths,
            output_dir: last_dir,
            total_before_bytes: total_before,
            total_after_bytes: total_after,
            savings_percent: savings,
            message: msg,
            errors,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

struct PdfImageEntry {
    width: u32,
    height: u32,
    jpeg_bytes: Vec<u8>,
}

fn write_images_as_pdf(entries: &[PdfImageEntry], page_mode: &str, out_path: &Path) -> Result<(), String> {
    if entries.is_empty() {
        return Err("Nessuna immagine valida per creare il PDF".to_string());
    }

    // Generatore PDF 1.4 puro Rust con flussi JPEG nativi (/DCTDecode): zero dipendenze esterne.
    // Oggetti: 1 = Catalog, 2 = Pages, poi per ogni pagina i (0..n):
    //   obj_base + 0 = Image XObject
    //   obj_base + 1 = Content stream
    //   obj_base + 2 = Page dictionary
    let mut pdf_bytes: Vec<u8> = Vec::new();
    pdf_bytes.extend_from_slice(b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

    let n = entries.len();
    let total_objs = 2 + n * 3;
    let mut offsets: Vec<usize> = vec![0; total_objs + 1];

    let mut page_obj_ids: Vec<usize> = Vec::with_capacity(n);
    for i in 0..n {
        page_obj_ids.push(3 + i * 3 + 2);
    }

    // 1: Catalog
    offsets[1] = pdf_bytes.len();
    pdf_bytes.extend_from_slice(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    // 2: Pages
    offsets[2] = pdf_bytes.len();
    let kids_str = page_obj_ids
        .iter()
        .map(|id| format!("{id} 0 R"))
        .collect::<Vec<_>>()
        .join(" ");
    let pages_header = format!("2 0 obj\n<< /Type /Pages /Kids [ {kids_str} ] /Count {n} >>\nendobj\n");
    pdf_bytes.extend_from_slice(pages_header.as_bytes());

    let use_a4 = page_mode != "fit";

    for (i, entry) in entries.iter().enumerate() {
        let img_id = 3 + i * 3;
        let content_id = img_id + 1;
        let page_id = img_id + 2;

        let iw = entry.width.max(1) as f64;
        let ih = entry.height.max(1) as f64;

        let (page_w, page_h, draw_w, draw_h, draw_x, draw_y) = if use_a4 {
            let (pw, ph) = if iw > ih {
                (841.89, 595.28) // A4 Orizzontale
            } else {
                (595.28, 841.89) // A4 Verticale
            };
            let margin = 24.0;
            let max_w = pw - margin * 2.0;
            let max_h = ph - margin * 2.0;
            let ratio = (max_w / iw).min(max_h / ih);
            let dw = iw * ratio;
            let dh = ih * ratio;
            let dx = (pw - dw) / 2.0;
            let dy = (ph - dh) / 2.0;
            (pw, ph, dw, dh, dx, dy)
        } else {
            // 1 px -> 0.75 pt (96 DPI standard Windows)
            let pw = (iw * 0.75).max(1.0);
            let ph = (ih * 0.75).max(1.0);
            (pw, ph, pw, ph, 0.0, 0.0)
        };

        // Image XObject
        offsets[img_id] = pdf_bytes.len();
        let img_hdr = format!(
            "{img_id} 0 obj\n<< /Type /XObject /Subtype /Image /Width {} /Height {} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {} >>\nstream\n",
            entry.width,
            entry.height,
            entry.jpeg_bytes.len()
        );
        pdf_bytes.extend_from_slice(img_hdr.as_bytes());
        pdf_bytes.extend_from_slice(&entry.jpeg_bytes);
        pdf_bytes.extend_from_slice(b"\nendstream\nendobj\n");

        // Content stream
        let content_cmd = format!("q\n{draw_w:.2} 0 0 {draw_h:.2} {draw_x:.2} {draw_y:.2} cm\n/Im0 Do\nQ\n");
        offsets[content_id] = pdf_bytes.len();
        let content_hdr = format!(
            "{content_id} 0 obj\n<< /Length {} >>\nstream\n{content_cmd}endstream\nendobj\n",
            content_cmd.len()
        );
        pdf_bytes.extend_from_slice(content_hdr.as_bytes());

        // Page dictionary
        offsets[page_id] = pdf_bytes.len();
        let page_obj = format!(
            "{page_id} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [ 0 0 {page_w:.2} {page_h:.2} ] /Resources << /XObject << /Im0 {img_id} 0 R >> >> /Contents {content_id} 0 R >>\nendobj\n"
        );
        pdf_bytes.extend_from_slice(page_obj.as_bytes());
    }

    let xref_offset = pdf_bytes.len();
    let xref_hdr = format!("xref\n0 {}\n0000000000 65535 f \n", total_objs + 1);
    pdf_bytes.extend_from_slice(xref_hdr.as_bytes());
    for offset in &offsets[1..=total_objs] {
        let line = format!("{offset:010} 00000 n \n");
        pdf_bytes.extend_from_slice(line.as_bytes());
    }

    let trailer = format!(
        "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n",
        total_objs + 1
    );
    pdf_bytes.extend_from_slice(trailer.as_bytes());

    let mut file = File::create(out_path).map_err(|e| format!("Errore creazione PDF: {e}"))?;
    file.write_all(&pdf_bytes)
        .map_err(|e| format!("Errore scrittura PDF: {e}"))?;
    Ok(())
}

#[tauri::command]
pub async fn images_to_pdf(
    paths: Vec<String>,
    page_mode: String,
    jpeg_quality: u8,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    if paths.is_empty() {
        return Err("Nessuna immagine selezionata".to_string());
    }
    let quality = jpeg_quality.clamp(30, 100);

    tokio::task::spawn_blocking(move || {
        let total_files = paths.len();
        let mut entries: Vec<PdfImageEntry> = Vec::new();
        let mut errors: Vec<String> = Vec::new();
        let mut total_before = 0u64;
        let mut target_dir: Option<PathBuf> = None;

        for (idx, raw) in paths.into_iter().enumerate() {
            let p = PathBuf::from(&raw);
            emit_file_tool_progress(&app, "img2pdf", idx + 1, total_files, &file_display_name(&p));
            if !p.exists() || !p.is_file() || !is_image_path(&p) {
                errors.push(format!("{}: immagine non valida", file_display_name(&p)));
                continue;
            }
            if target_dir.is_none() {
                target_dir = p.parent().map(PathBuf::from);
            }
            let src_size = fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
            let ext = p
                .extension()
                .map(|e| e.to_string_lossy().to_ascii_lowercase())
                .unwrap_or_default();

            let reader_res = ImageReader::open(&p)
                .map_err(|e| e.to_string())
                .and_then(|r| r.with_guessed_format().map_err(|e| e.to_string()))
                .and_then(|r| r.decode().map_err(|e| e.to_string()));

            let img = match reader_res {
                Ok(im) => im,
                Err(e) => {
                    errors.push(format!("{}: {e}", file_display_name(&p)));
                    continue;
                }
            };

            let (w, h) = img.dimensions();
            // Se è già JPEG e qualità alta (>= 90), riutilizza i byte originali senza ricomprimere
            let jpeg_bytes = if (ext == "jpg" || ext == "jpeg") && quality >= 90 {
                match fs::read(&p) {
                    Ok(bytes) => bytes,
                    Err(_) => match encode_jpeg_bytes(&img, quality) {
                        Ok(b) => b,
                        Err(e) => {
                            errors.push(format!("{}: {e}", file_display_name(&p)));
                            continue;
                        }
                    },
                }
            } else {
                match encode_jpeg_bytes(&img, quality) {
                    Ok(b) => b,
                    Err(e) => {
                        errors.push(format!("{}: {e}", file_display_name(&p)));
                        continue;
                    }
                }
            };

            total_before += src_size;
            entries.push(PdfImageEntry {
                width: w,
                height: h,
                jpeg_bytes,
            });
        }

        if entries.is_empty() {
            return Err("Nessuna immagine valida elaborabile".to_string());
        }

        let stamp = Local::now().format("%Y%m%d_%H%M%S");
        let default_stem = format!("Immagini_{stamp}");
        let Some((mut out_path, mut used_dialog)) = resolve_single_output_target(
            target_dir.as_deref(),
            &default_stem,
            "pdf",
            "Scegli dove salvare il PDF creato",
            "Documento PDF (*.pdf)|*.pdf",
        ) else {
            return Ok(cancelled_result(total_before, errors));
        };

        if let Err(err) = write_images_as_pdf(&entries, &page_mode, &out_path) {
            if !used_dialog {
                let default_name = format!("{default_stem}.pdf");
                if let Some(chosen) = pick_save_file_with_dialog(
                    "Impossibile salvare nella cartella d'origine: scegli dove salvare il PDF",
                    "Documento PDF (*.pdf)|*.pdf",
                    &default_name,
                    "pdf",
                ) {
                    out_path = ensure_extension(chosen, "pdf");
                    used_dialog = true;
                    write_images_as_pdf(&entries, &page_mode, &out_path)?;
                } else {
                    return Ok(cancelled_result(total_before, errors));
                }
            } else {
                return Err(err);
            }
        }

        let dir_str = out_path.parent().map(|d| d.to_string_lossy().to_string());
        let dst_size = fs::metadata(&out_path).map(|m| m.len()).unwrap_or(0);
        let count = entries.len();
        let failed_count = errors.len();
        let dest_note = if used_dialog {
            " · cartella scelta"
        } else {
            ""
        };

        Ok(FileToolResult {
            processed_count: count,
            failed_count,
            output_paths: vec![out_path.to_string_lossy().to_string()],
            output_dir: dir_str,
            total_before_bytes: total_before,
            total_after_bytes: dst_size,
            savings_percent: calc_savings_pct(total_before, dst_size),
            message: format!(
                "PDF creato ({count} {} · {}{dest_note})",
                if count == 1 { "pagina" } else { "pagine" },
                format_bytes(dst_size)
            ),
            errors,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

fn sanitize_windows_filename_part(s: &str) -> String {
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
        if !result.is_empty() && !result.ends_with('_') && !result.ends_with('-') && !result.ends_with(' ') {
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

#[tauri::command]
pub async fn batch_rename_files(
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

type PdfPageProps = Vec<(Vec<u8>, Object)>;
type InheritedPagePropsEntry = (ObjectId, PdfPageProps);

fn collect_inherited_page_props(doc: &Document, page_id: ObjectId) -> PdfPageProps {
    let keys: [&[u8]; 4] = [b"Resources", b"MediaBox", b"CropBox", b"Rotate"];
    let mut found: PdfPageProps = Vec::new();
    let mut missing: Vec<&[u8]> = Vec::new();

    if let Some(page_dict) = doc.objects.get(&page_id).and_then(|o| o.as_dict().ok()) {
        for &k in &keys {
            if page_dict.get(k).is_err() {
                missing.push(k);
            }
        }
        let mut next_parent = page_dict
            .get(b"Parent")
            .ok()
            .and_then(|o| o.as_reference().ok());
        let mut depth = 0usize;
        while !missing.is_empty() && depth < 32 {
            depth += 1;
            let Some(pid) = next_parent else {
                break;
            };
            let Some(pdict) = doc.objects.get(&pid).and_then(|o| o.as_dict().ok()) else {
                break;
            };
            missing.retain(|&k| {
                if let Ok(val) = pdict.get(k) {
                    found.push((k.to_vec(), val.clone()));
                    false
                } else {
                    true
                }
            });
            next_parent = pdict
                .get(b"Parent")
                .ok()
                .and_then(|o| o.as_reference().ok());
        }
    }
    found
}

fn parse_page_range_expr(expr: &str, max_page: u32) -> Result<BTreeSet<u32>, String> {
    let mut pages: BTreeSet<u32> = BTreeSet::new();
    let trimmed = expr.trim();
    if trimmed.is_empty() {
        return Err("Inserisci almeno una pagina (es. 1-3, 5)".to_string());
    }

    for token in trimmed.split([',', ';']) {
        let part = token.trim();
        if part.is_empty() {
            continue;
        }
        if let Some((a_str, b_str)) = part.split_once('-') {
            let a: u32 = a_str
                .trim()
                .parse()
                .map_err(|_| format!("Intervallo non valido: {part}"))?;
            let b: u32 = b_str
                .trim()
                .parse()
                .map_err(|_| format!("Intervallo non valido: {part}"))?;
            if a == 0 || b == 0 {
                return Err("I numeri di pagina partono da 1".to_string());
            }
            let (start, end) = if a <= b { (a, b) } else { (b, a) };
            for p in start..=end.min(max_page) {
                pages.insert(p);
            }
        } else {
            let p: u32 = part
                .parse()
                .map_err(|_| format!("Numero di pagina non valido: {part}"))?;
            if p == 0 {
                return Err("I numeri di pagina partono da 1".to_string());
            }
            if p <= max_page {
                pages.insert(p);
            }
        }
    }

    if pages.is_empty() {
        return Err(format!("Nessuna pagina compresa tra 1 e {max_page}"));
    }
    Ok(pages)
}

#[tauri::command]
pub async fn inspect_pdf_info(file_path: String) -> Result<PdfInfoPayload, String> {
    tokio::task::spawn_blocking(move || {
        let p = Path::new(&file_path);
        if !p.exists() {
            return Err("File PDF non trovato".to_string());
        }
        let doc = Document::load(p).map_err(|e| format!("Impossibile leggere il PDF: {e}"))?;
        let count = doc.get_pages().len();
        Ok(PdfInfoPayload {
            file_path,
            page_count: count,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn merge_pdf_files(
    paths: Vec<String>,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    if paths.len() < 2 {
        return Err("Seleziona almeno 2 PDF da unire".to_string());
    }

    tokio::task::spawn_blocking(move || {
        let total_files = paths.len();
        let mut max_id: u32 = 1;
        let mut merged_pages: Vec<(ObjectId, Object)> = Vec::new();
        let mut merged_objects: HashMap<ObjectId, Object> = HashMap::new();
        let mut total_before = 0u64;
        let mut first_dir: Option<PathBuf> = None;

        for (idx, raw) in paths.iter().enumerate() {
            let p = Path::new(raw);
            emit_file_tool_progress(&app, "pdf", idx + 1, total_files, &file_display_name(p));
            if !p.exists() {
                return Err(format!("File non trovato: {}", file_display_name(p)));
            }
            if first_dir.is_none() {
                first_dir = p.parent().map(PathBuf::from);
            }
            total_before += fs::metadata(p).map(|m| m.len()).unwrap_or(0);

            let mut doc = Document::load(p)
                .map_err(|e| format!("{}: impossibile leggere il PDF ({e})", file_display_name(p)))?;
            doc.renumber_objects_with(max_id);
            max_id = doc.max_id.saturating_add(1);

            let pages_map = doc.get_pages();
            let mut inherited_map: Vec<InheritedPagePropsEntry> = Vec::new();
            for page_id in pages_map.values().copied() {
                let props = collect_inherited_page_props(&doc, page_id);
                inherited_map.push((page_id, props));
            }

            for (obj_id, obj) in doc.objects {
                merged_objects.insert(obj_id, obj);
            }

            for (page_id, inherited_props) in inherited_map {
                if let Some(mut page_obj) = merged_objects.remove(&page_id) {
                    if let Ok(dict) = page_obj.as_dict_mut() {
                        for (k, v) in inherited_props {
                            dict.set(k, v);
                        }
                    }
                    merged_pages.push((page_id, page_obj));
                }
            }
        }

        if merged_pages.is_empty() {
            return Err("Nessuna pagina trovata nei PDF selezionati".to_string());
        }

        let pages_id: ObjectId = (max_id, 0);
        let catalog_id: ObjectId = (max_id.saturating_add(1), 0);

        let mut merged = Document::with_version("1.5");
        for (obj_id, obj) in merged_objects {
            merged.objects.insert(obj_id, obj);
        }

        let mut kids: Vec<Object> = Vec::with_capacity(merged_pages.len());
        for (page_id, mut page_obj) in merged_pages {
            if let Ok(dict) = page_obj.as_dict_mut() {
                dict.set("Parent", Object::Reference(pages_id));
            }
            merged.objects.insert(page_id, page_obj);
            kids.push(Object::Reference(page_id));
        }

        let page_count = kids.len();
        let mut pages_dict = Dictionary::new();
        pages_dict.set("Type", Object::Name(b"Pages".to_vec()));
        pages_dict.set("Kids", Object::Array(kids));
        pages_dict.set("Count", Object::Integer(page_count as i64));
        merged.objects.insert(pages_id, Object::Dictionary(pages_dict));

        let mut catalog_dict = Dictionary::new();
        catalog_dict.set("Type", Object::Name(b"Catalog".to_vec()));
        catalog_dict.set("Pages", Object::Reference(pages_id));
        merged.objects.insert(catalog_id, Object::Dictionary(catalog_dict));

        merged.trailer.set("Root", Object::Reference(catalog_id));
        merged.max_id = catalog_id.0;
        merged.prune_objects();
        merged.renumber_objects();

        let stamp = Local::now().format("%Y%m%d_%H%M%S");
        let default_stem = format!("PDF_Unito_{stamp}");
        let Some((mut out_path, mut used_dialog)) = resolve_single_output_target(
            first_dir.as_deref(),
            &default_stem,
            "pdf",
            "Scegli dove salvare il PDF unito",
            "Documento PDF (*.pdf)|*.pdf",
        ) else {
            return Ok(cancelled_result(total_before, Vec::new()));
        };

        if let Err(err) = merged.save(&out_path) {
            if !used_dialog {
                let default_name = format!("{default_stem}.pdf");
                if let Some(chosen) = pick_save_file_with_dialog(
                    "Impossibile salvare nella cartella d'origine: scegli dove salvare il PDF unito",
                    "Documento PDF (*.pdf)|*.pdf",
                    &default_name,
                    "pdf",
                ) {
                    out_path = ensure_extension(chosen, "pdf");
                    used_dialog = true;
                    merged
                        .save(&out_path)
                        .map_err(|e| format!("Errore salvataggio PDF unito: {e}"))?;
                } else {
                    return Ok(cancelled_result(total_before, Vec::new()));
                }
            } else {
                return Err(format!("Errore salvataggio PDF unito: {err}"));
            }
        }

        let dir_str = out_path.parent().map(|d| d.to_string_lossy().to_string());
        let dst_size = fs::metadata(&out_path).map(|m| m.len()).unwrap_or(0);
        let dest_note = if used_dialog {
            " · cartella scelta"
        } else {
            ""
        };
        Ok(FileToolResult {
            processed_count: paths.len(),
            failed_count: 0,
            output_paths: vec![out_path.to_string_lossy().to_string()],
            output_dir: dir_str,
            total_before_bytes: total_before,
            total_after_bytes: dst_size,
            savings_percent: calc_savings_pct(total_before, dst_size),
            message: format!(
                "{} PDF uniti in {page_count} pagine ({}{dest_note})",
                paths.len(),
                format_bytes(dst_size)
            ),
            errors: Vec::new(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn extract_pdf_pages(
    path: String,
    page_range: String,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    tokio::task::spawn_blocking(move || {
        let src = PathBuf::from(&path);
        if !src.exists() {
            return Err("File PDF non trovato".to_string());
        }
        emit_file_tool_progress(&app, "pdf", 1, 1, &file_display_name(&src));
        let preferred_parent = src.parent().map(PathBuf::from);
        let stem = src
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "documento".to_string());
        let src_size = fs::metadata(&src).map(|m| m.len()).unwrap_or(0);

        let mut doc =
            Document::load(&src).map_err(|e| format!("Impossibile leggere il PDF: {e}"))?;
        let all_pages = doc.get_pages();
        if all_pages.is_empty() {
            return Err("Il PDF non contiene pagine".to_string());
        }

        let max_page = *all_pages.keys().max().unwrap_or(&1);
        let keep = parse_page_range_expr(&page_range, max_page)?;
        let to_delete: Vec<u32> = all_pages
            .keys()
            .copied()
            .filter(|p| !keep.contains(p))
            .collect();

        doc.delete_pages(&to_delete);
        doc.prune_objects();

        let range_slug = page_range
            .trim()
            .replace(' ', "")
            .replace([',', ';'], "_");
        let safe_slug = sanitize_windows_filename_part(&range_slug);
        let default_stem = format!("{stem}_pag_{safe_slug}");
        let Some((mut out_path, mut used_dialog)) = resolve_single_output_target(
            preferred_parent.as_deref(),
            &default_stem,
            "pdf",
            "Scegli dove salvare le pagine estratte",
            "Documento PDF (*.pdf)|*.pdf",
        ) else {
            return Ok(cancelled_result(src_size, Vec::new()));
        };

        if let Err(err) = doc.save(&out_path) {
            if !used_dialog {
                let default_name = format!("{default_stem}.pdf");
                if let Some(chosen) = pick_save_file_with_dialog(
                    "Impossibile salvare nella cartella d'origine: scegli dove salvare il PDF estratto",
                    "Documento PDF (*.pdf)|*.pdf",
                    &default_name,
                    "pdf",
                ) {
                    out_path = ensure_extension(chosen, "pdf");
                    used_dialog = true;
                    doc.save(&out_path)
                        .map_err(|e| format!("Errore salvataggio PDF estratto: {e}"))?;
                } else {
                    return Ok(cancelled_result(src_size, Vec::new()));
                }
            } else {
                return Err(format!("Errore salvataggio PDF estratto: {err}"));
            }
        }

        let dir_str = out_path.parent().map(|d| d.to_string_lossy().to_string());
        let dst_size = fs::metadata(&out_path).map(|m| m.len()).unwrap_or(0);
        let extracted_count = keep.len();
        let dest_note = if used_dialog {
            " · cartella scelta"
        } else {
            ""
        };
        Ok(FileToolResult {
            processed_count: extracted_count,
            failed_count: 0,
            output_paths: vec![out_path.to_string_lossy().to_string()],
            output_dir: dir_str,
            total_before_bytes: src_size,
            total_after_bytes: dst_size,
            savings_percent: calc_savings_pct(src_size, dst_size),
            message: format!(
                "Estratte {extracted_count} {} ({}{dest_note})",
                if extracted_count == 1 { "pagina" } else { "pagine" },
                format_bytes(dst_size)
            ),
            errors: Vec::new(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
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

    #[test]
    fn parses_page_ranges_and_rejects_invalid_inputs() {
        let pages = parse_page_range_expr("1-3, 5; 9-7, 20", 10).unwrap();
        let expected: BTreeSet<u32> = [1, 2, 3, 5, 7, 8, 9].into_iter().collect();
        assert_eq!(pages, expected);

        assert!(parse_page_range_expr("   ", 10).is_err());
        assert!(parse_page_range_expr("0-3", 10).is_err());
        assert!(parse_page_range_expr("12-15", 10).is_err());
        assert!(parse_page_range_expr("abc", 10).is_err());
    }
}
