import React, { useState } from "react";
import { QuickActionTileId, QuickActionsPayload } from "../../types/plugins";

const DEFAULT_ENABLED_TILES: QuickActionTileId[] = [
  "bluetooth",
  "wifi",
  "airplane",
  "display_off",
  "lock",
  "recycle",
  "sleep",
  "restart",
  "terminal",
];

interface QuickActionsExpandedCardProps {
  quickActions: QuickActionsPayload;
  enabledActions?: QuickActionTileId[];
  actionError: string | null;
  busyAction: string | null;
  onToggleBluetooth: () => void;
  onToggleWifi?: () => void;
  onToggleAirplaneMode?: () => void;
  onEmptyRecycleBin: () => void;
  onRunSystemAction: (action: string) => void;
}

export const QuickActionsExpandedCard: React.FC<QuickActionsExpandedCardProps> = ({
  quickActions,
  enabledActions,
  actionError,
  busyAction,
  onToggleBluetooth,
  onToggleWifi,
  onToggleAirplaneMode,
  onEmptyRecycleBin,
  onRunSystemAction,
}) => {
  const [confirmAction, setConfirmAction] = useState<
    "sleep" | "restart" | "recycle" | null
  >(null);

  const visibleIds =
    enabledActions && enabledActions.length > 0
      ? enabledActions
      : DEFAULT_ENABLED_TILES;

  const isVisible = (id: QuickActionTileId) => visibleIds.includes(id);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl wdi-accent-card border p-2.5"
    >
      <div className="grid grid-cols-3 gap-1.5">
        {isVisible("bluetooth") && (
          <button
            type="button"
            disabled={!quickActions.bluetoothAvailable || busyAction === "bluetooth"}
            onClick={onToggleBluetooth}
            className={`flex flex-col items-start justify-between rounded-xl border p-2 text-left transition cursor-pointer disabled:opacity-40 ${
              quickActions.bluetoothEnabled
                ? "wdi-accent-border-strong wdi-accent-soft"
                : "border-black/8 bg-white/65 hover:bg-black/5 dark:border-white/10 dark:bg-white/4 dark:hover:bg-white/10"
            }`}
          >
            <div className="flex w-full items-center justify-between">
              <svg
                className={`h-4 w-4 ${
                  quickActions.bluetoothEnabled ? "wdi-accent-icon" : "opacity-70"
                }`}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6.5 6.5l11 11L12 23V1l5.5 5.5-11 11"
                />
              </svg>
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  quickActions.bluetoothEnabled ? "wdi-accent-bg" : "bg-zinc-400/50"
                }`}
              />
            </div>
            <div className="mt-1.5">
              <div className="text-[10px] font-bold leading-tight">Bluetooth</div>
              <div className="text-[8.5px] opacity-65">
                {!quickActions.bluetoothAvailable
                  ? "Non presente"
                  : quickActions.bluetoothEnabled
                  ? "Attivo"
                  : "Spento"}
              </div>
            </div>
          </button>
        )}

        {isVisible("wifi") && (
          <button
            type="button"
            disabled={!quickActions.wifiAvailable || busyAction === "wifi" || !onToggleWifi}
            onClick={() => onToggleWifi?.()}
            className={`flex flex-col items-start justify-between rounded-xl border p-2 text-left transition cursor-pointer disabled:opacity-40 ${
              quickActions.wifiEnabled
                ? "wdi-accent-border-strong wdi-accent-soft"
                : "border-black/8 bg-white/65 hover:bg-black/5 dark:border-white/10 dark:bg-white/4 dark:hover:bg-white/10"
            }`}
          >
            <div className="flex w-full items-center justify-between">
              <svg
                className={`h-4 w-4 ${
                  quickActions.wifiEnabled ? "wdi-accent-icon" : "opacity-70"
                }`}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0" />
                <circle cx="12" cy="20" r="1" fill="currentColor" />
              </svg>
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  quickActions.wifiEnabled ? "wdi-accent-bg" : "bg-zinc-400/50"
                }`}
              />
            </div>
            <div className="mt-1.5">
              <div className="text-[10px] font-bold leading-tight">Wi-Fi</div>
              <div className="text-[8.5px] opacity-65">
                {!quickActions.wifiAvailable
                  ? "Non presente"
                  : quickActions.wifiEnabled
                  ? "Attivo"
                  : "Spento"}
              </div>
            </div>
          </button>
        )}

        {isVisible("airplane") && (
          <button
            type="button"
            disabled={
              (!quickActions.wifiAvailable && !quickActions.bluetoothAvailable) ||
              busyAction === "airplane" ||
              !onToggleAirplaneMode
            }
            onClick={() => onToggleAirplaneMode?.()}
            title={
              quickActions.airplaneModeActive
                ? quickActions.airplaneRestoreHint || "Disattiva Modalità Aereo"
                : "Disattiva temporaneamente le radio attive ricordando lo stato"
            }
            className={`flex flex-col items-start justify-between rounded-xl border p-2 text-left transition cursor-pointer disabled:opacity-40 ${
              quickActions.airplaneModeActive
                ? "border-amber-500/45 bg-amber-500/18 text-amber-900 dark:text-amber-100"
                : "border-black/8 bg-white/65 hover:bg-black/5 dark:border-white/10 dark:bg-white/4 dark:hover:bg-white/10"
            }`}
          >
            <div className="flex w-full items-center justify-between">
              <svg
                className={`h-4 w-4 ${
                  quickActions.airplaneModeActive ? "text-amber-600 dark:text-amber-400" : "opacity-70"
                }`}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"
                />
              </svg>
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  quickActions.airplaneModeActive ? "bg-amber-500" : "bg-zinc-400/50"
                }`}
              />
            </div>
            <div className="mt-1.5">
              <div className="text-[10px] font-bold leading-tight">Aereo</div>
              <div className="truncate text-[8.5px] opacity-65">
                {quickActions.airplaneModeActive
                  ? quickActions.airplaneRestoreHint
                    ? quickActions.airplaneRestoreHint.replace("Ripristina: ", "Off · ")
                    : "Radio off"
                  : "Wireless on"}
              </div>
            </div>
          </button>
        )}

        {isVisible("display_off") && (
          <button
            type="button"
            onClick={() => onRunSystemAction("display_off")}
            className="flex flex-col items-start justify-between rounded-xl border border-black/8 bg-white/65 p-2 text-left transition wdi-accent-row-hover dark:border-white/10 dark:bg-white/4 cursor-pointer"
          >
            <svg
              className="h-4 w-4 wdi-accent-icon"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <rect x="2" y="3" width="20" height="14" rx="2" />
              <path strokeLinecap="round" d="M8 21h8M12 17v4M4 5l16 10" />
            </svg>
            <div className="mt-1.5">
              <div className="text-[10px] font-bold leading-tight">Spegni Display</div>
              <div className="text-[8.5px] opacity-65">Standby monitor</div>
            </div>
          </button>
        )}

        {isVisible("lock") && (
          <button
            type="button"
            onClick={() => onRunSystemAction("lock")}
            className="flex flex-col items-start justify-between rounded-xl border border-black/8 bg-white/65 p-2 text-left transition wdi-accent-row-hover dark:border-white/10 dark:bg-white/4 cursor-pointer"
          >
            <svg
              className="h-4 w-4 wdi-accent-icon"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M8 11V7a4 4 0 0 1 8 0v4"
              />
            </svg>
            <div className="mt-1.5">
              <div className="text-[10px] font-bold leading-tight">Blocca PC</div>
              <div className="text-[8.5px] opacity-65">Win + L</div>
            </div>
          </button>
        )}

        {isVisible("recycle") && (
          <button
            type="button"
            disabled={quickActions.recycleBinItems === 0 || busyAction === "recycle"}
            onClick={() => setConfirmAction("recycle")}
            className="flex flex-col items-start justify-between rounded-xl border border-black/8 bg-white/65 p-2 text-left transition wdi-accent-row-hover disabled:opacity-45 dark:border-white/10 dark:bg-white/4 cursor-pointer"
          >
            <svg
              className="h-4 w-4 wdi-accent-icon"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"
              />
            </svg>
            <div className="mt-1.5">
              <div className="text-[10px] font-bold leading-tight">Svuota Cestino</div>
              <div className="text-[8.5px] tabular-nums opacity-65">
                {quickActions.recycleBinItems === 0
                  ? "Vuoto"
                  : `${quickActions.recycleBinItems} elem · ${quickActions.recycleBinSizeMb.toFixed(0)} MB`}
              </div>
            </div>
          </button>
        )}

        {isVisible("sleep") && (
          <button
            type="button"
            onClick={() => setConfirmAction("sleep")}
            className="flex flex-col items-start justify-between rounded-xl border border-black/8 bg-white/65 p-2 text-left transition wdi-accent-row-hover dark:border-white/10 dark:bg-white/4 cursor-pointer"
          >
            <svg
              className="h-4 w-4 wdi-accent-icon"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
              />
            </svg>
            <div className="mt-1.5">
              <div className="text-[10px] font-bold leading-tight">Sospendi</div>
              <div className="text-[8.5px] opacity-65">Ibernazione / Sleep</div>
            </div>
          </button>
        )}

        {isVisible("restart") && (
          <button
            type="button"
            onClick={() => setConfirmAction("restart")}
            className="flex flex-col items-start justify-between rounded-xl border border-black/8 bg-white/65 p-2 text-left transition hover:bg-rose-500/15 dark:border-white/10 dark:bg-white/4 dark:hover:bg-rose-500/15 cursor-pointer"
          >
            <svg
              className="h-4 w-4 text-rose-600 dark:text-rose-400"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"
              />
            </svg>
            <div className="mt-1.5">
              <div className="text-[10px] font-bold leading-tight">Riavvia</div>
              <div className="text-[8.5px] opacity-65">Riavvio Windows</div>
            </div>
          </button>
        )}

        {isVisible("terminal") && (
          <button
            type="button"
            onClick={() => onRunSystemAction("terminal")}
            title="Apri Windows Terminal (fallback PowerShell)"
            className="flex flex-col items-start justify-between rounded-xl border border-black/8 bg-white/65 p-2 text-left transition wdi-accent-row-hover dark:border-white/10 dark:bg-white/4 cursor-pointer"
          >
            <svg
              className="h-4 w-4 wdi-accent-icon"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <rect x="2" y="4" width="20" height="16" rx="2.5" />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m7 9 3 3-3 3M13 15h4"
              />
            </svg>
            <div className="mt-1.5">
              <div className="text-[10px] font-bold leading-tight">Terminale</div>
              <div className="text-[8.5px] opacity-65">Windows Terminal</div>
            </div>
          </button>
        )}

        {isVisible("settings_sound") && (
          <button
            type="button"
            onClick={() => onRunSystemAction("settings_sound")}
            className="flex flex-col items-start justify-between rounded-xl border border-black/8 bg-white/65 p-2 text-left transition wdi-accent-row-hover dark:border-white/10 dark:bg-white/4 cursor-pointer"
          >
            <svg
              className="h-4 w-4 wdi-accent-icon"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07"
              />
            </svg>
            <div className="mt-1.5">
              <div className="text-[10px] font-bold leading-tight">Audio PC</div>
              <div className="text-[8.5px] opacity-65">Impostazioni suono</div>
            </div>
          </button>
        )}

        {isVisible("settings_focus") && (
          <button
            type="button"
            onClick={() => onRunSystemAction("settings_focus")}
            className="flex flex-col items-start justify-between rounded-xl border border-black/8 bg-white/65 p-2 text-left transition wdi-accent-row-hover dark:border-white/10 dark:bg-white/4 cursor-pointer"
          >
            <svg
              className="h-4 w-4 wdi-accent-icon"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0"
              />
            </svg>
            <div className="mt-1.5">
              <div className="text-[10px] font-bold leading-tight">Non disturbare</div>
              <div className="text-[8.5px] opacity-65">Apri Focus ↗</div>
            </div>
          </button>
        )}
      </div>

      {confirmAction && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/15 px-2.5 py-1.5 text-[10px]">
          <span className="font-semibold">
            {confirmAction === "sleep"
              ? "Confermi la sospensione del PC?"
              : confirmAction === "restart"
              ? "Confermi il riavvio di Windows?"
              : "Svuotare definitivamente il Cestino?"}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                const act = confirmAction;
                setConfirmAction(null);
                if (act === "recycle") {
                  onEmptyRecycleBin();
                } else {
                  onRunSystemAction(act);
                }
              }}
              className="rounded-lg bg-amber-600 px-2 py-0.5 font-bold text-white hover:bg-amber-500 cursor-pointer"
            >
              Conferma
            </button>
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              className="rounded-lg bg-black/10 px-2 py-0.5 font-semibold dark:bg-white/15 cursor-pointer"
            >
              Annulla
            </button>
          </div>
        </div>
      )}

      {actionError && (
        <div className="mt-1 text-[9px] text-rose-500 line-clamp-1">
          {actionError}
        </div>
      )}
    </div>
  );
};
