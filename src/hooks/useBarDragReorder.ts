import { useCallback, useEffect, useRef, useState } from "react";
import type { PluginConfig, PluginId } from "../types/plugins";

interface DragSession {
  id: PluginId;
  startX: number;
  activated: boolean;
  didReorder: boolean;
}

interface UseBarDragReorderOptions {
  plugins: PluginConfig[];
  onSetPlugins: (next: PluginConfig[]) => void;
  onSavePlugins: (next: PluginConfig[]) => void;
  onDragActivated: () => void;
}

/**
 * Gestisce il trascinamento orizzontale e il riordino persistente delle icone
 * nella barra principale tramite Pointer Events, senza riattaccare i listener ad ogni render.
 */
export function useBarDragReorder({
  plugins,
  onSetPlugins,
  onSavePlugins,
  onDragActivated,
}: UseBarDragReorderOptions) {
  const [draggingPluginId, setDraggingPluginId] = useState<PluginId | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState<number>(0);

  const iconButtonRefs = useRef<Partial<Record<PluginId, HTMLButtonElement | null>>>({});
  const pluginsRef = useRef<PluginConfig[]>(plugins);
  pluginsRef.current = plugins;
  const onSetPluginsRef = useRef(onSetPlugins);
  onSetPluginsRef.current = onSetPlugins;
  const onSavePluginsRef = useRef(onSavePlugins);
  onSavePluginsRef.current = onSavePlugins;
  const onDragActivatedRef = useRef(onDragActivated);
  onDragActivatedRef.current = onDragActivated;

  const dragSessionRef = useRef<DragSession | null>(null);
  const dragOffsetXRef = useRef<number>(0);
  const suppressClickRef = useRef<boolean>(false);
  const suppressClickTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const resetDrag = () => {
      dragSessionRef.current = null;
      dragOffsetXRef.current = 0;
      setDraggingPluginId(null);
      setDragOffsetX(0);
    };

    const handleWindowPointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;

      if (e.buttons === 0) {
        resetDrag();
        return;
      }

      const deltaX = e.clientX - session.startX;
      if (!session.activated) {
        if (Math.abs(deltaX) < 5) return;
        session.activated = true;
        onDragActivatedRef.current();
        setDraggingPluginId(session.id);
      }

      const currentPlugins = pluginsRef.current;
      const enabledList = currentPlugins.filter((p) => p.enabled);
      const fromEnabledIdx = enabledList.findIndex((p) => p.id === session.id);
      if (fromEnabledIdx === -1) return;

      const draggedEl = iconButtonRefs.current[session.id];
      const baseCenterX = draggedEl
        ? draggedEl.getBoundingClientRect().left +
          draggedEl.getBoundingClientRect().width / 2 -
          dragOffsetXRef.current
        : session.startX;

      let targetEnabledIdx = fromEnabledIdx;
      for (let i = 0; i < enabledList.length; i++) {
        if (i === fromEnabledIdx) continue;
        const candidate = enabledList[i];
        const el = iconButtonRefs.current[candidate.id];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const midX = rect.left + rect.width / 2;
        if (i < fromEnabledIdx && e.clientX < midX) {
          targetEnabledIdx = i;
          break;
        }
        if (i > fromEnabledIdx && e.clientX > midX) {
          targetEnabledIdx = i;
        }
      }

      if (targetEnabledIdx !== fromEnabledIdx) {
        const targetPluginId = enabledList[targetEnabledIdx].id;
        const fullFromIdx = currentPlugins.findIndex((p) => p.id === session.id);
        const fullToIdx = currentPlugins.findIndex((p) => p.id === targetPluginId);
        if (fullFromIdx !== -1 && fullToIdx !== -1) {
          const next = [...currentPlugins];
          const [moved] = next.splice(fullFromIdx, 1);
          next.splice(fullToIdx, 0, moved);
          pluginsRef.current = next;
          session.didReorder = true;
          onSetPluginsRef.current(next);

          const targetEl = iconButtonRefs.current[targetPluginId];
          if (targetEl) {
            const tRect = targetEl.getBoundingClientRect();
            const newSlotCenter = tRect.left + tRect.width / 2;
            const updatedOff = e.clientX - newSlotCenter;
            dragOffsetXRef.current = updatedOff;
            setDragOffsetX(updatedOff);
            return;
          }
        }
      }

      const clampedOff = Math.max(-160, Math.min(160, e.clientX - baseCenterX));
      dragOffsetXRef.current = clampedOff;
      setDragOffsetX(clampedOff);
    };

    const handleWindowPointerUp = () => {
      const session = dragSessionRef.current;
      if (!session) return;

      if (session.activated) {
        suppressClickRef.current = true;
        if (suppressClickTimerRef.current !== null) {
          window.clearTimeout(suppressClickTimerRef.current);
        }
        suppressClickTimerRef.current = window.setTimeout(() => {
          suppressClickRef.current = false;
          suppressClickTimerRef.current = null;
        }, 60);
        if (session.didReorder) {
          onSavePluginsRef.current(pluginsRef.current);
        }
      }

      resetDrag();
    };

    window.addEventListener("pointermove", handleWindowPointerMove);
    window.addEventListener("pointerup", handleWindowPointerUp);
    window.addEventListener("pointercancel", handleWindowPointerUp);
    window.addEventListener("blur", resetDrag);

    return () => {
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current);
        suppressClickTimerRef.current = null;
      }
      window.removeEventListener("pointermove", handleWindowPointerMove);
      window.removeEventListener("pointerup", handleWindowPointerUp);
      window.removeEventListener("pointercancel", handleWindowPointerUp);
      window.removeEventListener("blur", resetDrag);
    };
  }, []);

  const registerIconButton = useCallback(
    (id: PluginId, el: HTMLButtonElement | null) => {
      iconButtonRefs.current[id] = el;
    },
    []
  );

  const beginDragPointerDown = useCallback((id: PluginId, clientX: number) => {
    dragSessionRef.current = {
      id,
      startX: clientX,
      activated: false,
      didReorder: false,
    };
  }, []);

  const isDragActivated = useCallback(
    () => Boolean(dragSessionRef.current?.activated),
    []
  );

  const consumeSuppressedClick = useCallback(() => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return true;
    }
    return false;
  }, []);

  return {
    draggingPluginId,
    dragOffsetX,
    registerIconButton,
    beginDragPointerDown,
    isDragActivated,
    consumeSuppressedClick,
  };
}
