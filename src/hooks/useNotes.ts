import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { NoteTag, NotesStatePayload } from "../types/plugins";

const EMPTY_NOTES: NotesStatePayload = {
  items: [],
};

export function useNotes() {
  const [notes, setNotes] = useState<NotesStatePayload>(EMPTY_NOTES);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    invoke<NotesStatePayload>("get_notes_state")
      .then(setNotes)
      .catch(console.error);

    listen<NotesStatePayload>("notes:update", (event) => {
      setNotes(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const addItem = useCallback((text: string, isTodo: boolean, tag: NoteTag = "none") => {
    if (!text.trim()) return;
    invoke<NotesStatePayload>("add_note_item", {
      text: text.trim(),
      isTodo,
      tag: tag === "none" ? null : tag,
    })
      .then(setNotes)
      .catch(console.error);
  }, []);

  const toggleDone = useCallback((id: string) => {
    invoke<NotesStatePayload>("toggle_note_done", { id })
      .then(setNotes)
      .catch(console.error);
  }, []);

  const togglePin = useCallback((id: string) => {
    invoke<NotesStatePayload>("toggle_note_pin", { id })
      .then(setNotes)
      .catch(console.error);
  }, []);

  const setItemTag = useCallback((id: string, tag: NoteTag) => {
    invoke<NotesStatePayload>("set_note_tag", { id, tag })
      .then(setNotes)
      .catch(console.error);
  }, []);

  const deleteItem = useCallback((id: string) => {
    invoke<NotesStatePayload>("delete_note_item", { id })
      .then(setNotes)
      .catch(console.error);
  }, []);

  const clearCompleted = useCallback(() => {
    invoke<NotesStatePayload>("clear_completed_notes")
      .then(setNotes)
      .catch(console.error);
  }, []);

  return {
    notes,
    addItem,
    toggleDone,
    togglePin,
    setItemTag,
    deleteItem,
    clearCompleted,
  };
}
