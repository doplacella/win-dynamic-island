import React, { useState } from "react";
import { QuickActionsPayload } from "../../types/plugins";

interface QuickActionsExpandedCardProps {
  quickActions: QuickActionsPayload;
  actionError: string | null;
  busyAction: string | null;
  onToggleBluetooth: () => void;
  onEmptyRecycleBin: () => void;
  onRunSystemAction: (action: string) => void;
}

export const QuickActionsExpandedCard: React.FC<QuickActionsExpandedCardProps> = ({
  quickActions,
  actionError,
  busyAction,
  onToggleBluetooth,
  onEmptyRecycleBin,
  onRunSystemAction,
}) => {
  const [confirmAction, setConfirmAction] = useState<
    "sleep" | "restart" | "recycle" | null
  >(null);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl bg-amber-500/[0.06] p-2.5 dark:bg-amber-400/[0.08]"
    >
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
          Azioni Rapide & Connettività
        </span>
        <button
          type="button"
          onClick={() => onRunSystemAction("settings_network")}
          className="text-[8.5px] font-semibold opacity-70 hover:opacity-100 hover:underline cursor-pointer"
        >
          Rete Windows ↗
        </button>
      </div>

      {/* Griglia 2x3 di azioni rapide */}
      <div className="grid grid-cols-3 gap-1.5">
        {/* 1. Bluetooth */}
        <button
          type="button"
          disabled={!quickActions.bluetoothAvailable || busyAction === "bluetooth"}
          onClick={onToggleBluetooth}
          className={`flex flex-col items-start justify-between rounded-xl border p-2 text-left transition cursor-pointer disabled:opacity-40 ${
            quickActions.bluetoothEnabled
              ? "border-sky-500/40 bg-sky-500/15 text-sky-900 dark:text-sky-100"
              : "border-black/8 bg-white/65 hover:bg-black/5 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/10"
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <svg
              className={`h-4 w-4 ${
                quickActions.bluetoothEnabled
                  ? "text-sky-500"
                  : "opacity-70"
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
                quickActions.bluetoothEnabled ? "bg-sky-500" : "bg-zinc-400/50"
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

        {/* 2. Spegni Schermo */}
        <button
          type="button"
          onClick={() => onRunSystemAction("display_off")}
          className="flex flex-col items-start justify-between rounded-xl border border-black/8 bg-white/65 p-2 text-left transition hover:bg-amber-500/15 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-amber-500/15 cursor-pointer"
        >
          <svg
            className="h-4 w-4 text-amber-600 dark:text-amber-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <rect x="2" y="3" width="20" height="14" rx="2" />
            <path strokeLinecap="round" d="M8 21h8M12 17v4M4 5l16 10" />
          </svg>
          <div className="mt-1.5">
            <div className="text-[10px] font-bold leading-tight">
              Spegni Display
            </div>
            <div className="text-[8.5px] opacity-65">Standby monitor</div>
          </div>
        </button>

        {/* 3. Blocca PC */}
        <button
          type="button"
          onClick={() => onRunSystemAction("lock")}
          className="flex flex-col items-start justify-between rounded-xl border border-black/8 bg-white/65 p-2 text-left transition hover:bg-indigo-500/15 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-indigo-500/15 cursor-pointer"
        >
          <svg
            className="h-4 w-4 text-indigo-600 dark:text-indigo-400"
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

        {/* 4. Svuota Cestino */}
        <button
          type="button"
          disabled={quickActions.recycleBinItems === 0 || busyAction === "recycle"}
          onClick={() => setConfirmAction("recycle")}
          className="flex flex-col items-start justify-between rounded-xl border border-black/8 bg-white/65 p-2 text-left transition hover:bg-emerald-500/15 disabled:opacity-45 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-emerald-500/15 cursor-pointer"
        >
          <svg
            className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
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
            <div className="text-[10px] font-bold leading-tight">
              Svuota Cestino
            </div>
            <div className="text-[8.5px] tabular-nums opacity-65">
              {quickActions.recycleBinItems === 0
                ? "Vuoto"
                : `${quickActions.recycleBinItems} elem · ${quickActions.recycleBinSizeMb.toFixed(0)} MB`}
            </div>
          </div>
        </button>

        {/* 5. Sospendi PC */}
        <button
          type="button"
          onClick={() => setConfirmAction("sleep")}
          className="flex flex-col items-start justify-between rounded-xl border border-black/8 bg-white/65 p-2 text-left transition hover:bg-purple-500/15 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-purple-500/15 cursor-pointer"
        >
          <svg
            className="h-4 w-4 text-purple-600 dark:text-purple-400"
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

        {/* 6. Riavvia PC */}
        <button
          type="button"
          onClick={() => setConfirmAction("restart")}
          className="flex flex-col items-start justify-between rounded-xl border border-black/8 bg-white/65 p-2 text-left transition hover:bg-rose-500/15 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-rose-500/15 cursor-pointer"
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
      </div>

      {/* Barra di conferma per azioni critiche */}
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
