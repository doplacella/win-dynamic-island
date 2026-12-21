use std::collections::HashSet;
use std::path::PathBuf;
use tauri::AppHandle;

const MAX_DRAG_FILES: usize = 64;

fn collect_valid_paths(raw_paths: Vec<String>) -> Vec<PathBuf> {
    let mut seen: HashSet<String> = HashSet::new();
    let mut out: Vec<PathBuf> = Vec::new();
    for raw in raw_paths {
        let trimmed = raw.trim().replace('/', "\\");
        if trimmed.is_empty() {
            continue;
        }
        let key = trimmed.to_ascii_lowercase();
        if seen.contains(&key) {
            continue;
        }
        let path = PathBuf::from(&trimmed);
        if path.exists() {
            seen.insert(key);
            out.push(path);
            if out.len() >= MAX_DRAG_FILES {
                break;
            }
        }
    }
    out
}

#[cfg(windows)]
mod win {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    use std::ffi::{c_void, OsStr};
    use std::os::windows::ffi::OsStrExt;
    use std::path::{Path, PathBuf};
    use std::sync::atomic::{AtomicBool, Ordering};
    use tauri::{AppHandle, Manager};
    use windows::core::GUID;

    const DROPEFFECT_COPY: u32 = 1;
    const DROPEFFECT_LINK: u32 = 4;
    const DRAGDROP_S_DROP: i32 = 0x0004_0100;
    const DRAGDROP_S_CANCEL: i32 = 0x0004_0101;
    const S_OK: i32 = 0;
    const S_FALSE: i32 = 1;

    // IID_IDataObject: {0000010E-0000-0000-C000-000000000046}
    const IID_DATA_OBJECT: GUID = GUID::from_values(
        0x0000_010E,
        0x0000,
        0x0000,
        [0xC0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x46],
    );

    // BHID_DataObject: {B8C0BD9F-ED24-455C-83E6-D5390C4FE8C4}
    const BHID_DATA_OBJECT: GUID = GUID::from_values(
        0xB8C0_BD9F,
        0xED24,
        0x455C,
        [0x83, 0xE6, 0xD5, 0x39, 0x0C, 0x4F, 0xE8, 0xC4],
    );

    static DRAG_IN_PROGRESS: AtomicBool = AtomicBool::new(false);

    struct DragGuard;
    impl Drop for DragGuard {
        fn drop(&mut self) {
            DRAG_IN_PROGRESS.store(false, Ordering::SeqCst);
        }
    }

    struct OleGuard {
        should_uninit: bool,
    }
    impl Drop for OleGuard {
        fn drop(&mut self) {
            if self.should_uninit {
                unsafe {
                    OleUninitialize();
                }
            }
        }
    }

    #[link(name = "ole32")]
    extern "system" {
        fn OleInitialize(pv_reserved: *mut c_void) -> i32;
        fn OleUninitialize();
        fn CoTaskMemFree(pv: *mut c_void);
    }

    #[link(name = "user32")]
    extern "system" {
        fn ReleaseCapture() -> i32;
    }

    #[link(name = "shell32")]
    extern "system" {
        fn SHParseDisplayName(
            psz_name: *const u16,
            pbc: *mut c_void,
            ppidl: *mut *mut c_void,
            sfgao_in: u32,
            psfgao_out: *mut u32,
        ) -> i32;
        fn ILFindLastID(pidl: *const c_void) -> *mut c_void;
        fn SHCreateDataObject(
            pidl_folder: *const c_void,
            cidl: u32,
            apidl: *const *const c_void,
            pdt_inner: *mut c_void,
            riid: *const GUID,
            ppv: *mut *mut c_void,
        ) -> i32;
        fn SHCreateShellItemArrayFromIDLists(
            cidl: u32,
            rgpidl: *const *const c_void,
            ppsi_item_array: *mut *mut c_void,
        ) -> i32;
        fn SHDoDragDrop(
            hwnd: *mut c_void,
            pdtobj: *mut c_void,
            pdsrc: *mut c_void,
            dw_ok_effects: u32,
            pdw_effect: *mut u32,
        ) -> i32;
    }

    fn to_wide_null(s: &OsStr) -> Vec<u16> {
        s.encode_wide().chain(std::iter::once(0)).collect()
    }

