import React, { useState } from "react";
import { GoogleWorkspacePayload } from "../../types/plugins";

export const CalendarCompact: React.FC<{ google: GoogleWorkspacePayload }> = ({
  google,
}) => {
  if (!google.authenticated || google.events.length === 0) {
    return null;
  }

  const next = google.events[0];
  const badge =
    next.startsInMinutes !== null && next.startsInMinutes >= 0 && next.startsInMinutes <= 60
      ? `tra ${next.startsInMinutes}m`
      : next.timeRange.split(" - ")[0];

  return (
    <div className="flex items-center gap-1.5 truncate text-[11px]">
      <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
      <span className="truncate max-w-[110px]">{next.title}</span>
      <span className="opacity-60">· {badge}</span>
    </div>
  );
};

interface CalendarExpandedCardProps {
  google: GoogleWorkspacePayload;
  onConnect: () => void;
  onSaveCredentialsAndConnect: (clientId: string, clientSecret: string) => void;
  onOpenUrl: (url: string | null) => void;
}

export const CalendarExpandedCard: React.FC<CalendarExpandedCardProps> = ({
  google,
  onConnect,
  onSaveCredentialsAndConnect,
  onOpenUrl,
}) => {
  const [showConfig, setShowConfig] = useState(false);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");

  const needsSetup = !google.hasClientCredentials || showConfig;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId.trim()) return;
    onSaveCredentialsAndConnect(clientId.trim(), clientSecret.trim());
    setShowConfig(false);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl border border-black/5 bg-black/[0.03] p-3 dark:border-white/10 dark:bg-white/[0.04]"
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wider opacity-55">
          Google Calendar
        </span>
        {google.authenticated ? (
          <span className="text-[10px] text-sky-500 font-medium">
            {google.events.length} in arrivo
          </span>
        ) : (
          <button
            onClick={() => setShowConfig((v) => !v)}
            title="Configura Client ID OAuth"
            className="text-[10px] opacity-60 hover:opacity-100"
          >
            {needsSetup ? "Chiudi" : "⚙ Chiavi"}
          </button>
        )}
      </div>

      {!google.authenticated ? (
        needsSetup ? (
          <form onSubmit={handleSave} className="mt-1.5 flex flex-col gap-1.5">
            <input
              type="text"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="Client ID (...apps.googleusercontent.com)"
              className="w-full rounded-lg border border-black/15 bg-white/80 px-2 py-1 text-[11px] outline-none dark:border-white/15 dark:bg-zinc-900/90"
            />
            <input
              type="password"
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder="Client Secret (GOCSPX-...)"
              className="w-full rounded-lg border border-black/15 bg-white/80 px-2 py-1 text-[11px] outline-none dark:border-white/15 dark:bg-zinc-900/90"
            />
            <button
              type="submit"
              disabled={!clientId.trim() || google.authInProgress}
              className="rounded-xl bg-sky-500/20 px-2.5 py-1 text-[11px] font-semibold text-sky-600 transition hover:bg-sky-500/30 disabled:opacity-40 dark:text-sky-400"
            >
              Salva e Connetti Google
            </button>
            {google.lastError && (
              <span className="text-[10px] text-rose-500 line-clamp-2">
                {google.lastError}
              </span>
            )}
          </form>
        ) : (
          <div className="my-2 flex flex-col items-start gap-2">
            <p className="text-xs opacity-70">
              {google.configuredClientIdPreview
                ? `Client ID: ${google.configuredClientIdPreview}`
                : "Collega il tuo account Google."}
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={onConnect}
                disabled={google.authInProgress}
                className="rounded-xl bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-600 transition hover:bg-sky-500/25 disabled:opacity-50 dark:text-sky-400"
              >
                {google.authInProgress ? "Attesa browser..." : "Connetti Google"}
              </button>
              <button
                onClick={() => setShowConfig(true)}
                className="rounded-xl border border-black/10 px-2 py-1.5 text-[11px] opacity-70 hover:opacity-100 dark:border-white/15"
              >
                Modifica ID
              </button>
            </div>
            {google.lastError && (
              <span className="text-[10px] text-rose-500 line-clamp-2">
                {google.lastError}
              </span>
            )}
          </div>
        )
      ) : google.events.length === 0 ? (
        <div className="my-3 text-xs opacity-60">
          Nessun evento imminente in calendario.
        </div>
      ) : (
        <div className="mt-2 space-y-1.5">
          {google.events.map((ev) => (
            <div
              key={ev.id}
              onClick={() => onOpenUrl(ev.meetLink || ev.htmlLink)}
              className="group flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 transition hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold group-hover:text-sky-500">
                  {ev.title}
                </div>
                <div className="text-[10px] opacity-60">{ev.timeRange}</div>
              </div>

              {ev.meetLink && (
                <span className="shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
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
