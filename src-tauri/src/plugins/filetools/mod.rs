mod archive;
mod helpers;
mod images;
mod models;
mod pdf;
mod rename;

pub use models::{BatchRenameOptions, FileToolResult, PdfInfoPayload};

use crate::plugins::dropshelf::pick_files_with_dialog;
use std::path::Path;
use std::process::Command;
use tauri::AppHandle;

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
        "archive" => pick_files_with_dialog(
            "Seleziona archivi",
            "Archivi (*.zip;*.tar;*.tgz;*.gz;*.bz2;*.xz)|*.zip;*.tar;*.tgz;*.gz;*.bz2;*.xz|Tutti i file (*.*)|*.*",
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
    images::resize_compress_images(paths, scale_percent, quality_percent, convert_to_jpeg, app).await
}

#[tauri::command]
pub async fn convert_images_format(
    paths: Vec<String>,
    target_format: String,
    jpeg_quality: u8,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    images::convert_images_format(paths, target_format, jpeg_quality, app).await
}

#[tauri::command]
pub async fn images_to_pdf(
    paths: Vec<String>,
    page_mode: String,
    jpeg_quality: u8,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    pdf::images_to_pdf(paths, page_mode, jpeg_quality, app).await
}

#[tauri::command]
pub async fn batch_rename_files(
    paths: Vec<String>,
    options: BatchRenameOptions,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    rename::batch_rename_files(paths, options, app).await
}

#[tauri::command]
pub async fn inspect_pdf_info(file_path: String) -> Result<PdfInfoPayload, String> {
    pdf::inspect_pdf_info(file_path).await
}

#[tauri::command]
pub async fn merge_pdf_files(
    paths: Vec<String>,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    pdf::merge_pdf_files(paths, app).await
}

#[tauri::command]
pub async fn extract_pdf_pages(
    path: String,
    page_range: String,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    pdf::extract_pdf_pages(path, page_range, app).await
}

#[tauri::command]
pub async fn create_zip_archive(
    paths: Vec<String>,
    archive_name: String,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    archive::create_zip_archive(paths, archive_name, app).await
}

#[tauri::command]
pub async fn extract_archive_files(
    paths: Vec<String>,
    app: AppHandle,
) -> Result<FileToolResult, String> {
    archive::extract_archive_files(paths, app).await
}
