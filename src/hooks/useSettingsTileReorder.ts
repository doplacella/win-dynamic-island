import { useEffect, useRef, useState } from "react";
import type { PluginConfig, PluginId } from "../types/plugins";

export interface SettingsTileDragSession {
  id: PluginId;
  startX: number;
  startY: number;
  activated: boolean;
  didReorder: boolean;
}

interface UseSettingsTileReorderOptions {
  plugins: PluginConfig[];
  onSetPlugins: (next: PluginConfig[]) => void;
  onSavePlugins: (next: PluginConfig[]) => void;
}

/**
 * Gestisce il riordino tramite Pointer Events delle tile widget nella finestra Impostazioni
 * (evita conflitti con il drag-and-drop nativo di WebView2).
 */
export function useSettingsTileReorder({
  plugins,
  onSetPlugins,
  onSavePlugins,
}: UseSettingsTileReorderOptions) {
  const [draggingTileId, setDraggingTileId] = useState<PluginId | null>(null);
  const tileRefs = useRef<Partial<Record<PluginId, HTMLDivElement | null>>>({});
  const pluginsRef = useRef<PluginConfig[]>(plugins);
  pluginsRef.current = plugins;
  const onSetPluginsRef = useRef(onSetPlugins);
  onSetPluginsRef.current = onSetPlugins;
  const onSavePluginsRef = useRef(onSavePlugins);
  onSavePluginsRef.current = onSavePlugins;
  const tileDragSessionRef = useRef<SettingsTileDragSession | null>(null);

  useEffect(() => {
    const finishDrag = () => {
      const sess = tileDragSessionRef.current;
      if (!sess) return;
      if (sess.didReorder) {
        onSavePluginsRef.current(pluginsRef.current);
      }
      tileDragSessionRef.current = null;
      setDraggingTileId(null);
    };

    const handlePointerMove = (e: PointerEvent) => {
      const sess = tileDragSessionRef.current;
      if (!sess) return;

      if (e.buttons === 0) {
        finishDrag();
        return;
      }

      if (!sess.activated) {
        const dx = e.clientX - sess.startX;
        const dy = e.clientY - sess.startY;
        if (Math.hypot(dx, dy) < 5) return;
        sess.activated = true;
        setDraggingTileId(sess.id);
      }

      const current = pluginsRef.current;
      const fromIdx = current.findIndex((p) => p.id === sess.id);
      if (fromIdx === -1) return;

      let targetIdx = -1;
      for (let i = 0; i < current.length; i++) {
        const candidate = current[i];
        if (candidate.id === sess.id) continue;
        const el = tileRefs.current[candidate.id];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom
        ) {
          targetIdx = i;
          break;
        }
      }

      if (targetIdx !== -1 && targetIdx !== fromIdx) {
        const next = [...current];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(targetIdx, 0, moved);
        pluginsRef.current = next;
        sess.didReorder = true;
        onSetPluginsRef.current(next);
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
    window.addEventListener("blur", finishDrag);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
      window.removeEventListener("blur", finishDrag);
    };
  }, []);

  return {
    draggingTileId,
    tileRefs,
    tileDragSessionRef,
  };
}
