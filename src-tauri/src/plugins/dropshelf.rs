use chrono::{Local, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::ffi::OsStr;
use std::fs;
use std::mem::size_of;
use std::os::windows::ffi::OsStrExt;
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

static CLEAR_ON_EXIT: AtomicBool = AtomicBool::new(false);
use tauri::{AppHandle, Emitter, Manager, State};
use windows::core::{w, HSTRING};
use windows::Win32::Foundation::HANDLE;
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData,
};
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

const CF_HDROP_FORMAT: u32 = 15;
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[repr(C, packed(1))]
struct Win32DropFilesHeader {
    p_files: u32,
    pt_x: i32,
    pt_y: i32,
    f_nc: i32,
    f_wide: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DropShelfItem {
    pub id: String,
    pub name: String,
    pub file_path: String,
    pub folder_name: String,
    pub extension: String,
    pub file_type: String,
    pub size_bytes: u64,
    pub size_label: String,
    pub is_dir: bool,
    pub added_at_unix: i64,
}

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct DropShelfStatePayload {
    pub items: Vec<DropShelfItem>,
    pub total_size_bytes: u64,
    pub total_size_label: String,
}

pub struct DropShelfState {
    pub items: Arc<Mutex<Vec<DropShelfItem>>>,
    storage_path: PathBuf,
}

fn stable_path_id(path_str: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(path_str.to_lowercase().as_bytes());
    let digest = hasher.finalize();
    format!("{:x}", digest)[..16].to_string()
}

fn format_size_bytes(bytes: u64) -> String {
    const KB: f64 = 1024.0;
    const MB: f64 = 1024.0 * 1024.0;
    const GB: f64 = 1024.0 * 1024.0 * 1024.0;
    let b = bytes as f64;
    if b >= GB {
        format!("{:.2} GB", b / GB)
    } else if b >= MB {
        format!("{:.1} MB", b / MB)
    } else if b >= KB {
        format!("{:.0} KB", (b / KB).max(1.0))
    } else {
        format!("{bytes} B")
    }
}

fn classify_extension(ext_lower: &str, is_dir: bool) -> &'static str {
    if is_dir {
        return "folder";
    }
    match ext_lower {
        "doc" | "docx" | "odt" | "rtf" | "txt" | "md" => "doc",
        "xls" | "xlsx" | "csv" | "ods" => "sheet",
        "ppt" | "pptx" | "odp" => "slide",
        "pdf" => "pdf",
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "bmp" | "svg" | "ico" => "image",
        "mp4" | "mkv" | "avi" | "mov" | "webm" => "video",
        "mp3" | "wav" | "flac" | "ogg" | "m4a" => "audio",
        "zip" | "rar" | "7z" | "tar" | "gz" => "archive",
        "rs" | "ts" | "tsx" | "js" | "jsx" | "py" | "json" | "html" | "css" | "toml" | "yaml"
        | "yml" | "sql" => "code",
        _ => "file",
    }
}

fn build_item_from_path(path: &Path) -> Option<DropShelfItem> {
    if !path.exists() {
        return None;
    }
    let meta = fs::metadata(path).ok()?;
    let is_dir = meta.is_dir();
    let size_bytes = if is_dir { 0 } else { meta.len() };

    let file_path = path.to_string_lossy().to_string();
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| file_path.clone());

    let folder_name = path
        .parent()
        .and_then(|p| p.file_name())
        .map(|n| n.to_string_lossy().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Questo PC".to_string());

    let ext_lower = if is_dir {
        String::new()
    } else {
        path.extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase()
    };

    let extension = if is_dir {
        "DIR".to_string()
    } else if ext_lower.is_empty() {
        "FILE".to_string()
    } else {
        ext_lower.to_ascii_uppercase()
    };

    let file_type = classify_extension(&ext_lower, is_dir).to_string();
    let size_label = if is_dir {
        "Cartella".to_string()
    } else {
        format_size_bytes(size_bytes)
    };

    Some(DropShelfItem {
        id: stable_path_id(&file_path),
        name,
        file_path,
        folder_name,
        extension,
        file_type,
        size_bytes,
        size_label,
        is_dir,
        added_at_unix: Utc::now().timestamp(),
    })
}

fn build_payload(items: &[DropShelfItem]) -> DropShelfStatePayload {
    let total_size_bytes: u64 = items.iter().map(|i| i.size_bytes).sum();
    let total_size_label = if items.is_empty() {
        "0 B".to_string()
    } else {
        format_size_bytes(total_size_bytes)
    };
    DropShelfStatePayload {
        items: items.to_vec(),
        total_size_bytes,
        total_size_label,
    }
}

