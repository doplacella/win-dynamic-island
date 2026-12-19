import React from "react";
import { invoke } from "@tauri-apps/api/core";

const DRAG_THRESHOLD_PX = 5;

/**
 * Avvia il trascinamento nativo OLE Win32 (SHDoDragDrop) quando l'utente sposta
 * il puntatore oltre la soglia tenendo premuto il tasto sinistro.
 * Se rilascia entro la soglia, il normale evento onClick resta intatto.
 */
export function beginPointerNativeDrag(
  e: React.PointerEvent,
  paths: string[],
  onDragStarted?: () => void
): void {
  if (e.button !== 0 || paths.length === 0) return;

  const startX = e.clientX;
  const startY = e.clientY;
  let started = false;

  const cleanup = () => {
    window.removeEventListener("pointermove", handleMove, true);
    window.removeEventListener("pointerup", cleanup, true);
    window.removeEventListener("pointercancel", cleanup, true);
  };

  const handleMove = (ev: PointerEvent) => {
    if (started) return;
    if ((ev.buttons & 1) === 0) {
      cleanup();
      return;
    }
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (dx * dx + dy * dy < DRAG_THRESHOLD_PX * DRAG_THRESHOLD_PX) {
      return;
    }
    started = true;
    cleanup();
    onDragStarted?.();
    invoke<string>("start_native_file_drag", { paths }).catch((err) => {
      console.error("[NativeDrag]", err);
    });
  };

  window.addEventListener("pointermove", handleMove, true);
  window.addEventListener("pointerup", cleanup, true);
  window.addEventListener("pointercancel", cleanup, true);
}
