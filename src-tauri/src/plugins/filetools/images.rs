use super::helpers::{
    calc_savings_pct, cancelled_result, emit_file_tool_progress, file_display_name, format_bytes,
    resolve_batch_output_dir, unique_output_path,
};
use super::models::FileToolResult;
use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{
    DynamicImage, ExtendedColorType, GenericImageView, ImageFormat, ImageReader, Rgb, RgbImage,
};
use std::fs::{self, File};
use std::path::{Path, PathBuf};
use tauri::AppHandle;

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

pub(super) fn encode_jpeg_bytes(img: &DynamicImage, quality: u8) -> Result<Vec<u8>, String> {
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

pub(super) fn is_image_path(path: &Path) -> bool {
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

pub(super) async fn resize_compress_images(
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
                errors.push(format!(
                    "{}: formato immagine non valido o mancante",
                    file_display_name(&p)
                ));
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

            let (target_fmt, target_ext) =
                if convert_to_jpeg || orig_ext == "jpg" || orig_ext == "jpeg" {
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

pub(super) async fn convert_images_format(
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
            emit_file_tool_progress(
                &app,
                "convert",
                idx + 1,
                total_files,
                &file_display_name(&p),
            );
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