fn persist_items(path: &Path, items: &[DropShelfItem]) {
    if let Ok(json) = serde_json::to_string_pretty(items) {
        let _ = fs::write(path, json);
    }
}

pub fn init_dropshelf(app: &AppHandle) -> DropShelfState {
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&data_dir);
    let storage_path = data_dir.join("drop_shelf.json");

    let saved: Vec<DropShelfItem> = fs::read_to_string(&storage_path)
        .ok()
        .and_then(|raw| serde_json::from_str::<Vec<DropShelfItem>>(&raw).ok())
        .unwrap_or_default()
        .into_iter()
        .filter(|it| Path::new(&it.file_path).exists())
        .collect();

    persist_items(&storage_path, &saved);

    DropShelfState {
        items: Arc::new(Mutex::new(saved)),
        storage_path,
    }
}

pub fn append_paths_internal(app: &AppHandle, raw_paths: &[PathBuf]) -> DropShelfStatePayload {
    let state = app.state::<DropShelfState>();
    let mut guard = state.items.lock().unwrap();

    // Rimuove eventuali file che nel frattempo non esistono più
    guard.retain(|it| Path::new(&it.file_path).exists());

    for path in raw_paths {
        let Some(new_item) = build_item_from_path(path) else {
            continue;
        };
        if let Some(pos) = guard.iter().position(|existing| existing.id == new_item.id) {
            guard[pos] = new_item;
        } else {
            guard.insert(0, new_item);
        }
    }

    guard.truncate(40);
    persist_items(&state.storage_path, &guard);
    let payload = build_payload(&guard);
    let _ = app.emit("dropshelf:update", &payload);
    payload
}

unsafe fn copy_paths_to_windows_clipboard(paths: &[String]) -> Result<(), String> {
    let valid_paths: Vec<&String> = paths
        .iter()
        .filter(|p| Path::new(p.as_str()).exists())
        .collect();

    if valid_paths.is_empty() {
        return Err("Nessun file valido disponibile da copiare".to_string());
    }

    let mut wide_block: Vec<u16> = Vec::new();
    for p in valid_paths {
        wide_block.extend(OsStr::new(p.as_str()).encode_wide());
        wide_block.push(0);
    }
    wide_block.push(0); // Doppio terminatore nullo richiesto da DROPFILES

    let header_size = size_of::<Win32DropFilesHeader>();
    let paths_bytes = wide_block.len() * size_of::<u16>();
    let total_bytes = header_size + paths_bytes;

    let hmem = GlobalAlloc(GMEM_MOVEABLE, total_bytes)
        .map_err(|e| format!("Allocazione memoria clipboard fallita: {e}"))?;
    let ptr = GlobalLock(hmem) as *mut u8;
    if ptr.is_null() {
        return Err("Impossibile bloccare la memoria globale".to_string());
    }

    let header = Win32DropFilesHeader {
        p_files: header_size as u32,
        pt_x: 0,
        pt_y: 0,
        f_nc: 0,
        f_wide: 1,
    };

    std::ptr::copy_nonoverlapping(
        &header as *const Win32DropFilesHeader as *const u8,
        ptr,
        header_size,
    );
    std::ptr::copy_nonoverlapping(
        wide_block.as_ptr() as *const u8,
        ptr.add(header_size),
        paths_bytes,
    );
    let _ = GlobalUnlock(hmem);

    OpenClipboard(None).map_err(|_| "Impossibile aprire gli appunti di Windows".to_string())?;
    let _ = EmptyClipboard();
    let set_res = SetClipboardData(CF_HDROP_FORMAT, HANDLE(hmem.0));
    let _ = CloseClipboard();

    if set_res.is_err() {
        return Err("Impossibile trasferire i file negli appunti".to_string());
    }

    Ok(())
}

#[tauri::command]
pub fn get_drop_shelf_state(state: State<'_, DropShelfState>) -> DropShelfStatePayload {
    let mut guard = state.items.lock().unwrap();
    let before = guard.len();
    guard.retain(|it| Path::new(&it.file_path).exists());
    if guard.len() != before {
        persist_items(&state.storage_path, &guard);
    }
    build_payload(&guard)
}

#[tauri::command]
pub fn add_files_to_drop_shelf(paths: Vec<String>, app: AppHandle) -> DropShelfStatePayload {
    let pb: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
    append_paths_internal(&app, &pb)
}

