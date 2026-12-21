use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;
use windows::core::PCWSTR;
use windows::Win32::System::Registry::{
    RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY,
    HKEY_CURRENT_USER, KEY_READ, KEY_WRITE, REG_SZ,
};

const RUN_KEY_PATH: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const APP_VALUE_NAME: &str = "WinDynamicIsland";

fn to_wide_null(s: &str) -> Vec<u16> {
    OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
}

pub fn is_autostart_enabled() -> bool {
    let subkey = to_wide_null(RUN_KEY_PATH);
    let value_name = to_wide_null(APP_VALUE_NAME);
    let mut hkey = HKEY::default();

    unsafe {
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(subkey.as_ptr()),
            0,
            KEY_READ,
            &mut hkey,
        )
        .is_err()
        {
            return false;
        }

        let exists = RegQueryValueExW(
            hkey,
            PCWSTR(value_name.as_ptr()),
            None,
            None,
            None,
            None,
        )
        .is_ok();

        let _ = RegCloseKey(hkey);
        exists
    }
}

pub fn set_autostart_enabled(enable: bool) -> Result<(), String> {
    let subkey = to_wide_null(RUN_KEY_PATH);
    let value_name = to_wide_null(APP_VALUE_NAME);
    let mut hkey = HKEY::default();

    unsafe {
        RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(subkey.as_ptr()),
            0,
            KEY_WRITE,
            &mut hkey,
        )
        .ok()
        .map_err(|e| format!("Impossibile aprire chiave Registro Run: {e:?}"))?;

        let result = if enable {
            let exe_path = std::env::current_exe()
                .map_err(|e| format!("Percorso eseguibile non trovato: {e}"))?;
            let quoted_cmd = format!("\"{}\"", exe_path.display());
            let wide_cmd = to_wide_null(&quoted_cmd);
            let byte_slice = std::slice::from_raw_parts(
                wide_cmd.as_ptr() as *const u8,
                wide_cmd.len() * std::mem::size_of::<u16>(),
            );

            RegSetValueExW(
                hkey,
                PCWSTR(value_name.as_ptr()),
                0,
                REG_SZ,
                Some(byte_slice),
            )
            .ok()
            .map_err(|e| format!("Errore scrittura valore Registro: {e:?}"))
        } else {
            match RegDeleteValueW(hkey, PCWSTR(value_name.as_ptr())).ok() {
                Ok(_) => Ok(()),
                Err(e) if e.code().0 == 0x80070002u32 as i32 => Ok(()),
                Err(e) => Err(format!("Errore rimozione valore Registro: {e:?}")),
            }
        };

        let _ = RegCloseKey(hkey);
        result
    }
}
