import React from "react";
import {
  WhatsAppPreferences,
  WhatsAppStatePayload,
} from "../../types/plugins";

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "WA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

interface WhatsAppExpandedCardProps {
  whatsapp: WhatsAppStatePayload;
  prefs: WhatsAppPreferences;
  isRefreshing?: boolean;
  onRefresh: () => void;
  onOpenWhatsApp: (messageId: string | null) => void;
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  onClearAll: () => void;
}

export const WhatsAppExpandedCard: React.FC<WhatsAppExpandedCardProps> = ({
  whatsapp,
  prefs,
  isRefreshing = false,
  onRefresh,
  onOpenWhatsApp,
  onMarkAsRead,
  onMarkAllAsRead,
  onClearAll,
}) => {
  const visibleItems = whatsapp.items.slice(0, prefs.maxItems);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl bg-emerald-500/[0.06] p-2.5 dark:bg-emerald-400/[0.08]"
    >
      {/* Intestazione */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            WhatsApp
          </span>
          {whatsapp.unreadCount > 0 && (
            <span className="rounded bg-emerald-500 px-1.5 py-0.2 text-[8.5px] font-bold tabular-nums text-white shadow-2xs">
              {whatsapp.unreadCount} nuovi
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {whatsapp.unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllAsRead}
              title="Segna tutti i messaggi come letti"
              className="rounded-lg px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 transition hover:bg-emerald-500/15 dark:text-emerald-300 cursor-pointer"
            >
              Letti
            </button>
          )}

          {whatsapp.items.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              title="Svuota notifiche dalla linguetta"
              className="rounded-lg px-1.5 py-0.5 text-[9px] font-semibold text-rose-600 opacity-80 transition hover:bg-rose-500/15 hover:opacity-100 dark:text-rose-400 cursor-pointer"
            >
              Pulisci
            </button>
          )}

          <button
            type="button"
            onClick={onRefresh}
            title="Aggiorna notifiche WhatsApp"
            className="rounded-full p-1 opacity-75 transition hover:bg-emerald-500/15 hover:opacity-100 cursor-pointer"
          >
            <svg
              className={`h-3 w-3 ${
                isRefreshing ? "animate-spin text-emerald-500" : ""
              }`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0 0 19.95 13M18.36 5.64A9 9 0 0 0 4.05 11"
              />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => onOpenWhatsApp(null)}
            title="Apri WhatsApp"
            className="rounded-lg bg-emerald-500 px-2 py-0.5 text-[9.5px] font-bold text-white shadow-xs transition hover:bg-emerald-400 cursor-pointer"
          >
            Apri
          </button>
        </div>
      </div>

      {/* Elenco notifiche WhatsApp */}
      {visibleItems.length === 0 ? (
        <div className="my-2 flex flex-col items-center justify-center rounded-xl border border-dashed border-emerald-500/30 bg-emerald-500/[0.04] px-3 py-3.5 text-center">
          <div className="text-[11px] font-semibold opacity-80">
            Nessun messaggio WhatsApp
          </div>
          <div className="mt-0.5 text-[9.5px] opacity-60">
            I nuovi messaggi ricevuti da WhatsApp Desktop o Web appariranno qui in tempo reale.
          </div>
        </div>
      ) : (
        <div className="mt-1.5 max-h-[185px] space-y-1 overflow-y-auto pr-0.5">
          {visibleItems.map((item) => (
            <div
              key={item.id}
              onClick={() => onOpenWhatsApp(item.id)}
              title="Clicca per aprire WhatsApp e segnare come letto"
              className={`group flex items-start justify-between gap-2 rounded-xl border px-2 py-1.5 transition cursor-pointer ${
                item.unread
                  ? "border-emerald-500/40 bg-emerald-500/[0.11] hover:bg-emerald-500/[0.18]"
                  : "border-black/5 bg-white/65 hover:bg-emerald-500/12 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-emerald-500/15"
              }`}
            >
              <div className="flex items-start gap-2 min-w-0 flex-1">
                {/* Avatar iniziali */}
                <div
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${
                    item.unread
                      ? "bg-emerald-500 text-white"
                      : "bg-black/10 text-zinc-700 dark:bg-white/15 dark:text-zinc-200"
                  }`}
                >
                  {getInitials(item.sender)}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate text-[10.5px] font-bold leading-tight">
                      {item.sender}
                    </span>
                    {item.groupName && (
                      <span className="truncate max-w-[95px] rounded bg-emerald-500/15 px-1 py-0.2 text-[8px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {item.groupName}
                      </span>
                    )}
                  </div>

                  <div className="mt-0.5 line-clamp-2 break-words text-[10px] leading-snug opacity-80">
                    {prefs.showPreview
                      ? item.message
                      : "Nuovo messaggio (anteprima nascosta)"}
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-end justify-between gap-1 shrink-0">
                <div className="flex items-center gap-1">
                  <span className="text-[8.5px] tabular-nums opacity-60">
                    {item.timeLabel}
                  </span>
                  {item.unread && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  )}
                </div>

                {item.unread && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMarkAsRead(item.id);
                    }}
                    title="Segna come letto"
                    className="rounded px-1 py-0.2 text-[8.5px] font-bold text-emerald-700 opacity-0 transition hover:bg-emerald-500/20 group-hover:opacity-100 dark:text-emerald-300 cursor-pointer"
                  >
                    ✓
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
