use super::dropshelf::pick_files_with_dialog;
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const MAX_OCR_FILE_BYTES: u64 = 25 * 1024 * 1024;

const OCR_POWERSHELL_SCRIPT: &str = r#"
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]
Function Await($WinRtTask, $ResultType) {
    $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
    $netTask = $asTask.Invoke($null, @($WinRtTask))
    $netTask.Wait(-1) | Out-Null
    $netTask.Result
}
$path = $env:WDI_OCR_PATH
if (-not $path -or -not (Test-Path -LiteralPath $path)) {
    throw 'File immagine non trovato.'
}
[Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType = WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrEngine, Windows.Media.Ocr, ContentType = WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrResult, Windows.Media.Ocr, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
try {
    $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
    if ($null -eq $engine) {
        [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime] | Out-Null
        $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('it-IT'))
    }
    if ($null -eq $engine) {
        $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('en-US'))
    }
    if ($null -eq $engine) {
        throw 'Nessun pacchetto lingua OCR Windows disponibile.'
    }
    $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    $lines = @($result.Lines | ForEach-Object { $_.Text })
    [Console]::Out.Write(($lines -join "`n"))
} finally {
    $stream.Dispose()
}
"#;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct OcrExtractResult {
    pub file_path: String,
    pub text: String,
    pub line_count: usize,
    pub copied_to_clipboard: bool,
}

fn is_supported_ocr_image(path: &Path) -> bool {
    match path.extension().and_then(|e| e.to_str()) {
        Some(ext) => matches!(
            ext.to_ascii_lowercase().as_str(),
            "png" | "jpg" | "jpeg" | "bmp" | "webp"
        ),
        None => false,
    }
}

fn count_non_empty_lines(text: &str) -> usize {
    text.lines().filter(|l| !l.trim().is_empty()).count()
}

fn validate_ocr_image_path(raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.contains(['\0', '\r', '\n']) {
        return Err("Percorso immagine non valido.".to_string());
    }
    let path = PathBuf::from(trimmed);
    if !path.exists() || !path.is_file() {
        return Err("File immagine non trovato.".to_string());
    }
    if !is_supported_ocr_image(&path) {
        return Err(
            "Formato immagine non supportato per OCR (usa PNG, JPG, BMP o WebP).".to_string(),
        );
    }
    let meta =
        fs::metadata(&path).map_err(|e| format!("Impossibile leggere il file immagine: {e}"))?;
    if meta.len() == 0 {
        return Err("File immagine vuoto.".to_string());
    }
    if meta.len() > MAX_OCR_FILE_BYTES {
        return Err("Immagine troppo grande per OCR (limite 25 MB).".to_string());
    }
    Ok(path)
}

fn run_windows_ocr(path: &Path) -> Result<String, String> {
    let mut cmd = Command::new("powershell");
    cmd.args([
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        OCR_POWERSHELL_SCRIPT,
    ])
    .env("WDI_OCR_PATH", path);
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let output = cmd
        .output()
        .map_err(|e| format!("Impossibile avviare il motore OCR Windows: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        let detail = if stderr.is_empty() {
            "errore interno Windows.Media.Ocr".to_string()
        } else {
            stderr.lines().next().unwrap_or(&stderr).trim().to_string()
        };
        return Err(format!("OCR non riuscito: {detail}"));
    }

    let text = String::from_utf8_lossy(&output.stdout)
        .replace("\r\n", "\n")
        .trim()
        .to_string();
    Ok(text)
}

async fn execute_ocr_on_path(
    raw_path: String,
    copy_to_clipboard: bool,
) -> Result<OcrExtractResult, String> {
    let path = validate_ocr_image_path(&raw_path)?;
    let path_str = path.to_string_lossy().to_string();
    let text = tokio::task::spawn_blocking(move || run_windows_ocr(&path))
        .await
        .map_err(|e| format!("Errore thread OCR: {e}"))??;

    let line_count = count_non_empty_lines(&text);
    let mut copied = false;
    if copy_to_clipboard && !text.is_empty() {
        let to_copy = text.clone();
        tokio::task::spawn_blocking(move || super::clipboard::copy_text_to_clipboard(&to_copy))
            .await
            .map_err(|e| format!("Errore copia appunti OCR: {e}"))??;
        copied = true;
    }

    Ok(OcrExtractResult {
        file_path: path_str,
        text,
        line_count,
        copied_to_clipboard: copied,
    })
}

#[tauri::command]
pub async fn extract_text_from_image(
    file_path: String,
    copy_to_clipboard: bool,
) -> Result<OcrExtractResult, String> {
    execute_ocr_on_path(file_path, copy_to_clipboard).await
}

#[tauri::command]
pub async fn ocr_from_picked_image(
    copy_to_clipboard: bool,
) -> Result<Option<OcrExtractResult>, String> {
    let picked = tokio::task::spawn_blocking(|| {
        pick_files_with_dialog(
            "Seleziona un'immagine per OCR offline",
            "Immagini (*.png;*.jpg;*.jpeg;*.bmp;*.webp)|*.png;*.jpg;*.jpeg;*.bmp;*.webp",
            false,
        )
    })
    .await
    .map_err(|e| format!("Errore selezione file OCR: {e}"))?;

    let Some(first) = picked.into_iter().next() else {
        return Ok(None);
    };

    let result =
        execute_ocr_on_path(first.to_string_lossy().to_string(), copy_to_clipboard).await?;
    Ok(Some(result))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_supported_ocr_extensions_and_counts_lines() {
        assert!(is_supported_ocr_image(Path::new("shot.png")));
        assert!(is_supported_ocr_image(Path::new("photo.JPEG")));
        assert!(is_supported_ocr_image(Path::new("scan.webp")));
        assert!(!is_supported_ocr_image(Path::new("doc.pdf")));
        assert!(!is_supported_ocr_image(Path::new("no_ext")));

        assert_eq!(
            count_non_empty_lines("  Riga 1 \n\nRiga 2\r\n   \nRiga 3"),
            3
        );
        assert_eq!(count_non_empty_lines("   \n\t  "), 0);
    }

    #[test]
    fn rejects_missing_or_unsupported_ocr_paths() {
        assert!(validate_ocr_image_path("").is_err());
        assert!(validate_ocr_image_path("C:\\fake\npath.png").is_err());
        assert!(validate_ocr_image_path("/nonexistent/missing_wdi_ocr_file.png").is_err());
    }
}
