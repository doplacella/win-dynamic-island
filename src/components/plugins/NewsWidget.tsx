import React, { useMemo, useState } from "react";
import type {
  NewsAudioEpisode,
  NewsAudioSource,
  NewsBundlePayload,
  NewsPreferences,
  TvItaliaIconEntry,
  WebRadioStation,
} from "../../types/plugins";
import {
  buildNewsPlaybackStation,
  computeFiniteAudioProgress,
  filterNewsArticles,
  formatAudioDuration,
  formatNewsRelativeTime,
  isSquarePhotoLogoUrl,
  normalizeNewsPrefs,
  resolveFiniteSeekTargetSec,
  resolveNewsSourceLogoCandidates,
} from "../../utils/newsCore";

interface NewsExpandedCardProps {
  prefs: NewsPreferences;
  bundle: NewsBundlePayload;
  isLoading: boolean;
  errorMsg: string | null;
  radioActiveStationId: string | null;
  radioIsPlaying: boolean;
  radioIsBuffering: boolean;
  radioError: string | null;
  tvItaliaIcons?: TvItaliaIconEntry[];
  radioStations?: WebRadioStation[];
  radioIsFinite?: boolean;
  radioPositionMs?: number;
  radioDurationMs?: number;
  radioCanSeek?: boolean;
  onSeekRadioMs?: (positionMs: number) => void;
  onTogglePlayPauseAudio?: () => void;
  onRefresh: (forceRefresh?: boolean) => void;
  onOpenUrl: (url: string | null) => void;
  onPlayNewsAudio: (
    station: WebRadioStation,
    opts?: {
      finite?: boolean;
      episodeTitle?: string | null;
      durationSecs?: number | null;
    }
  ) => void;
  onStopAudio: () => void;
  onOpenSettings: () => void;
}

