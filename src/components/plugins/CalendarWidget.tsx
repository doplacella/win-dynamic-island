import React, { useState } from "react";
import { CalendarPreferences, GoogleWorkspacePayload } from "../../types/plugins";

export const CalendarCompact: React.FC<{
  google: GoogleWorkspacePayload;
  prefs: CalendarPreferences;
}> = ({ google, prefs }) => {
  if (!google.authenticated) {
    return null;
  }

  const visibleEvents = prefs.showPastEvents
    ? google.events
    : google.events.filter((e) => !e.isPast);

  if (visibleEvents.length === 0) {
    return null;
  }

  const next = visibleEvents[0];
  const badge = next.isPast
    ? "Fine"
    : next.startsInMinutes !== null && next.startsInMinutes >= 0 && next.startsInMinutes <= 60
    ? `${next.startsInMinutes}m`
    : next.timeRange.split(" - ")[0];

  return (
    <div className="flex items-center gap-1 truncate text-[10.5px]">
      <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
      <span className="truncate max-w-[80px]">{next.title}</span>
      <span className="opacity-65">·{badge}</span>
    </div>
  );
};

interface CalendarExpandedCardProps {
  google: GoogleWorkspacePayload;
  prefs: CalendarPreferences;
  onConnect: () => void;
  onRefresh: () => void;
  onSaveCredentialsAndConnect: (clientId: string, clientSecret: string) => void;
  onOpenUrl: (url: string | null) => void;
}

export const CalendarExpandedCard: React.FC<CalendarExpandedCardProps> = ({
  google,
  prefs,
  onConnect,
  onRefresh,
  onSaveCredentialsAndConnect,
  onOpenUrl,
}) => {
  const [showConfig, setShowConfig] = useState(false);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");

  const needsSetup = !google.hasClientCredentials || showConfig;

  const visibleEvents = prefs.showPastEvents
    ? google.events
    : google.events.filter((e) => !e.isPast);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId.trim()) return;
    onSaveCredentialsAndConnect(clientId.trim(), clientSecret.trim());
    setShowConfig(false);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-xl border-[1.5px] border-indigo-500/65 bg-gradient-to-br from-white via-white to-indigo-50/80 p-2 shadow-sm shadow-indigo-500/10
                 dark:border-indigo-400/70 dark:from-zinc-800/95 dark:via-zinc-800/90 dark:to-indigo-950/55"
    >
      <div className="flex items-center justify-between">
        <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
          Calendar
        </span>
        {google.authenticated ? (
          <div className="flex items-center gap-1">
            <span className="text-[9px] text-indigo-500 dark:text-indigo-300 font-semibold">
              {visibleEvents.length}
            </span>
            <button
              onClick={onRefresh}
              title="Aggiorna eventi"
              className="rounded-full p-0.5 opacity-70 transition hover:bg-indigo-500/15 hover:opacity-100"
            >
              <svg className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0 0 19.95 13M18.36 5.64A9 9 0 0 0 4.05 11" />
              </svg>
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowConfig((v) => !v)}
            title="Configura Client ID OAuth"
            className="text-[9px] font-medium opacity-75 hover:opacity-100"
          >
            {needsSetup ? "Chiudi" : "⚙ Chiavi"}
          </button>
        )}
      </div>

      {!google.authenticated ? (
        needsSetup ? (
          <form onSubmit={handleSave} className="mt-1 flex flex-col gap-1">
            <input
              type="text"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="Client ID (...apps.googleusercontent.com)"
              className="w-full rounded border border-indigo-400/40 bg-white px-1.5 py-0.5 text-[10px] outline-none dark:bg-zinc-900"
            />
            <input
              type="password"
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder="Client Secret (GOCSPX-...)"
              className="w-full rounded border border-indigo-400/40 bg-white px-1.5 py-0.5 text-[10px] outline-none dark:bg-zinc-900"
            />
            <button
              type="submit"
              disabled={!clientId.trim() || google.authInProgress}
              className="rounded-lg bg-indigo-500 px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm transition hover:bg-indigo-400 disabled:opacity-40"
            >
              Salva e Connetti
            </button>
            {google.lastError && (
              <span className="text-[9px] text-rose-500 line-clamp-1">
                {google.lastError}
              </span>
            )}
          </form>
        ) : (
          <div className="my-1 flex flex-col items-start gap-1.5">
            <p className="text-[10px] opacity-75 truncate w-full">
              {google.configuredClientIdPreview
                ? `ID: ${google.configuredClientIdPreview}`
                : "Collega account Google."}
            </p>
            <div className="flex items-center gap-1">
              <button
                onClick={onConnect}
                disabled={google.authInProgress}
                className="rounded-lg bg-indigo-500 px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm transition hover:bg-indigo-400 disabled:opacity-50"
              >
                {google.authInProgress ? "Browser..." : "Connetti"}
              </button>
              <button
                onClick={() => setShowConfig(true)}
                className="rounded-lg border border-black/15 px-1.5 py-0.5 text-[10px] opacity-80 hover:opacity-100 dark:border-white/20"
              >
                Modifica
              </button>
            </div>
            {google.lastError && (
              <span className="text-[9px] text-rose-500 line-clamp-1">
                {google.lastError}
              </span>
            )}
          </div>
        )
      ) : visibleEvents.length === 0 ? (
        <div className="my-1.5 flex flex-col gap-0.5">
          <div className="text-[10.5px] opacity-70">
            {prefs.showPastEvents ? "Nessun evento oggi." : "Nessun evento in arrivo."}
          </div>
          {google.lastError && (
            <span className="text-[9px] text-rose-500 line-clamp-1">
              {google.lastError}
            </span>
          )}
        </div>
      ) : (
        <div className="mt-1 space-y-0.5">
          {visibleEvents.slice(0, 3).map((ev) => (
            <div
              key={ev.id}
              onClick={() => onOpenUrl(ev.meetLink || ev.htmlLink)}
              className={`group flex items-center justify-between gap-1.5 rounded-lg px-1.5 py-0.5 transition hover:bg-indigo-500/15 cursor-pointer ${
                ev.isPast ? "opacity-55" : ""
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="shrink-0 text-[9.5px] font-semibold tabular-nums text-indigo-600 dark:text-indigo-300">
                  {ev.isAllDay ? "Giorno" : ev.timeRange.split(" - ")[0]}
                </span>
                <span className="truncate text-[10.5px] font-medium group-hover:text-indigo-500 dark:group-hover:text-indigo-300">
                  {ev.title}
                </span>
              </div>

              {ev.meetLink && !ev.isPast && (
                <span className="shrink-0 rounded bg-emerald-500/20 px-1 py-0.2 text-[8.5px] font-bold text-emerald-600 dark:text-emerald-400">
                  Meet
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
