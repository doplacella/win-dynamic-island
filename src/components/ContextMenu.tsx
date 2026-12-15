import React, { forwardRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { PluginConfig, PluginId } from "../types/plugins";
import { SystemSettingsPayload } from "../hooks/useSystemSettings";

interface ContextMenuProps {
  open: boolean;
  position: { x: number; y: number };
  plugins: PluginConfig[];
  systemSettings: SystemSettingsPayload;
  googleEmail: string | null;
  onTogglePlugin: (id: PluginId) => void;
  onToggleAutostart: (enabled: boolean) => void;
  onSelectMonitor: (monitorId: string) => void;
  onManageGoogle: () => void;
  onQuit: () => void;
  onClose: () => void;
}

export const ContextMenu = forwardRef<HTMLDivElement, ContextMenuProps>(
  (
    {
      open,
      position,
      plugins,
      systemSettings,
      googleEmail,
      onTogglePlugin,
      onToggleAutostart,
      onSelectMonitor,
      onManageGoogle,
      onQuit,
      onClose,
    },
    ref
  ) => {
    return (
      <AnimatePresence>
        {open && (
          <motion.div
            ref={ref}
            initial={{ opacity: 0, scale: 0.92, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: -6 }}
            transition={{ type: "spring", stiffness: 450, damping: 30 }}
            style={{ left: position.x, top: position.y }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-50 w-64 rounded-2xl border p-1.5 shadow-2xl backdrop-blur-2xl
                       bg-white/92 border-black/10 text-zinc-900
                       dark:bg-zinc-900/95 dark:border-white/15 dark:text-zinc-100"
          >
            <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider uppercase opacity-50">
              Moduli Attivi
            </div>

            <div className="space-y-0.5">
              {plugins.map((plugin) => (
                <button
                  key={plugin.id}
                  onClick={() => onTogglePlugin(plugin.id)}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors
                             hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <span>{plugin.label}</span>
                  <span
                    className={`inline-block h-2 w-2 rounded-full transition-colors ${
                      plugin.enabled
                        ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]"
                        : "bg-zinc-400/40"
                    }`}
                  />
                </button>
              ))}
            </div>

            {systemSettings.monitors.length > 0 && (
              <>
                <div className="my-1.5 h-px bg-black/10 dark:bg-white/10" />
                <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider uppercase opacity-50">
                  Posizione Schermo
                </div>
                <div className="space-y-0.5">
                  {systemSettings.monitors.map((mon) => {
                    const active = mon.id === systemSettings.activeMonitorId;
                    return (
                      <button
                        key={mon.id}
                        onClick={() => onSelectMonitor(mon.id)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors
                                   hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <span className="truncate">{mon.label}</span>
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            active
                              ? "bg-sky-500 shadow-[0_0_8px_rgba(14,165,233,0.75)]"
                              : "border border-zinc-400/50"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <div className="my-1.5 h-px bg-black/10 dark:bg-white/10" />

            <button
              onClick={() => onToggleAutostart(!systemSettings.autostart)}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors
                         hover:bg-black/5 dark:hover:bg-white/10"
            >
              <span>Avvio con Windows</span>
              <span
                className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                  systemSettings.autostart
                    ? "bg-emerald-500"
                    : "bg-zinc-400/40 dark:bg-zinc-700"
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                    systemSettings.autostart ? "translate-x-3.5" : "translate-x-0.5"
                  }`}
                />
              </span>
            </button>

            <button
              onClick={() => {
                onManageGoogle();
                onClose();
              }}
              className="mt-0.5 flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors
                         hover:bg-black/5 dark:hover:bg-white/10"
            >
              <span className="truncate max-w-[155px]">
                {googleEmail ? googleEmail : "Connetti Google"}
              </span>
              <span
                className={`text-[10px] font-semibold ${
                  googleEmail ? "text-rose-500" : "text-sky-500"
                }`}
              >
                {googleEmail ? "Esci" : "OAuth2"}
              </span>
            </button>

            <button
              onClick={onQuit}
              className="mt-0.5 flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium text-rose-600 transition-colors
                         hover:bg-rose-500/10 dark:text-rose-400"
            >
              <span>Chiudi Dynamic Island</span>
              <span className="text-[10px] opacity-60">Esci</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    );
  }
);
