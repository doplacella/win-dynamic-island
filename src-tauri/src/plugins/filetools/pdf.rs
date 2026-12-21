use super::helpers::{
    calc_savings_pct, cancelled_result, emit_file_tool_progress, ensure_extension,
    file_display_name, format_bytes, resolve_single_output_target,
};
use super::images::{encode_jpeg_bytes, is_image_path};
use super::models::{FileToolResult, PdfImageEntry, PdfInfoPayload};
use super::rename::sanitize_windows_filename_part;
use crate::plugins::dropshelf::pick_save_file_with_dialog;
use chrono::Local;
use image::{GenericImageView, ImageReader};
use lopdf::{Dictionary, Document, Object, ObjectId};
use std::collections::{BTreeSet, HashMap};
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::AppHandle;

fn write_images_as_pdf(
    entries: &[PdfImageEntry],
    page_mode: &str,
    out_path: &Path,
) -> Result<(), String> {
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
    let pages_header =
        format!("2 0 obj\n<< /Type /Pages /Kids [ {kids_str} ] /Count {n} >>\nendobj\n");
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
        let content_cmd =
            format!("q\n{draw_w:.2} 0 0 {draw_h:.2} {draw_x:.2} {draw_y:.2} cm\n/Im0 Do\nQ\n");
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

pub(super) async fn images_to_pdf(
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
            emit_file_tool_progress(
                &app,
                "img2pdf",
                idx + 1,
                total_files,
                &file_display_name(&p),
            );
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

pub(super) async fn inspect_pdf_info(file_path: String) -> Result<PdfInfoPayload, String> {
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

pub(super) async fn merge_pdf_files(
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

pub(super) async fn extract_pdf_pages(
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