export const NewsExpandedCard: React.FC<NewsExpandedCardProps> = ({
  prefs,
  bundle,
  isLoading,
  errorMsg,
  radioActiveStationId,
  radioIsPlaying,
  radioIsBuffering,
  radioError,
  tvItaliaIcons = [],
  radioStations = [],
  radioIsFinite = false,
  radioPositionMs = 0,
  radioDurationMs = 0,
  radioCanSeek = false,
  onSeekRadioMs,
  onTogglePlayPauseAudio,
  onRefresh,
  onOpenUrl,
  onPlayNewsAudio,
  onStopAudio,
  onOpenSettings,
}) => {
  const safePrefs = useMemo(() => normalizeNewsPrefs(prefs), [prefs]);
  const [sourceFilterId, setSourceFilterId] = useState<string>("all");
  const [query, setQuery] = useState<string>("");
  const [failedLogoUrls, setFailedLogoUrls] = useState<Record<string, true>>({});

  const enabledFeeds = useMemo(
    () => safePrefs.feeds.filter((f) => f.enabled),
    [safePrefs.feeds]
  );
  const enabledAudio = useMemo(
    () => safePrefs.audioSources.filter((a) => a.enabled),
    [safePrefs.audioSources]
  );

  const effectiveFilter =
    sourceFilterId === "all" || enabledFeeds.some((f) => f.id === sourceFilterId)
      ? sourceFilterId
      : "all";

  const visibleArticles = useMemo(
    () => filterNewsArticles(bundle.articles, effectiveFilter, query),
    [bundle.articles, effectiveFilter, query]
  );

  const activeNewsAudio = useMemo(
    () =>
      enabledAudio.find((s) => `news:${s.id}` === radioActiveStationId) ?? null,
    [enabledAudio, radioActiveStationId]
  );

  const handleTileClick = (
    source: NewsAudioSource,
    episode: NewsAudioEpisode | null,
    logoUrl: string | null
  ) => {
    const station = buildNewsPlaybackStation(source, episode, logoUrl);
    if (!station) {
      onRefresh(true);
      return;
    }
    onPlayNewsAudio(station, {
      finite: source.kind === "podcast",
      episodeTitle: source.kind === "podcast" ? episode?.title ?? null : null,
      durationSecs: source.kind === "podcast" ? episode?.durationSecs ?? null : null,
    });
  };

  const partialErrorCount = Object.keys(bundle.errors).length;
  const activeEpisode =
    activeNewsAudio && activeNewsAudio.kind === "podcast"
      ? bundle.episodes[activeNewsAudio.id] ?? null
      : null;
  const showFiniteSeekBar = Boolean(
    activeNewsAudio &&
      activeNewsAudio.kind === "podcast" &&
      radioIsFinite &&
      !radioError
  );
  const finiteProgress = computeFiniteAudioProgress(
    radioPositionMs,
    radioDurationMs
  );
  const canSeekBulletin = Boolean(
    showFiniteSeekBar && radioCanSeek && onSeekRadioMs && radioDurationMs > 0
  );

  const handleBulletinSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canSeekBulletin || !onSeekRadioMs || radioDurationMs <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = (e.clientX - rect.left) / rect.width;
    const targetSec = resolveFiniteSeekTargetSec(ratio, radioDurationMs / 1000);
    if (targetSec !== null) {
      onSeekRadioMs(targetSec * 1000);
    }
  };

  const handleBulletinSeekKeyDown = (
    e: React.KeyboardEvent<HTMLDivElement>
  ) => {
    if (!canSeekBulletin || !onSeekRadioMs || radioDurationMs <= 0) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onSeekRadioMs(Math.max(0, finiteProgress.clampedPosMs - 10_000));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onSeekRadioMs(
        Math.min(radioDurationMs, finiteProgress.clampedPosMs + 10_000)
      );
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="grid grid-cols-[1.18fr_1fr] items-stretch"
    >
      {/* COLONNA SINISTRA: Elenco notizie RSS */}
      <div className="flex min-w-0 flex-col border-r wdi-accent-divider pr-3">
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 opacity-55"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
            </svg>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca notizie..."
              aria-label="Cerca nelle notizie"
              className="h-7 w-full rounded-lg border border-transparent wdi-accent-border-focus bg-black/5 pl-7 pr-6 text-[11px] outline-none placeholder:opacity-55 dark:bg-white/8"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Svuota ricerca notizie"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold opacity-60 hover:opacity-100 cursor-pointer"
              >
                ×
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => onRefresh(true)}
            title="Aggiorna notizie e giornali radio"
            aria-label="Aggiorna notizie e giornali radio"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-black/5 opacity-80 transition wdi-accent-row-hover hover:opacity-100 disabled:opacity-45 dark:bg-white/8 cursor-pointer"
          >
            <svg
              aria-hidden="true"
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin wdi-accent-icon" : ""}`}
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
            onClick={onOpenSettings}
            title="Configura fonti News & GR"
            aria-label="Configura fonti News & GR"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-black/5 opacity-75 transition wdi-accent-row-hover hover:opacity-100 dark:bg-white/8 cursor-pointer"
          >
            <svg
              aria-hidden="true"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              viewBox="0 0 24 24"
            >
              <circle cx="12" cy="12" r="3" />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
              />
            </svg>
          </button>
        </div>

        {/* Filtri rapidi per testata */}
        {enabledFeeds.length > 1 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setSourceFilterId("all")}
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                effectiveFilter === "all"
                  ? "wdi-accent-solid shadow-2xs"
                  : "bg-black/5 opacity-75 hover:opacity-100 dark:bg-white/10"
              }`}
            >
              Tutte
            </button>
            {enabledFeeds.map((feed) => (
              <button
                key={feed.id}
                type="button"
                onClick={() => setSourceFilterId(feed.id)}
                className={`max-w-28 truncate rounded-md px-1.5 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                  effectiveFilter === feed.id
                    ? "wdi-accent-solid shadow-2xs"
                    : "bg-black/5 opacity-75 hover:opacity-100 dark:bg-white/10"
                }`}
              >
                {feed.name}
              </button>
            ))}
          </div>
        )}

        {errorMsg && (
          <div className="mt-1.5 rounded-lg bg-rose-500/15 px-2 py-1 text-[10px] text-rose-600 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {!errorMsg && partialErrorCount > 0 && (
          <div className="mt-1.5 truncate rounded-lg bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
            {partialErrorCount} {partialErrorCount === 1 ? "fonte non ha risposto" : "fonti non hanno risposto"}.
          </div>
        )}

        {visibleArticles.length === 0 ? (
          <div className="mt-2 flex flex-1 flex-col items-center justify-center rounded-xl bg-black/3 px-3 py-5 text-center dark:bg-white/4">
            <div className="text-[11px] font-semibold opacity-80">
              {isLoading
                ? "Caricamento notizie..."
                : enabledFeeds.length === 0
                ? "Nessun feed RSS attivo"
                : query
                ? "Nessun risultato"
                : "Nessuna notizia disponibile"}
            </div>
            <div className="mt-0.5 text-[10px] opacity-65">
              {isLoading
                ? "Lettura feed ANSA, Sky TG24 e Rai News"
                : enabledFeeds.length === 0
                ? "Attiva almeno una fonte in Impostazioni → News & GR."
                : "Premi aggiorna per ricaricare i feed."}
            </div>
          </div>
        ) : (
          <div className="mt-1.5 max-h-48 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {visibleArticles.map((art) => {
              const relTime = formatNewsRelativeTime(art.publishedUnix);
              return (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => onOpenUrl(art.link)}
                  title={`${art.title}\n${art.link}`}
                  className="group flex w-full flex-col gap-0.5 rounded-xl bg-black/3 px-2 py-1.5 text-left transition wdi-accent-row-hover dark:bg-white/4 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="wdi-accent-text truncate font-bold">
                      {art.sourceName}
                    </span>
                    {relTime && (
                      <span className="shrink-0 tabular-nums opacity-55">
                        {relTime}
                      </span>
                    )}
                  </div>
                  <div className="line-clamp-2 text-[11px] font-semibold leading-snug wdi-group-hover-accent-text">
                    {art.title}
                  </div>
                  {safePrefs.showExcerpt && art.summary && (
                    <div className="line-clamp-1 text-[10px] opacity-65">
                      {art.summary}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* COLONNA DESTRA: Tile Giornali Radio & Dirette Live (stile Android Auto) */}
      <div className="flex min-w-0 flex-col justify-between gap-2 pl-3">
        {enabledAudio.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-xl bg-black/3 px-3 py-4 text-center text-[10px] opacity-65 dark:bg-white/4">
            Attiva le sorgenti audio in Impostazioni → News &amp; GR.
          </div>
        ) : (
          <div
            className={`grid flex-1 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 ${
              showFiniteSeekBar || activeNewsAudio ? "max-h-48" : "max-h-60"
            }`}
          >
            {enabledAudio.map((src) => {
              const ep = src.kind === "podcast" ? bundle.episodes[src.id] ?? null : null;
              const logoCandidates = resolveNewsSourceLogoCandidates(
                src,
                ep,
                tvItaliaIcons,
                radioStations
              );
              const logoUrl =
                logoCandidates.find((u) => !failedLogoUrls[u]) ?? null;
              const isSquarePhoto = logoUrl ? isSquarePhotoLogoUrl(logoUrl) : false;
              const isSelected = radioActiveStationId === `news:${src.id}`;
              const isLiveNow = isSelected && radioIsPlaying;
              const isWaiting = isSelected && radioIsBuffering;
              const durLabel = formatAudioDuration(ep?.durationSecs);
              const subText =
                src.kind === "live"
                  ? isLiveNow
                    ? "In onda"
                    : "Diretta audio"
                  : ep
                  ? durLabel
                    ? `Ultimo · ${durLabel}`
                    : "Ultima edizione"
                  : isLoading
                  ? "Ricerca..."
                  : "Premi per caricare";

              return (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => handleTileClick(src, ep, logoUrl)}
                  title={
                    ep
                      ? `${src.name} — ${ep.title}`
                      : `${src.name} (${src.kind === "live" ? "Diretta live" : "Ultimo GR"})`
                  }
                  className={`group flex min-w-0 flex-col justify-between gap-1.5 rounded-xl border p-2 text-left transition cursor-pointer ${
                    isSelected
                      ? "wdi-accent-soft wdi-accent-border-strong shadow-2xs"
                      : "border-black/8 bg-black/3 hover:bg-black/6 dark:border-white/10 dark:bg-white/4 dark:hover:bg-white/8"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        decoding="async"
                        draggable={false}
                        onError={() =>
                          setFailedLogoUrls((prev) =>
                            prev[logoUrl] ? prev : { ...prev, [logoUrl]: true }
                          )
                        }
                        className={
                          isSquarePhoto
                            ? "h-7 w-7 shrink-0 rounded-lg object-cover ring-1 ring-black/10 dark:ring-white/15"
                            : "h-7 w-7 shrink-0 rounded-lg bg-white/90 p-0.5 object-contain ring-1 ring-black/10 dark:bg-white/12 dark:ring-white/15"
                        }
                      />
                    ) : (
                      <span
                        style={{ backgroundColor: src.accentHex }}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-extrabold text-white shadow-2xs"
                      >
                        {src.shortLabel.slice(0, 4)}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                        src.kind === "live"
                          ? isLiveNow
                            ? "bg-rose-500 text-white"
                            : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          : isLiveNow
                          ? "wdi-accent-solid"
                          : "bg-black/8 opacity-75 dark:bg-white/12"
                      }`}
                    >
                      {(isLiveNow || isWaiting) && (
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
                      )}
                      {src.kind === "live" ? "LIVE" : "GR"}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-bold leading-tight wdi-group-hover-accent-text">
                      {src.name}
                    </div>
                    <div className="mt-0.5 truncate text-[10px] opacity-65 tabular-nums">
                      {isWaiting ? "Connessione..." : subText}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {showFiniteSeekBar && activeNewsAudio && (
          <div className="rounded-xl border border-black/8 bg-black/4 px-2 py-1.5 dark:border-white/10 dark:bg-white/5">
            <div className="flex items-center gap-1.5">
              {onTogglePlayPauseAudio && (
                <button
                  type="button"
                  onClick={onTogglePlayPauseAudio}
                  title={
                    radioIsPlaying || radioIsBuffering
                      ? "Metti in pausa notiziario"
                      : "Riprendi notiziario"
                  }
                  aria-label={
                    radioIsPlaying || radioIsBuffering
                      ? "Pausa notiziario"
                      : "Riprendi notiziario"
                  }
                  className="wdi-accent-solid flex h-6 w-6 shrink-0 items-center justify-center rounded-full shadow-2xs transition hover:opacity-90 cursor-pointer"
                >
                  {radioIsPlaying || radioIsBuffering ? (
                    <svg
                      aria-hidden="true"
                      className="h-3 w-3"
                      fill="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                    </svg>
                  ) : (
                    <svg
                      aria-hidden="true"
                      className="h-3 w-3 translate-x-px"
                      fill="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  )}
                </button>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="truncate font-semibold">
                    {activeEpisode?.title ?? activeNewsAudio.name}
                  </span>
                  <span className="shrink-0 font-medium tabular-nums opacity-65">
                    {formatAudioDuration(finiteProgress.elapsedSec) || "0:00"}
                    {radioDurationMs > 0
                      ? ` / ${formatAudioDuration(Math.round(radioDurationMs / 1000))}`
                      : ""}
                  </span>
                </div>

                <div
                  onClick={handleBulletinSeekClick}
                  onKeyDown={handleBulletinSeekKeyDown}
                  role={canSeekBulletin ? "slider" : undefined}
                  tabIndex={canSeekBulletin ? 0 : undefined}
                  aria-label={
                    canSeekBulletin ? "Avanzamento notiziario GR" : undefined
                  }
                  aria-valuemin={canSeekBulletin ? 0 : undefined}
                  aria-valuemax={
                    canSeekBulletin ? Math.round(radioDurationMs / 1000) : undefined
                  }
                  aria-valuenow={
                    canSeekBulletin ? finiteProgress.elapsedSec : undefined
                  }
                  title={
                    canSeekBulletin
                      ? "Clicca o usa ←/→ (±10s) per spostarti nel notiziario"
                      : undefined
                  }
                  className={`group flex h-3 w-full items-center outline-none ${
                    canSeekBulletin ? "cursor-pointer" : ""
                  }`}
                >
                  <div className="relative h-[3px] w-full rounded-full bg-black/12 transition-[height] duration-150 group-hover:h-1 dark:bg-white/15">
                    <div
                      className={`h-full rounded-full transition-[width] duration-200 ${
                        radioIsBuffering && radioDurationMs <= 0
                          ? "animate-pulse bg-amber-400"
                          : ""
                      }`}
                      style={{
                        width:
                          radioDurationMs > 0
                            ? `${finiteProgress.progressPct}%`
                            : radioIsPlaying || radioIsBuffering
                            ? "100%"
                            : "0%",
                        backgroundColor:
                          radioIsBuffering && radioDurationMs <= 0
                            ? undefined
                            : activeNewsAudio.accentHex || "var(--wdi-accent)",
                      }}
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onStopAudio}
                title="Ferma ascolto notiziario"
                aria-label="Ferma ascolto notiziario"
                className="shrink-0 rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-600 transition hover:bg-rose-500/25 dark:text-rose-300 cursor-pointer"
              >
                Stop
              </button>
            </div>
          </div>
        )}

        {activeNewsAudio && !showFiniteSeekBar && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-black/8 bg-black/4 px-2 py-1.5 dark:border-white/10 dark:bg-white/5">
            <div className="flex min-w-0 items-center gap-1.5 text-[10px]">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  radioIsPlaying
                    ? "animate-pulse bg-rose-500"
                    : radioIsBuffering
                    ? "animate-pulse bg-amber-500"
                    : "bg-zinc-400"
                }`}
              />
              <span className="truncate font-semibold">{activeNewsAudio.name}</span>
            </div>
            <button
              type="button"
              onClick={onStopAudio}
              title="Ferma ascolto diretta"
              aria-label="Ferma ascolto diretta"
              className="shrink-0 rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-600 transition hover:bg-rose-500/25 dark:text-rose-300 cursor-pointer"
            >
              Stop
            </button>
          </div>
        )}

        {activeNewsAudio && radioError && (
          <div className="truncate rounded-lg bg-rose-500/15 px-2 py-1 text-[10px] text-rose-600 dark:text-rose-300">
            {radioError}
          </div>
        )}
      </div>
    </div>
  );
};
