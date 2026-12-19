import React from "react";
import { ToggleSwitch } from "./shared";
import { UltraSidePillId, partitionUltraSidePills } from "../../utils/ultraLayout";
import type { SettingsSectionsContext } from "./context";

export const PillsSettingsSection: React.FC<{ ctx: SettingsSectionsContext }> = ({
  ctx,
}) => {
  const {
    activeSection,
    compactPrefs,
    updateCompactPrefs,
    mediaPrefs,
    updateMediaPrefs,
    google,
    setShowGoogleModal,
    setEditingOauth,
    connectGoogle,
  } = ctx;

  if (activeSection !== "pills") return null;

  const isMailEnabled = compactPrefs.showUnreadMail ?? true;
  const isWhatsAppEnabled = Boolean(compactPrefs.showWhatsApp);
  const isCalendarEnabled = Boolean(compactPrefs.showCalendarEvent);
  const isBatteryEnabled = Boolean(compactPrefs.showBattery);

  const primaryItems = [
    {
      key: "showPrivacyLeds" as const,
      checked: compactPrefs.showPrivacyLeds,
      title: "LED privacy Microfono / Fotocamera",
      desc: "Mostra LED arancione (mic) e verde (webcam) durante le call. Clic apre Riunioni; Shift+Clic silenzia il microfono.",
    },
    {
      key: "showMedia" as const,
      checked: compactPrefs.showMedia,
      title: "Media / Web Radio",
      desc: "Mostra titolo del brano o stazione Web Radio solo mentre è in riproduzione.",
    },
    {
      key: "showPomodoro" as const,
      checked: compactPrefs.showPomodoro,
      title: "Countdown Timer Pomodoro",
      desc: "Visibile solo mentre il timer Focus o una pausa è in esecuzione.",
    },
    {
      key: "showWeather" as const,
      checked: compactPrefs.showWeather,
      title: "Meteo locale (icona e temperatura)",
      desc: "Mostra icona condizione meteo e temperatura attuale quando disponibili.",
    },
    {
      key: "showUnreadMail" as const,
      checked: isMailEnabled,
      title: "Mail non lette (Gmail)",
      desc: "Mostra il contatore di email non lette in Posta in arrivo tramite Google OAuth2 (solo se > 0). Clic apre Gmail nel browser.",
    },
  ];

  const optionalItems = [
    {
      key: "showWhatsApp" as const,
      checked: isWhatsAppEnabled,
      title: "WhatsApp non letti",
      desc: "Mostra il contatore delle notifiche WhatsApp non lette (solo se > 0). Mantiene attivo un controllo leggero in Ultra-compatta.",
    },
    {
      key: "showCalendarEvent" as const,
      checked: isCalendarEnabled,
      title: "Prossimo evento Calendar",
      desc: "Mostra l'orario e il titolo del prossimo appuntamento di oggi (richiede accesso Google).",
    },
    {
      key: "showBattery" as const,
      checked: isBatteryEnabled,
      title: "Batteria",
      desc: "Mostra la percentuale di carica (e stato ricarica / batteria scarica) sui PC con batteria.",
    },
  ];

  const enabledCount =
    primaryItems.filter((i) => i.checked).length +
    optionalItems.filter((i) => i.checked).length;

  const gmailStatusBadge = !google.authenticated ? (
    <button
      type="button"
      onClick={() => {
        if (!google.hasClientCredentials) {
          setEditingOauth(true);
          setShowGoogleModal(true);
        } else {
          connectGoogle();
        }
      }}
      className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 hover:bg-amber-500/25 dark:text-amber-300 cursor-pointer"
    >
      Connetti Google
    </button>
  ) : !google.hasGmailAccess ? (
    <button
      type="button"
      onClick={() => {
        setEditingOauth(false);
        setShowGoogleModal(true);
      }}
      className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 hover:bg-amber-500/25 dark:text-amber-300 cursor-pointer"
    >
      Ricollega per Gmail
    </button>
  ) : (
    <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
      Attivo · {google.unreadMailCount ?? 0} non lette
    </span>
  );

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold">Pillole Ultra-compatta</h1>
          <p className="text-xs opacity-65">
            Scegli quali indicatori compatti visualizzare quando la barra è ridotta in modalità Ultra-compatta.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:text-sky-300">
          {enabledCount}/8 attive
        </span>
      </div>

      {/* Interruttore generale + anteprima visiva */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
              Abilita pillole in modalità Ultra-compatta
            </h2>
            <p className="text-[11px] opacity-60">
              Se disattivato, la pillola mostra soltanto il punto minimo per riaprire la barra completa.
            </p>
          </div>
          <button
            type="button"
            onClick={() => updateCompactPrefs({ enabled: !compactPrefs.enabled })}
            className="cursor-pointer"
          >
            <ToggleSwitch checked={compactPrefs.enabled} />
          </button>
        </div>

        <div className="flex items-center justify-center rounded-xl border border-dashed border-zinc-300/80 bg-zinc-100/70 px-3 py-3 dark:border-zinc-700/80 dark:bg-zinc-950/60">
          {(() => {
            const activePreviewIds: UltraSidePillId[] = [];
            if (compactPrefs.showMedia) activePreviewIds.push("media");
            if (compactPrefs.showPomodoro) activePreviewIds.push("pomodoro");
            if (compactPrefs.showWeather) activePreviewIds.push("weather");
            if (isMailEnabled) activePreviewIds.push("mail");
            if (isCalendarEnabled) activePreviewIds.push("calendar");
            if (isWhatsAppEnabled) activePreviewIds.push("whatsapp");
            if (isBatteryEnabled) activePreviewIds.push("battery");

            const renderPreviewBadge = (id: UltraSidePillId) => {
              switch (id) {
                case "media":
                  return (
                    <span key={id} className="shrink-0 rounded-full bg-emerald-500/25 px-1.5 py-0.5 text-emerald-200">
                      ♪ Brano
                    </span>
                  );
                case "pomodoro":
                  return (
                    <span key={id} className="shrink-0 rounded-full bg-rose-500/25 px-1.5 py-0.5 text-rose-200">
                      24:10
                    </span>
                  );
                case "weather":
                  return (
                    <span key={id} className="shrink-0 rounded-full bg-sky-500/25 px-1.5 py-0.5 text-sky-200">
                      18°
                    </span>
                  );
                case "mail":
                  return (
                    <span key={id} className="shrink-0 rounded-full bg-amber-500/25 px-1.5 py-0.5 text-amber-200">
                      ✉ 3
                    </span>
                  );
                case "whatsapp":
                  return (
                    <span key={id} className="shrink-0 rounded-full bg-emerald-500/25 px-1.5 py-0.5 text-emerald-200">
                      WA 2
                    </span>
                  );
                case "calendar":
                  return (
                    <span key={id} className="shrink-0 rounded-full bg-indigo-500/25 px-1.5 py-0.5 text-indigo-200">
                      15:00 Call
                    </span>
                  );
                case "battery":
                  return (
                    <span key={id} className="shrink-0 rounded-full bg-lime-500/25 px-1.5 py-0.5 text-lime-200">
                      82%
                    </span>
                  );
              }
            };

            if (!compactPrefs.enabled || enabledCount === 0) {
              return (
                <div className="flex items-center justify-center rounded-full bg-zinc-900 px-3 py-1.5 text-[10px] font-bold text-white shadow-sm dark:bg-zinc-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
                </div>
              );
            }

            if (compactPrefs.showPrivacyLeds) {
              const { left, right } = partitionUltraSidePills(activePreviewIds, false);
              return (
                <div className="grid max-w-full grid-cols-[1fr_auto_1fr] items-center gap-1.5 rounded-full bg-zinc-900 px-3 py-1.5 text-[10px] font-bold text-white shadow-sm dark:bg-zinc-800">
                  <div className="flex items-center justify-end gap-1.5">
                    {left.map(renderPreviewBadge)}
                  </div>
                  <span
                    title="LED privacy sempre al centro"
                    className="flex shrink-0 items-center gap-1 rounded-full bg-white/12 px-1.5 py-0.5"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  </span>
                  <div className="flex items-center justify-start gap-1.5">
                    {right.map(renderPreviewBadge)}
                  </div>
                </div>
              );
            }

            return (
              <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-full bg-zinc-900 px-3 py-1.5 text-[10px] font-bold text-white shadow-sm dark:bg-zinc-800">
                {activePreviewIds.map(renderPreviewBadge)}
              </div>
            );
          })()}
        </div>
      </section>

      {/* Pillole principali */}
      <section
        className={`rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 transition-opacity dark:border-zinc-800 dark:bg-zinc-900 ${
          compactPrefs.enabled ? "opacity-100" : "opacity-45 pointer-events-none"
        }`}
      >
        <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
          Pillole principali
        </h2>

        <div className="space-y-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          {primaryItems.map((item) => (
            <div key={item.key} className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold">{item.title}</span>
                    {item.key === "showUnreadMail" && gmailStatusBadge}
                  </div>
                  <p className="mt-0.5 text-[11px] opacity-60">{item.desc}</p>
                  {item.key === "showUnreadMail" && google.authenticated && google.gmailError && (
                    <p className="mt-1 text-[10.5px] font-medium text-amber-700 dark:text-amber-300">
                      {google.gmailError}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => updateCompactPrefs({ [item.key]: !item.checked })}
                  className="shrink-0 cursor-pointer"
                >
                  <ToggleSwitch checked={item.checked} />
                </button>
              </div>

              {item.key === "showMedia" && item.checked && (
                <div className="ml-3 flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/60">
                  <div>
                    <div className="text-[11px] font-semibold">
                      Mostra verso Karaoke in diretta nella pillola Media
                    </div>
                    <div className="text-[10px] opacity-60">
                      Alterna titolo e strofa sincronizzata mentre la musica è in riproduzione.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateMediaPrefs({
                        showCompactLyricLine: !(mediaPrefs.showCompactLyricLine ?? true),
                      })
                    }
                    className="shrink-0 cursor-pointer"
                  >
                    <ToggleSwitch checked={mediaPrefs.showCompactLyricLine ?? true} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Pillole opzionali aggiuntive */}
      <section
        className={`rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 transition-opacity dark:border-zinc-800 dark:bg-zinc-900 ${
          compactPrefs.enabled ? "opacity-100" : "opacity-45 pointer-events-none"
        }`}
      >
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
            Pillole opzionali aggiuntive
          </h2>
          <p className="text-[11px] opacity-60">
            Disattivate per impostazione predefinita: attivarle mantiene attivi in Ultra-compatta i rispettivi controlli leggeri.
          </p>
        </div>

        <div className="space-y-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          {optionalItems.map((item) => (
            <div key={item.key} className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold">{item.title}</div>
                <p className="mt-0.5 text-[11px] opacity-60">{item.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => updateCompactPrefs({ [item.key]: !item.checked })}
                className="shrink-0 cursor-pointer"
              >
                <ToggleSwitch checked={item.checked} />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Nota configurazione Gmail API */}
      <section className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-3.5 text-[11px] leading-relaxed dark:border-amber-400/25 dark:bg-amber-400/[0.06]">
        <span className="font-bold">Nota per Gmail:</span> per leggere il numero di email non lette è necessario abilitare la{" "}
        <span className="font-semibold">Gmail API</span> nel progetto Google Cloud già usato per Calendar, Drive e Contatti, quindi premere{" "}
        <span className="font-semibold">Ricollega</span> dal pulsante Google in alto a sinistra spuntando il permesso di lettura Gmail.
      </section>
    </div>
  );
};