    unsafe fn parse_pidl(path: &Path) -> Option<*mut c_void> {
        let wide = to_wide_null(path.as_os_str());
        let mut pidl: *mut c_void = std::ptr::null_mut();
        let hr = SHParseDisplayName(
            wide.as_ptr(),
            std::ptr::null_mut(),
            &mut pidl,
            0,
            std::ptr::null_mut(),
        );
        if hr >= 0 && !pidl.is_null() {
            Some(pidl)
        } else {
            None
        }
    }

    unsafe fn com_release(ptr: *mut c_void) {
        if !ptr.is_null() {
            let vtbl = *(ptr as *const *const *const c_void);
            let release: extern "system" fn(*mut c_void) -> u32 =
                std::mem::transmute(*vtbl.add(2));
            let _ = release(ptr);
        }
    }

    unsafe fn shell_item_array_bind_data_object(sia: *mut c_void) -> *mut c_void {
        if sia.is_null() {
            return std::ptr::null_mut();
        }
        let vtbl = *(sia as *const *const *const c_void);
        // IShellItemArray vtable slot 3: BindToHandler(pbc, bhid, riid, ppvOut)
        let bind_to_handler: extern "system" fn(
            *mut c_void,
            *mut c_void,
            *const GUID,
            *const GUID,
            *mut *mut c_void,
        ) -> i32 = std::mem::transmute(*vtbl.add(3));
        let mut pdo: *mut c_void = std::ptr::null_mut();
        let hr = bind_to_handler(
            sia,
            std::ptr::null_mut(),
            &BHID_DATA_OBJECT,
            &IID_DATA_OBJECT,
            &mut pdo,
        );
        if hr >= 0 && !pdo.is_null() {
            pdo
        } else {
            std::ptr::null_mut()
        }
    }

    unsafe fn create_data_object_for_paths(paths: &[PathBuf]) -> Result<*mut c_void, String> {
        let mut item_pidls: Vec<*mut c_void> = Vec::with_capacity(paths.len());
        for p in paths {
            if let Some(pidl) = parse_pidl(p) {
                item_pidls.push(pidl);
            }
        }
        if item_pidls.is_empty() {
            return Err("Impossibile risolvere i percorsi shell dei file.".to_string());
        }

        // Verifica se tutti gli elementi condividono la stessa cartella padre
        let first_parent = paths.first().and_then(|p| p.parent());
        let same_parent = first_parent.is_some()
            && item_pidls.len() == paths.len()
            && paths.iter().all(|p| match (p.parent(), first_parent) {
                (Some(a), Some(b)) => a
                    .to_string_lossy()
                    .eq_ignore_ascii_case(&b.to_string_lossy()),
                _ => false,
            });

        let mut pdo: *mut c_void = std::ptr::null_mut();

        if same_parent {
            if let Some(parent_path) = first_parent {
                if let Some(parent_pidl) = parse_pidl(parent_path) {
                    let mut child_ptrs: Vec<*const c_void> = Vec::with_capacity(item_pidls.len());
                    for &full_pidl in &item_pidls {
                        let last = ILFindLastID(full_pidl);
                        if !last.is_null() {
                            child_ptrs.push(last as *const c_void);
                        }
                    }
                    if !child_ptrs.is_empty() {
                        let hr = SHCreateDataObject(
                            parent_pidl as *const c_void,
                            child_ptrs.len() as u32,
                            child_ptrs.as_ptr(),
                            std::ptr::null_mut(),
                            &IID_DATA_OBJECT,
                            &mut pdo,
                        );
                        if hr < 0 {
                            pdo = std::ptr::null_mut();
                        }
                    }
                    CoTaskMemFree(parent_pidl);
                }
            }
        }

        // Percorso multi-cartella (es. Area di Appoggio o batch rename misto) o fallback
        if pdo.is_null() {
            let pidl_consts: Vec<*const c_void> =
                item_pidls.iter().map(|&p| p as *const c_void).collect();
            let mut psia: *mut c_void = std::ptr::null_mut();
            let hr = SHCreateShellItemArrayFromIDLists(
                pidl_consts.len() as u32,
                pidl_consts.as_ptr(),
                &mut psia,
            );
            if hr >= 0 && !psia.is_null() {
                pdo = shell_item_array_bind_data_object(psia);
                com_release(psia);
            }
        }

        for pidl in item_pidls {
            CoTaskMemFree(pidl);
        }

        if pdo.is_null() {
            Err("Impossibile creare l'oggetto OLE per il trascinamento.".to_string())
        } else {
            Ok(pdo)
        }
    }

