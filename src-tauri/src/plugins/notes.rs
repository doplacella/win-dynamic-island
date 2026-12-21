use chrono::{DateTime, Local, Utc};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};

fn default_note_tag() -> String {
    "none".to_string()
}

fn normalize_note_tag(raw: Option<String>) -> String {
    match raw
        .as_deref()
        .map(str::trim)
        .map(str::to_ascii_lowercase)
        .as_deref()
    {
        Some("lavoro") => "lavoro".to_string(),
        Some("personale") => "personale".to_string(),
        Some("urgente") => "urgente".to_string(),
        _ => "none".to_string(),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NoteItem {
    pub id: String,
    pub text: String,
    pub is_todo: bool,
    pub done: bool,
    pub pinned: bool,
    #[serde(default = "default_note_tag")]
    pub tag: String,
    pub created_at_unix: i64,
    pub time_label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct StoredNotesData {
    items: Vec<NoteItem>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NotesStatePayload {
    pub items: Vec<NoteItem>,
}

pub struct NotesState {
    data: Arc<Mutex<StoredNotesData>>,
    storage_path: PathBuf,
}

fn format_note_time(unix_ts: i64) -> String {
    let now_ts = Utc::now().timestamp();
    let diff = (now_ts - unix_ts).max(0);
    if diff < 60 {
        "Adesso".to_string()
    } else if diff < 3600 {
        format!("{}m fa", diff / 60)
    } else if diff < 86_400 {
        format!("{}h fa", diff / 3600)
    } else if let Some(dt) = DateTime::from_timestamp(unix_ts, 0) {
        dt.with_timezone(&Local).format("%d/%m").to_string()
    } else {
        "Salvata".to_string()
    }
}

fn sort_and_refresh(items: &mut [NoteItem]) {
    for item in items.iter_mut() {
        item.time_label = format_note_time(item.created_at_unix);
    }
    items.sort_by(|a, b| {
        b.pinned
            .cmp(&a.pinned)
            .then_with(|| a.done.cmp(&b.done))
            .then_with(|| b.created_at_unix.cmp(&a.created_at_unix))
    });
}

fn persist_notes(path: &Path, data: &StoredNotesData) {
    if let Ok(json) = serde_json::to_string_pretty(data) {
        let _ = fs::write(path, json);
    }
}

fn build_payload(data: &StoredNotesData) -> NotesStatePayload {
    NotesStatePayload {
        items: data.items.clone(),
    }
}

pub fn init_notes(app: &AppHandle) -> NotesState {
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&data_dir);
    let storage_path = data_dir.join("quick_notes.json");

    let mut initial_data: StoredNotesData = fs::read_to_string(&storage_path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();

    sort_and_refresh(&mut initial_data.items);

    NotesState {
        data: Arc::new(Mutex::new(initial_data)),
        storage_path,
    }
}

#[tauri::command]
pub fn get_notes_state(state: State<'_, NotesState>) -> NotesStatePayload {
    let mut guard = state.data.lock().unwrap();
    sort_and_refresh(&mut guard.items);
    build_payload(&guard)
}

#[tauri::command]
pub fn add_note_item(
    text: String,
    is_todo: bool,
    tag: Option<String>,
    app: AppHandle,
    state: State<'_, NotesState>,
) -> NotesStatePayload {
    let clean = text.trim().to_string();
    let normalized_tag = normalize_note_tag(tag);
    let mut guard = state.data.lock().unwrap();
    if !clean.is_empty() {
        let now_ts = Utc::now().timestamp();
        guard.items.insert(
            0,
            NoteItem {
                id: format!("note-{}-{}", now_ts, rand::random::<u32>()),
                text: clean,
                is_todo,
                done: false,
                pinned: false,
                tag: normalized_tag,
                created_at_unix: now_ts,
                time_label: "Adesso".to_string(),
            },
        );
        sort_and_refresh(&mut guard.items);
        persist_notes(&state.storage_path, &guard);
    }

    let payload = build_payload(&guard);
    let _ = app.emit("notes:update", &payload);
    payload
}

#[tauri::command]
pub fn toggle_note_done(
    id: String,
    app: AppHandle,
    state: State<'_, NotesState>,
) -> NotesStatePayload {
    let mut guard = state.data.lock().unwrap();
    if let Some(item) = guard.items.iter_mut().find(|i| i.id == id) {
        item.done = !item.done;
    }
    sort_and_refresh(&mut guard.items);
    persist_notes(&state.storage_path, &guard);

    let payload = build_payload(&guard);
    let _ = app.emit("notes:update", &payload);
    payload
}

#[tauri::command]
pub fn toggle_note_pin(
    id: String,
    app: AppHandle,
    state: State<'_, NotesState>,
) -> NotesStatePayload {
    let mut guard = state.data.lock().unwrap();
    if let Some(item) = guard.items.iter_mut().find(|i| i.id == id) {
        item.pinned = !item.pinned;
    }
    sort_and_refresh(&mut guard.items);
    persist_notes(&state.storage_path, &guard);

    let payload = build_payload(&guard);
    let _ = app.emit("notes:update", &payload);
    payload
}

#[tauri::command]
pub fn set_note_tag(
    id: String,
    tag: String,
    app: AppHandle,
    state: State<'_, NotesState>,
) -> NotesStatePayload {
    let normalized = normalize_note_tag(Some(tag));
    let mut guard = state.data.lock().unwrap();
    if let Some(item) = guard.items.iter_mut().find(|i| i.id == id) {
        item.tag = normalized;
    }
    sort_and_refresh(&mut guard.items);
    persist_notes(&state.storage_path, &guard);

    let payload = build_payload(&guard);
    let _ = app.emit("notes:update", &payload);
    payload
}

#[tauri::command]
pub fn delete_note_item(
    id: String,
    app: AppHandle,
    state: State<'_, NotesState>,
) -> NotesStatePayload {
    let mut guard = state.data.lock().unwrap();
    guard.items.retain(|i| i.id != id);
    persist_notes(&state.storage_path, &guard);

    let payload = build_payload(&guard);
    let _ = app.emit("notes:update", &payload);
    payload
}

#[tauri::command]
pub fn clear_completed_notes(app: AppHandle, state: State<'_, NotesState>) -> NotesStatePayload {
    let mut guard = state.data.lock().unwrap();
    guard.items.retain(|i| !i.done);
    persist_notes(&state.storage_path, &guard);

    let payload = build_payload(&guard);
    let _ = app.emit("notes:update", &payload);
    payload
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_note(id: &str, pinned: bool, done: bool, created_at_unix: i64) -> NoteItem {
        NoteItem {
            id: id.to_string(),
            text: id.to_string(),
            is_todo: true,
            done,
            pinned,
            tag: "none".to_string(),
            created_at_unix,
            time_label: String::new(),
        }
    }

    #[test]
    fn normalizes_note_tags_case_insensitively() {
        assert_eq!(normalize_note_tag(Some("  Lavoro ".to_string())), "lavoro");
        assert_eq!(
            normalize_note_tag(Some("PERSONALE".to_string())),
            "personale"
        );
        assert_eq!(normalize_note_tag(Some("Urgente".to_string())), "urgente");
        assert_eq!(normalize_note_tag(Some("altro".to_string())), "none");
        assert_eq!(normalize_note_tag(None), "none");
    }

    #[test]
    fn sorts_notes_by_pinned_then_undone_then_newest() {
        let now = Utc::now().timestamp();
        let mut items = [
            sample_note("old_undone", false, false, now - 300),
            sample_note("done_recent", false, true, now - 10),
            sample_note("pinned_done", true, true, now - 200),
            sample_note("new_undone", false, false, now - 20),
            sample_note("pinned_undone", true, false, now - 400),
        ];

        sort_and_refresh(&mut items);

        let ordered_ids: Vec<&str> = items.iter().map(|n| n.id.as_str()).collect();
        assert_eq!(
            ordered_ids,
            [
                "pinned_undone",
                "pinned_done",
                "new_undone",
                "old_undone",
                "done_recent",
            ]
        );
        assert!(items.iter().all(|n| !n.time_label.is_empty()));
    }
}