pub fn pick_files_with_dialog(title: &str, filter: &str, multiselect: bool) -> Vec<PathBuf> {
    let safe_title = title.replace('\'', "''");
    let safe_filter = filter.replace('\'', "''");
    let multi_str = if multiselect { "$true" } else { "$false" };

    // Imposta UTF-8 per preservare lettere accentate e usa un Form owner TopMost così la finestra
    // di selezione appare sempre davanti alla Dynamic Island senza aprire console PowerShell.
    let ps_script = format!(
        r#"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.StartPosition = 'Manual'
$owner.Location = New-Object System.Drawing.Point(-32000, -32000)
$owner.Size = New-Object System.Drawing.Size(1, 1)
$owner.Show()
$owner.Activate()
$dlg = New-Object System.Windows.Forms.OpenFileDialog
$dlg.Title = '{safe_title}'
$dlg.Multiselect = {multi_str}
$dlg.Filter = '{safe_filter}'
try {{
    if ($dlg.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {{
        $dlg.FileNames | ForEach-Object {{ Write-Output $_ }}
    }}
}} finally {{
    $dlg.Dispose()
    $owner.Close()
    $owner.Dispose()
}}
"#
    );

    let mut cmd = Command::new("powershell");
    cmd.args([
        "-NoProfile",
        "-STA",
        "-WindowStyle",
        "Hidden",
        "-Command",
        &ps_script,
    ]);
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let Ok(output) = cmd.output() else {
        return Vec::new();
    };
    if !output.status.success() {
        return Vec::new();
    }

    String::from_utf8_lossy(&output.stdout)
        .lines()
        .map(|l| l.trim())
        .filter(|l| !l.is_empty())
        .map(PathBuf::from)
        .collect()
}

pub fn pick_save_file_with_dialog(
    title: &str,
    filter: &str,
    default_file_name: &str,
    default_ext: &str,
) -> Option<PathBuf> {
    let safe_title = title.replace('\'', "''");
    let safe_filter = filter.replace('\'', "''");
    let safe_name = default_file_name.replace('\'', "''");
    let safe_ext = default_ext.trim_start_matches('.').replace('\'', "''");

    let ps_script = format!(
        r#"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.StartPosition = 'Manual'
$owner.Location = New-Object System.Drawing.Point(-32000, -32000)
$owner.Size = New-Object System.Drawing.Size(1, 1)
$owner.Show()
$owner.Activate()
$dlg = New-Object System.Windows.Forms.SaveFileDialog
$dlg.Title = '{safe_title}'
$dlg.Filter = '{safe_filter}'
$dlg.FileName = '{safe_name}'
$dlg.DefaultExt = '{safe_ext}'
$dlg.AddExtension = $true
$dlg.OverwritePrompt = $true
try {{
    if ($dlg.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {{
        Write-Output $dlg.FileName
    }}
}} finally {{
    $dlg.Dispose()
    $owner.Close()
    $owner.Dispose()
}}
"#
    );

    let mut cmd = Command::new("powershell");
    cmd.args([
        "-NoProfile",
        "-STA",
        "-WindowStyle",
        "Hidden",
        "-Command",
        &ps_script,
    ]);
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let output = cmd.output().ok()?;
    if !output.status.success() {
        return None;
    }

    let picked = String::from_utf8_lossy(&output.stdout)
        .lines()
        .map(str::trim)
        .find(|l| !l.is_empty())
        .map(PathBuf::from)?;
    Some(picked)
}

pub fn pick_folder_with_dialog(description: &str, initial_dir: Option<&Path>) -> Option<PathBuf> {
    let safe_desc = description.replace('\'', "''");
    let init_block = initial_dir
        .filter(|p| p.exists())
        .map(|p| {
            let safe_path = p.to_string_lossy().replace('\'', "''");
            format!("$dlg.SelectedPath = '{safe_path}'")
        })
        .unwrap_or_default();

    let ps_script = format!(
        r#"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.StartPosition = 'Manual'
$owner.Location = New-Object System.Drawing.Point(-32000, -32000)
$owner.Size = New-Object System.Drawing.Size(1, 1)
$owner.Show()
$owner.Activate()
$dlg = New-Object System.Windows.Forms.FolderBrowserDialog
$dlg.Description = '{safe_desc}'
$dlg.ShowNewFolderButton = $true
{init_block}
try {{
    if ($dlg.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {{
        Write-Output $dlg.SelectedPath
    }}
}} finally {{
    $dlg.Dispose()
    $owner.Close()
    $owner.Dispose()
}}
"#
    );

    let mut cmd = Command::new("powershell");
    cmd.args([
        "-NoProfile",
        "-STA",
        "-WindowStyle",
        "Hidden",
        "-Command",
        &ps_script,
    ]);
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let output = cmd.output().ok()?;
    if !output.status.success() {
        return None;
    }

    let picked = String::from_utf8_lossy(&output.stdout)
        .lines()
        .map(str::trim)
        .find(|l| !l.is_empty())
        .map(PathBuf::from)?;
    Some(picked)
}

#[tauri::command]
pub async fn pick_files_for_drop_shelf(app: AppHandle) -> Result<DropShelfStatePayload, String> {
    let selected_paths = tokio::task::spawn_blocking(|| {
        pick_files_with_dialog(
            "Aggiungi file all'Area di appoggio",
            "Tutti i file (*.*)|*.*",
            true,
        )
    })
    .await
    .map_err(|e| e.to_string())?;

    if selected_paths.is_empty() {
        let state = app.state::<DropShelfState>();
        let guard = state.items.lock().unwrap();
        return Ok(build_payload(&guard));
    }

    Ok(append_paths_internal(&app, &selected_paths))
}

#[tauri::command]
pub fn remove_drop_shelf_item(
    id: String,
    app: AppHandle,
    state: State<'_, DropShelfState>,
) -> DropShelfStatePayload {
    let mut guard = state.items.lock().unwrap();
    guard.retain(|it| it.id != id);
    persist_items(&state.storage_path, &guard);
    let payload = build_payload(&guard);
    let _ = app.emit("dropshelf:update", &payload);
    payload
}

#[tauri::command]
pub fn set_dropshelf_clear_on_exit(enabled: bool) {
    CLEAR_ON_EXIT.store(enabled, Ordering::SeqCst);
}

pub fn clear_dropshelf_on_exit(app: &AppHandle) {
    if !CLEAR_ON_EXIT.load(Ordering::SeqCst) {
        return;
    }
    let state = app.state::<DropShelfState>();
    let mut guard = state.items.lock().unwrap();
    if !guard.is_empty() {
        guard.clear();
        persist_items(&state.storage_path, &guard);
    }
}

#[tauri::command]
pub fn clear_drop_shelf(app: AppHandle, state: State<'_, DropShelfState>) -> DropShelfStatePayload {
    let mut guard = state.items.lock().unwrap();
    guard.clear();
    persist_items(&state.storage_path, &guard);
    let payload = build_payload(&guard);
    let _ = app.emit("dropshelf:update", &payload);
    payload
}

#[tauri::command]
pub fn open_drop_shelf_item(file_path: String) {
    let p = Path::new(&file_path);
    if !p.exists() {
        return;
    }
    let wide = HSTRING::from(file_path);
    unsafe {
        ShellExecuteW(None, w!("open"), &wide, None, None, SW_SHOWNORMAL);
    }
}

#[tauri::command]
pub fn reveal_drop_shelf_item(file_path: String) {
    let p = Path::new(&file_path);
    if !p.exists() {
        return;
    }
    let _ = Command::new("explorer")
        .arg(format!("/select,{}", file_path))
        .spawn();
}

#[tauri::command]
pub fn copy_drop_shelf_to_clipboard(
    file_paths: Option<Vec<String>>,
    state: State<'_, DropShelfState>,
) -> Result<usize, String> {
    let targets: Vec<String> = match file_paths {
        Some(list) if !list.is_empty() => list,
        _ => state
            .items
            .lock()
            .unwrap()
            .iter()
            .map(|i| i.file_path.clone())
            .collect(),
    };

    let count = targets.len();
    unsafe {
        copy_paths_to_windows_clipboard(&targets)?;
    }
    Ok(count)
}

#[tauri::command]
pub async fn zip_drop_shelf_items(app: AppHandle) -> Result<DropShelfStatePayload, String> {
    let paths: Vec<String> = {
        let state = app.state::<DropShelfState>();
        let guard = state.items.lock().unwrap();
        guard
            .iter()
            .filter(|i| Path::new(&i.file_path).exists())
            .map(|i| i.file_path.clone())
            .collect()
    };

    if paths.is_empty() {
        return Err("Nessun file nella mensola da comprimere".to_string());
    }

    let zip_path = tokio::task::spawn_blocking(move || -> Result<PathBuf, String> {
        let dest_dir = std::env::var("USERPROFILE")
            .map(|u| PathBuf::from(u).join("Desktop"))
            .ok()
            .filter(|p| p.exists())
            .unwrap_or_else(std::env::temp_dir);

        let stamp = Local::now().format("%Y-%m-%d_%H%M%S");
        let zip_file = dest_dir.join(format!("DropShelf_{stamp}.zip"));

        // Usa tar.exe nativo di Windows 10/11 per creare archivi ZIP standard
        let mut cmd = Command::new("tar.exe");
        cmd.arg("-a").arg("-c").arg("-f").arg(&zip_file);

        for p_str in &paths {
            let p = Path::new(p_str);
            if let (Some(parent), Some(name)) = (p.parent(), p.file_name()) {
                cmd.arg("-C").arg(parent).arg(name);
            }
        }

        #[cfg(windows)]
        {
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        let output = cmd
            .output()
            .map_err(|e| format!("Errore avvio tar.exe: {e}"))?;
        if !output.status.success() || !zip_file.exists() {
            let err_txt = String::from_utf8_lossy(&output.stderr).trim().to_string();
            return Err(if err_txt.is_empty() {
                "Impossibile creare l'archivio ZIP".to_string()
            } else {
                format!("Errore creazione ZIP: {err_txt}")
            });
        }

        // Copia subito anche lo ZIP negli appunti file di Windows
        let zip_str = zip_file.to_string_lossy().to_string();
        unsafe {
            let _ = copy_paths_to_windows_clipboard(&[zip_str]);
        }

        Ok(zip_file)
    })
    .await
    .map_err(|e| e.to_string())??;

    let payload = append_paths_internal(&app, &[zip_path]);
    Ok(payload)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_item(name: &str, size_bytes: u64) -> DropShelfItem {
        DropShelfItem {
            id: stable_path_id(name),
            name: name.to_string(),
            file_path: format!(r"C:\Temp\{name}"),
            folder_name: "Temp".to_string(),
            extension: "PDF".to_string(),
            file_type: "pdf".to_string(),
            size_bytes,
            size_label: format_size_bytes(size_bytes),
            is_dir: false,
            added_at_unix: 1_700_000_000,
        }
    }

    #[test]
    fn generates_stable_case_insensitive_path_ids() {
        let a = stable_path_id(r"C:\Users\Demo\Report.PDF");
        let b = stable_path_id(r"c:\users\demo\report.pdf");
        let c = stable_path_id(r"C:\Users\Demo\Altro.pdf");
        assert_eq!(a.len(), 16);
        assert_eq!(a, b);
        assert_ne!(a, c);
    }

    #[test]
    fn formats_file_sizes_across_units_and_classifies_extensions() {
        assert_eq!(format_size_bytes(0), "0 B");
        assert_eq!(format_size_bytes(512), "512 B");
        assert_eq!(format_size_bytes(1024), "1 KB");
        assert_eq!(format_size_bytes(2 * 1024 * 1024 + 512 * 1024), "2.5 MB");
        assert_eq!(format_size_bytes(1024 * 1024 * 1024), "1.00 GB");

        assert_eq!(classify_extension("pdf", true), "folder");
        assert_eq!(classify_extension("docx", false), "doc");
        assert_eq!(classify_extension("xlsx", false), "sheet");
        assert_eq!(classify_extension("pptx", false), "slide");
        assert_eq!(classify_extension("pdf", false), "pdf");
        assert_eq!(classify_extension("png", false), "image");
        assert_eq!(classify_extension("mp4", false), "video");
        assert_eq!(classify_extension("flac", false), "audio");
        assert_eq!(classify_extension("zip", false), "archive");
        assert_eq!(classify_extension("rs", false), "code");
        assert_eq!(classify_extension("bin", false), "file");
    }

    #[test]
    fn builds_payload_summing_item_sizes_and_empty_label() {
        let empty = build_payload(&[]);
        assert_eq!(empty.total_size_bytes, 0);
        assert_eq!(empty.total_size_label, "0 B");
        assert!(empty.items.is_empty());

        let filled = build_payload(&[sample_item("a.pdf", 1024), sample_item("b.pdf", 2048)]);
        assert_eq!(filled.items.len(), 2);
        assert_eq!(filled.total_size_bytes, 3072);
        assert_eq!(filled.total_size_label, "3 KB");
    }
}