    fn execute_drag_on_current_sta(
        hwnd_raw: isize,
        paths: &[PathBuf],
    ) -> Result<String, String> {
        unsafe {
            let ole_hr = OleInitialize(std::ptr::null_mut());
            let _ole_guard = OleGuard {
                should_uninit: ole_hr == S_OK || ole_hr == S_FALSE,
            };

            let pdo = create_data_object_for_paths(paths)?;
            let _ = ReleaseCapture();

            let mut effect: u32 = 0;
            let hr = SHDoDragDrop(
                hwnd_raw as *mut c_void,
                pdo,
                std::ptr::null_mut(),
                DROPEFFECT_COPY | DROPEFFECT_LINK,
                &mut effect,
            );
            com_release(pdo);

            if hr == DRAGDROP_S_DROP {
                Ok("dropped".to_string())
            } else if hr == DRAGDROP_S_CANCEL {
                Ok("cancelled".to_string())
            } else if hr >= 0 {
                Ok("completed".to_string())
            } else {
                Err(format!("SHDoDragDrop fallito (HRESULT 0x{:08X})", hr as u32))
            }
        }
    }

    pub async fn start_drag(paths: Vec<PathBuf>, app: AppHandle) -> Result<String, String> {
        if DRAG_IN_PROGRESS
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_err()
        {
            return Ok("busy".to_string());
        }

        let (tx, rx) = tokio::sync::oneshot::channel::<Result<String, String>>();
        let hwnd_raw: isize = app
            .get_webview_window("main")
            .and_then(|win| {
                let handle = win.window_handle().ok()?;
                match handle.as_raw() {
                    RawWindowHandle::Win32(h) => Some(h.hwnd.get()),
                    _ => None,
                }
            })
            .unwrap_or(0);

        let schedule_res = app.run_on_main_thread(move || {
            let _guard = DragGuard;
            let res = execute_drag_on_current_sta(hwnd_raw, &paths);
            let _ = tx.send(res);
        });

        if let Err(err) = schedule_res {
            DRAG_IN_PROGRESS.store(false, Ordering::SeqCst);
            return Err(format!("Impossibile avviare drag OLE sul thread UI: {err}"));
        }

        rx.await
            .map_err(|_| "Operazione di trascinamento interrotta.".to_string())?
    }
}

#[cfg(not(windows))]
mod win {
    use std::path::PathBuf;
    use tauri::AppHandle;

    pub async fn start_drag(_paths: Vec<PathBuf>, _app: AppHandle) -> Result<String, String> {
        Err("Il drag-out nativo OLE è supportato solo su Windows.".to_string())
    }
}

#[tauri::command]
pub async fn start_native_file_drag(
    paths: Vec<String>,
    app: AppHandle,
) -> Result<String, String> {
    let valid_paths = collect_valid_paths(paths);
    if valid_paths.is_empty() {
        return Err("Nessun file valido disponibile per il trascinamento.".to_string());
    }
    win::start_drag(valid_paths, app).await
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn deduplicates_and_filters_existing_paths() {
        let dir = std::env::temp_dir().join(format!("wdi_drag_test_{}", std::process::id()));
        let _ = std::fs::create_dir_all(&dir);
        let f1 = dir.join("sample.txt");
        let _ = std::fs::write(&f1, b"ok");
        let f1_str = f1.to_string_lossy().to_string();
        let f1_upper = f1_str.to_uppercase();
        let f1_slash = f1_str.replace('\\', "/");
        let missing = dir.join("does_not_exist.txt").to_string_lossy().to_string();

        let res = collect_valid_paths(vec![
            "".to_string(),
            f1_slash,
            f1_upper,
            missing,
        ]);
        assert_eq!(res.len(), 1);
        assert_eq!(res[0].file_name().unwrap(), "sample.txt");

        let _ = std::fs::remove_dir_all(&dir);
    }
}
