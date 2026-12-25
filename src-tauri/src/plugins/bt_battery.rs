use serde::Serialize;
use std::collections::HashSet;
use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const BT_BATTERY_SCRIPT: &str = r#"
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$devs = Get-PnpDevice -Status OK | Where-Object {
    $_.InstanceId -match '^(BTHENUM|BTHLE|BTHLEDEVICE)\\' -and
    -not [string]::IsNullOrWhiteSpace($_.FriendlyName)
}
$out = @()
foreach ($d in $devs) {
    $p = Get-PnpDeviceProperty -InstanceId $d.InstanceId -KeyName '{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2' -ErrorAction SilentlyContinue
    if ($null -ne $p -and $null -ne $p.Data) {
        $parsed = 0
        if ([int]::TryParse([string]$p.Data, [ref]$parsed) -and $parsed -ge 0 -and $parsed -le 100) {
            $out += [pscustomobject]@{
                id = [string]$d.InstanceId
                name = [string]$d.FriendlyName
                percent = $parsed
            }
        }
    }
}
if ($out.Count -eq 0) {
    [Console]::Out.Write('[]')
} else {
    [Console]::Out.Write((@($out) | ConvertTo-Json -Compress -Depth 2))
}
"#;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BluetoothBatteryDevice {
    pub id: String,
    pub name: String,
    pub percent: u8,
    pub device_kind: String,
}

fn classify_bt_device_kind(name: &str) -> &'static str {
    let low = name.to_ascii_lowercase();
    if [
        "airpods",
        "buds",
        "headset",
        "headphone",
        "cuffie",
        "auricolar",
        "earpod",
        "earbud",
        "wh-",
        "wf-",
        "qc35",
        "qc45",
        "bose",
        "beats",
        "jbl",
        "sennheiser",
        "speaker",
        "cassa",
        "sony",
        "pods",
    ]
    .iter()
    .any(|k| low.contains(k))
    {
        "headphones"
    } else if [
        "mouse",
        "mx master",
        "mx anywhere",
        "trackpad",
        "magic mouse",
    ]
    .iter()
    .any(|k| low.contains(k))
    {
        "mouse"
    } else if ["keyboard", "tastiera", "keychron", "mx keys", "k380"]
        .iter()
        .any(|k| low.contains(k))
    {
        "keyboard"
    } else if [
        "controller",
        "xbox",
        "dualsense",
        "dualshock",
        "joy-con",
        "gamepad",
        "pro controller",
    ]
    .iter()
    .any(|k| low.contains(k))
    {
        "controller"
    } else {
        "other"
    }
}

fn parse_single_bt_entry(val: &serde_json::Value) -> Option<BluetoothBatteryDevice> {
    let obj = val.as_object()?;
    let id = obj.get("id")?.as_str()?.trim();
    let name = obj.get("name")?.as_str()?.trim();
    let pct_i64 = obj.get("percent")?.as_i64()?;
    if id.is_empty() || name.is_empty() || !(0..=100).contains(&pct_i64) {
        return None;
    }
    Some(BluetoothBatteryDevice {
        id: id.to_string(),
        name: name.to_string(),
        percent: pct_i64 as u8,
        device_kind: classify_bt_device_kind(name).to_string(),
    })
}

fn parse_bt_battery_json(raw: &str) -> Vec<BluetoothBatteryDevice> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }
    let Ok(val) = serde_json::from_str::<serde_json::Value>(trimmed) else {
        return Vec::new();
    };

    let raw_items: Vec<BluetoothBatteryDevice> = match val {
        serde_json::Value::Array(arr) => arr.iter().filter_map(parse_single_bt_entry).collect(),
        serde_json::Value::Object(_) => parse_single_bt_entry(&val).into_iter().collect(),
        _ => Vec::new(),
    };

    let mut seen_names = HashSet::new();
    let mut deduped = Vec::new();
    for item in raw_items {
        let key = item.name.to_ascii_lowercase();
        if seen_names.insert(key) {
            deduped.push(item);
        }
    }
    deduped.sort_by_key(|a| a.name.to_ascii_lowercase());
    deduped
}

fn query_bluetooth_batteries_sync() -> Result<Vec<BluetoothBatteryDevice>, String> {
    let mut cmd = Command::new("powershell");
    cmd.args([
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        BT_BATTERY_SCRIPT,
    ]);
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let output = cmd
        .output()
        .map_err(|e| format!("Impossibile leggere i dispositivi Bluetooth: {e}"))?;

    if !output.status.success() {
        return Ok(Vec::new());
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    Ok(parse_bt_battery_json(&stdout))
}

#[tauri::command]
pub async fn get_bluetooth_battery_devices() -> Result<Vec<BluetoothBatteryDevice>, String> {
    tokio::task::spawn_blocking(query_bluetooth_batteries_sync)
        .await
        .map_err(|e| format!("Errore thread batteria Bluetooth: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_bluetooth_device_kinds_by_name() {
        assert_eq!(classify_bt_device_kind("AirPods Pro"), "headphones");
        assert_eq!(classify_bt_device_kind("WH-1000XM5"), "headphones");
        assert_eq!(classify_bt_device_kind("Logitech MX Master 3S"), "mouse");
        assert_eq!(classify_bt_device_kind("Keychron K2 Keyboard"), "keyboard");
        assert_eq!(
            classify_bt_device_kind("Xbox Wireless Controller"),
            "controller"
        );
        assert_eq!(classify_bt_device_kind("Sensore Generico"), "other");
    }

    #[test]
    fn parses_single_object_and_array_bt_battery_json() {
        let single = r#"{"id":"BTHENUM\\1","name":"AirPods Pro","percent":85}"#;
        let parsed_single = parse_bt_battery_json(single);
        assert_eq!(parsed_single.len(), 1);
        assert_eq!(parsed_single[0].percent, 85);
        assert_eq!(parsed_single[0].device_kind, "headphones");

        let arr = r#"[{"id":"1","name":"MX Master 3","percent":40},{"id":"2","name":"AirPods","percent":15}]"#;
        let parsed_arr = parse_bt_battery_json(arr);
        assert_eq!(parsed_arr.len(), 2);
        assert_eq!(parsed_arr[0].name, "AirPods");
        assert_eq!(parsed_arr[1].name, "MX Master 3");
    }

    #[test]
    fn deduplicates_and_rejects_invalid_bt_battery_entries() {
        let raw = r#"[
            {"id":"1","name":"Buds 2","percent":70},
            {"id":"2","name":"buds 2","percent":65},
            {"id":"3","name":"Bad High","percent":140},
            {"id":"4","name":"Bad Neg","percent":-5},
            {"id":"5","name":"","percent":50}
        ]"#;
        let parsed = parse_bt_battery_json(raw);
        assert_eq!(parsed.len(), 1);
        assert_eq!(parsed[0].name, "Buds 2");
        assert_eq!(parsed[0].percent, 70);
        assert!(parse_bt_battery_json("").is_empty());
        assert!(parse_bt_battery_json("not json").is_empty());
    }
}
