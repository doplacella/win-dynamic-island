import React, { useState } from "react";
import type { NewsAudioSourceKind } from "../../../types/plugins";
import {
  DEFAULT_NEWS_AUDIO_SOURCES,
  DEFAULT_NEWS_FEEDS,
  isValidNewsHttpUrl,
  makeNewsItemId,
  normalizeNewsPrefs,
} from "../../../utils/newsCore";
import { ToggleSwitch } from "../shared";
import type { SettingsSectionsContext } from "../context";

export const NewsSettingsSection: React.FC<{ ctx: SettingsSectionsContext }> = ({
  ctx,
}) => {
  const { activeSection, newsPrefs, updateNewsPrefs } = ctx;
  const [feedName, setFeedName] = useState("");
  const [feedUrl, setFeedUrl] = useState("");
  const [feedErr, setFeedErr] = useState<string | null>(null);

  const [audioName, setAudioName] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [audioKind, setAudioKind] = useState<NewsAudioSourceKind>("podcast");
  const [audioErr, setAudioErr] = useState<string | null>(null);

  if (activeSection !== "news") return null;

  const safePrefs = normalizeNewsPrefs(newsPrefs);

  const handleToggleFeed = (id: string) => {
    updateNewsPrefs({
      feeds: safePrefs.feeds.map((f) =>
        f.id === id ? { ...f, enabled: !f.enabled } : f
      ),
    });
  };

  const handleRemoveFeed = (id: string) => {
    updateNewsPrefs({
      feeds: safePrefs.feeds.filter((f) => f.id !== id),
    });
  };

  const handleAddFeed = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = feedName.trim();
    const cleanUrl = feedUrl.trim();
    if (!cleanName || !isValidNewsHttpUrl(cleanUrl)) {
      setFeedErr("Inserisci un nome e un URL http:// o https:// valido.");
      return;
    }
    if (safePrefs.feeds.length >= 12) {
      setFeedErr("Massimo 12 feed RSS configurabili.");
      return;
    }
    const baseId = makeNewsItemId("feed", cleanName);
    const id = safePrefs.feeds.some((f) => f.id === baseId)
      ? `${baseId}-${Date.now().toString(36).slice(-4)}`
      : baseId;
    updateNewsPrefs({
      feeds: [
        ...safePrefs.feeds,
        { id, name: cleanName.slice(0, 32), url: cleanUrl, enabled: true },
      ],
    });
    setFeedName("");
    setFeedUrl("");
    setFeedErr(null);
  };

  const handleToggleAudio = (id: string) => {
    updateNewsPrefs({
      audioSources: safePrefs.audioSources.map((a) =>
        a.id === id ? { ...a, enabled: !a.enabled } : a
      ),
    });
  };

  const handleRemoveAudio = (id: string) => {
    updateNewsPrefs({
      audioSources: safePrefs.audioSources.filter((a) => a.id !== id),
    });
  };

  const handleAddAudio = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = audioName.trim();
    const cleanUrl = audioUrl.trim();
    if (!cleanName || !isValidNewsHttpUrl(cleanUrl)) {
      setAudioErr("Inserisci un nome e un URL RSS podcast o stream valido.");
      return;
    }
    if (safePrefs.audioSources.length >= 12) {
      setAudioErr("Massimo 12 sorgenti audio configurabili.");
      return;
    }
    const baseId = makeNewsItemId(audioKind === "live" ? "live" : "gr", cleanName);
    const id = safePrefs.audioSources.some((a) => a.id === baseId)
      ? `${baseId}-${Date.now().toString(36).slice(-4)}`
      : baseId;
    const shortLabel =
      cleanName
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 3) || "GR";
    updateNewsPrefs({
      audioSources: [
        ...safePrefs.audioSources,
        {
          id,
          name: cleanName.slice(0, 32),
          shortLabel,
          kind: audioKind,
          url: cleanUrl,
          accentHex: audioKind === "live" ? "#dc2626" : "#0284c7",
          enabled: true,
        },
      ],
    });
    setAudioName("");
    setAudioUrl("");
    setAudioErr(null);
  };

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold tracking-tight">News &amp; Giornali Radio</h1>
          <p className="text-xs opacity-65">
            Feed RSS testuali (ANSA, Sky TG24, Rai News) e tile audio on-demand o live inviate al player integrato.
          </p>
        </div>
      </div>

      {/* Preferenze visualizzazione */}
      <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold">Mostra breve estratto articolo</div>
            <div className="text-[11px] opacity-60">
              Visualizza una riga di sintesi sotto ogni titolo nella colonna notizie.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={safePrefs.showExcerpt}
            onClick={() => updateNewsPrefs({ showExcerpt: !safePrefs.showExcerpt })}
            className="cursor-pointer"
          >
            <ToggleSwitch checked={safePrefs.showExcerpt} />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div>
            <div className="text-xs font-bold">Articoli per fonte</div>
            <div className="text-[11px] opacity-60">
              Cache locale in memoria di 10 minuti (bypassabile con il tasto aggiorna).
            </div>
          </div>
          <div className="flex items-center gap-1">
            {[4, 6, 8, 12].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => updateNewsPrefs({ maxItemsPerFeed: val })}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  safePrefs.maxItemsPerFeed === val
                    ? "wdi-accent-solid shadow-2xs"
                    : "bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700"
                }`}
              >
                {val}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Gestione Feed RSS testuali */}
      <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold">
            Feed RSS Notizie ({safePrefs.feeds.length}/12)
          </div>
          <button
            type="button"
            onClick={() =>
              updateNewsPrefs({
                feeds: DEFAULT_NEWS_FEEDS.map((f) => ({ ...f })),
              })
            }
            className="wdi-accent-text text-[11px] font-semibold hover:underline cursor-pointer"
          >
            Ripristina predefiniti
          </button>
        </div>

        <div className="space-y-1.5">
          {safePrefs.feeds.map((feed) => (
            <div
              key={feed.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-950/60"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold">{feed.name}</div>
                <div className="truncate font-mono text-[10px] opacity-55">
                  {feed.url}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={feed.enabled}
                onClick={() => handleToggleFeed(feed.id)}
                className="cursor-pointer"
              >
                <ToggleSwitch size="sm" checked={feed.enabled} />
              </button>
              <button
                type="button"
                onClick={() => handleRemoveFeed(feed.id)}
                title={`Rimuovi ${feed.name}`}
                className="rounded-md px-1.5 py-0.5 text-[11px] font-bold text-rose-500 hover:bg-rose-500/15 cursor-pointer"
              >
                ×
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddFeed} className="flex flex-wrap gap-2 pt-1">
          <input
            type="text"
            value={feedName}
            onChange={(e) => setFeedName(e.target.value)}
            placeholder="Nome testata"
            className="w-36 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs outline-none wdi-accent-border-focus dark:border-zinc-800 dark:bg-zinc-950"
          />
          <input
            type="url"
            value={feedUrl}
            onChange={(e) => setFeedUrl(e.target.value)}
            placeholder="https://.../rss.xml"
            className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs outline-none wdi-accent-border-focus dark:border-zinc-800 dark:bg-zinc-950"
          />
          <button
            type="submit"
            className="wdi-accent-solid rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            Aggiungi
          </button>
        </form>
        {feedErr && (
          <div className="text-[11px] font-medium text-rose-500">{feedErr}</div>
        )}
      </section>

      {/* Gestione Tile Audio / Giornali Radio */}
      <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold">
              Giornali Radio &amp; Dirette ({safePrefs.audioSources.length}/12)
            </div>
            <div className="text-[10px] opacity-55">
              I feed GR1/GR2/GR3 provengono dal mirror community raiplaysound-feed.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              updateNewsPrefs({
                audioSources: DEFAULT_NEWS_AUDIO_SOURCES.map((a) => ({ ...a })),
              })
            }
            className="wdi-accent-text text-[11px] font-semibold hover:underline cursor-pointer"
          >
            Ripristina predefiniti
          </button>
        </div>

        <div className="space-y-1.5">
          {safePrefs.audioSources.map((src) => (
            <div
              key={src.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-950/60"
            >
              <span
                style={{ backgroundColor: src.accentHex }}
                className="flex h-6 w-8 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold text-white"
              >
                {src.shortLabel}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-semibold">{src.name}</span>
                  <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none dark:bg-zinc-800">
                    {src.kind === "live" ? "LIVE" : "GR"}
                  </span>
                </div>
                <div className="truncate font-mono text-[10px] opacity-55">
                  {src.url}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={src.enabled}
                onClick={() => handleToggleAudio(src.id)}
                className="cursor-pointer"
              >
                <ToggleSwitch size="sm" checked={src.enabled} />
              </button>
              <button
                type="button"
                onClick={() => handleRemoveAudio(src.id)}
                title={`Rimuovi ${src.name}`}
                className="rounded-md px-1.5 py-0.5 text-[11px] font-bold text-rose-500 hover:bg-rose-500/15 cursor-pointer"
              >
                ×
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddAudio} className="flex flex-wrap gap-2 pt-1">
          <input
            type="text"
            value={audioName}
            onChange={(e) => setAudioName(e.target.value)}
            placeholder="Nome emittente"
            className="w-36 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs outline-none wdi-accent-border-focus dark:border-zinc-800 dark:bg-zinc-950"
          />
          <select
            value={audioKind}
            onChange={(e) => setAudioKind(e.target.value as NewsAudioSourceKind)}
            aria-label="Tipo sorgente audio"
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs outline-none wdi-accent-border-focus dark:border-zinc-800 dark:bg-zinc-950"
          >
            <option value="podcast">Podcast GR</option>
            <option value="live">Diretta live</option>
          </select>
          <input
            type="url"
            value={audioUrl}
            onChange={(e) => setAudioUrl(e.target.value)}
            placeholder="https://.../feed.xml o stream .m3u8/.mp3"
            className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs outline-none wdi-accent-border-focus dark:border-zinc-800 dark:bg-zinc-950"
          />
          <button
            type="submit"
            className="wdi-accent-solid rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            Aggiungi
          </button>
        </form>
        {audioErr && (
          <div className="text-[11px] font-medium text-rose-500">{audioErr}</div>
        )}
      </section>
    </div>
  );
};
