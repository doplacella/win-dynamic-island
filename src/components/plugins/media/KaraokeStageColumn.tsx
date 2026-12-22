import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  KaraokeFontSize,
  KaraokeHighlightMode,
  LyricLine,
  LyricsPayload,
  MediaPayload,
  RadioNowPlayingPayload,
  WebRadioStation,
} from "../../../types/plugins";
import { formatOffsetLabel, formatTime } from "./mediaUtils";

const ActiveKaraokeLineContent: React.FC<{
  line: LyricLine;
  effectivePosMs: number;
  highlightMode: KaraokeHighlightMode;
  fontSize: KaraokeFontSize;
}> = ({ line, effectivePosMs, highlightMode, fontSize }) => {
  const sizeClass =
    fontSize === "lg"
      ? "text-[15.5px] tracking-[-0.01em]"
      : fontSize === "sm"
      ? "text-[12.5px] tracking-[-0.005em]"
      : "text-[14px] tracking-[-0.01em]";

  if (line.words && line.words.length > 0 && highlightMode === "fill") {
    return (
      <span
        className={`inline-flex flex-wrap items-center justify-center gap-x-1 leading-snug font-extrabold ${sizeClass}`}
      >
        {line.words.map((w, idx) => {
          const isSung = effectivePosMs >= w.timeMs;
          return (
            <span
              key={`${idx}-${w.timeMs}`}
              style={
                isSung
                  ? {
                      color: "var(--wdi-accent)",
                      textShadow: "0 0 12px var(--wdi-accent-soft)",
                    }
                  : undefined
              }
              className={`transition-colors duration-100 ${
                isSung ? "" : "opacity-55"
              }`}
            >
              {w.text}
            </span>
          );
        })}
      </span>
    );
  }

  if (highlightMode === "fill") {
    const start = line.timeMs;
    const end = Math.max(start + 700, line.endTimeMs || start + 3500);
    const pct = Math.min(
      100,
      Math.max(0, ((effectivePosMs - start) / (end - start)) * 100)
    );

    return (
      <span
        style={{
          backgroundImage: `linear-gradient(90deg, var(--wdi-accent) 0%, currentColor ${pct.toFixed(
            1
          )}%, rgba(128,128,140,0.58) ${Math.min(100, pct + 4).toFixed(1)}%)`,
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          WebkitTextFillColor: "transparent",
        }}
        className={`inline-block font-extrabold leading-snug ${sizeClass}`}
      >
        {line.text}
      </span>
    );
  }

  return (
    <span
      style={{ textShadow: "0 0 14px var(--wdi-accent-soft)" }}
      className={`inline-block font-extrabold leading-snug text-zinc-950 dark:text-white ${sizeClass}`}
    >
      {line.text}
    </span>
  );
};

interface KaraokeStageColumnProps {
  media: MediaPayload | null;
  showingRadioInLeftCard: boolean;
  activeLyrics: LyricsPayload;
  effectivePosMs: number;
  durationMs: number;
  lyricsOffsetMs: number;
  karaokeHighlightMode: KaraokeHighlightMode;
  karaokeFontSize: KaraokeFontSize;
  dynamicMediaBackground?: boolean;
  hasKaraokeTarget: boolean;
  canSeekKaraokeLine: boolean;
  radioActiveStation: WebRadioStation | null;
  radioIsPlaying: boolean;
  radioIsBuffering: boolean;
  radioNowPlaying: RadioNowPlayingPayload | null;
  radioLivePositionMs: number;
  onSeekMs: (positionMs: number) => void;
  onChangeOffsetMs?: (nextOffsetMs: number) => void;
  onSeekRadioLyricsMs?: (positionMs: number) => void;
  activeRetryHandler?: (customTitle?: string, customArtist?: string) => void;
}

export const KaraokeStageColumn: React.FC<KaraokeStageColumnProps> = ({
  media,
  showingRadioInLeftCard,
  activeLyrics,
  effectivePosMs,
  durationMs,
  lyricsOffsetMs,
  karaokeHighlightMode,
  karaokeFontSize,
  dynamicMediaBackground = true,
  hasKaraokeTarget,
  canSeekKaraokeLine,
  radioActiveStation,
  radioIsPlaying,
  radioIsBuffering,
  radioNowPlaying,
  radioLivePositionMs,
  onSeekMs,
  onChangeOffsetMs,
  onSeekRadioLyricsMs,
  activeRetryHandler,
}) => {
  const [showManualSearch, setShowManualSearch] = useState(false);
  const [queryTitle, setQueryTitle] = useState("");
  const [queryArtist, setQueryArtist] = useState("");

  const { activeLineIndex, isInstrumentalBreak } = useMemo(() => {
    if (!activeLyrics.lines.length) {
      return { activeLineIndex: -1, isInstrumentalBreak: false };
    }

    const firstLineMs = activeLyrics.lines[0].timeMs;
    if (
      activeLyrics.status === "synced" &&
      !activeLyrics.instrumental &&
      firstLineMs > 4500 &&
      effectivePosMs + 300 < firstLineMs
    ) {
      return { activeLineIndex: 0, isInstrumentalBreak: true };
    }

    let idx = 0;
    for (let i = 0; i < activeLyrics.lines.length; i++) {
      if (effectivePosMs + 140 >= activeLyrics.lines[i].timeMs) {
        idx = i;
      } else {
        break;
      }
    }

    const curLine = activeLyrics.lines[idx];
    const nextLine = activeLyrics.lines[idx + 1];
    const gapToNext = nextLine ? nextLine.timeMs - curLine.timeMs : 0;
    const interlude =
      activeLyrics.status === "synced" &&
      !activeLyrics.instrumental &&
      gapToNext > 9500 &&
      effectivePosMs > curLine.endTimeMs + 900 &&
      nextLine &&
      effectivePosMs + 700 < nextLine.timeMs;

    return { activeLineIndex: idx, isInstrumentalBreak: Boolean(interlude) };
  }, [activeLyrics, effectivePosMs]);

  const handleOpenManualSearch = () => {
    if (showingRadioInLeftCard) {
      setQueryTitle(radioNowPlaying?.title ?? "");
      setQueryArtist(radioNowPlaying?.artist ?? "");
    } else {
      setQueryTitle(media?.title ?? "");
      setQueryArtist(media?.artist ?? "");
    }
    setShowManualSearch((v) => !v);
  };

  const handleSubmitManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRetryHandler) return;
    activeRetryHandler(queryTitle, queryArtist);
    setShowManualSearch(false);
  };

  const sideFontSizeClass =
    karaokeFontSize === "lg"
      ? "text-[10.5px]"
      : karaokeFontSize === "sm"
      ? "text-[9px]"
      : "text-[10px]";

  const ambientCover = showingRadioInLeftCard
    ? radioActiveStation?.iconUrl?.trim() || null
    : media?.thumbnail || null;

  return (
    <div className="wdi-accent-card relative flex h-full min-h-0 min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-2.5">
      {dynamicMediaBackground && ambientCover && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
        >
          <img
            src={ambientCover}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full scale-125 object-cover opacity-22 blur-2xl saturate-125 transition-opacity duration-700 dark:opacity-26"
          />
          <div className="absolute inset-0 bg-linear-to-b from-white/75 via-white/62 to-white/82 dark:from-zinc-950/76 dark:via-zinc-950/66 dark:to-zinc-950/84" />
        </div>
      )}
      {hasKaraokeTarget && (
      <div className="relative z-10 mb-1 flex items-center justify-between gap-1">
        <div className="flex min-w-0 items-center gap-1.5">
          {activeLyrics.lines.length > 0 && (
            <span className="text-[8px] font-bold uppercase tracking-[0.14em] opacity-45">
              LYRICS
            </span>
          )}
          {activeLyrics.status === "synced" && !activeLyrics.instrumental && (
            <span className="rounded bg-emerald-500/20 px-1 py-0.2 text-[7.5px] font-extrabold text-emerald-700 dark:text-emerald-300">
              SYNC
            </span>
          )}
          {activeLyrics.status === "plain" && (
            <span
              title="Testo non temporizzato: scorrimento stimato sulla durata del brano"
              className="rounded bg-amber-500/20 px-1 py-0.2 text-[7.5px] font-extrabold text-amber-700 dark:text-amber-300"
            >
              TESTO
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
            {showingRadioInLeftCard &&
              onSeekRadioLyricsMs &&
              (activeLyrics.status === "synced" || activeLyrics.status === "plain") &&
              !activeLyrics.instrumental && (
                <div
                  title="Sincronizza la diretta radio: −1s / posizione / +1s (oppure clicca la strofa cantata)"
                  className="flex items-center rounded-md bg-black/5 px-0.5 py-0.2 text-[8px] font-bold tabular-nums dark:bg-white/8"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onSeekRadioLyricsMs(Math.max(0, radioLivePositionMs - 1000))
                    }
                    title="Indietro di 1s"
                    className="px-1 opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    −
                  </button>
                  <span className="px-0.5 opacity-70">
                    {formatTime(radioLivePositionMs / 1000)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onSeekRadioLyricsMs(radioLivePositionMs + 1000)
                    }
                    title="Avanti di 1s"
                    className="px-1 opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              )}

            {!showingRadioInLeftCard &&
              onChangeOffsetMs &&
              (activeLyrics.status === "synced" || activeLyrics.status === "plain") &&
              !activeLyrics.instrumental && (
                <div
                  title="Regola anticipo o ritardo del testo rispetto all'audio"
                  className="flex items-center rounded-md bg-black/5 px-0.5 py-0.2 text-[8px] font-bold tabular-nums dark:bg-white/8"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onChangeOffsetMs(Math.max(-3000, lyricsOffsetMs - 250))
                    }
                    title="Ritarda testo (-0.25s)"
                    className="px-1 opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeOffsetMs(0)}
                    title="Ripristina sincronia a 0.0s"
                    className={`px-0.5 cursor-pointer ${
                      lyricsOffsetMs !== 0
                        ? "text-emerald-600 dark:text-emerald-300"
                        : "opacity-65"
                    }`}
                  >
                    {formatOffsetLabel(lyricsOffsetMs)}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeOffsetMs(Math.min(3000, lyricsOffsetMs + 250))
                    }
                    title="Anticipa testo (+0.25s)"
                    className="px-1 opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              )}

            {activeRetryHandler && (
              <button
                type="button"
                onClick={handleOpenManualSearch}
                title="Cerca manualmente titolo/artista o ricarica il testo"
                className={`rounded-md px-1.5 py-0.5 text-[8.5px] font-bold transition cursor-pointer ${
                  showManualSearch
                    ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950"
                    : "bg-black/5 opacity-75 hover:opacity-100 dark:bg-white/8"
                }`}
              >
                ✎
              </button>
            )}
        </div>
      </div>
      )}

      {showManualSearch && hasKaraokeTarget ? (
        <form
          onSubmit={handleSubmitManualSearch}
          className="relative z-10 my-auto space-y-1.5 rounded-xl border border-black/10 bg-white/80 p-2 dark:border-white/15 dark:bg-zinc-900/90"
        >
          <div className="text-[9px] font-bold opacity-70">
            Cerca testo su LRCLIB
          </div>
          <input
            type="text"
            value={queryTitle}
            onChange={(e) => setQueryTitle(e.target.value)}
            placeholder="Titolo brano..."
            className="w-full rounded-lg border border-black/15 bg-white px-2 py-1 text-[10px] outline-none dark:border-white/15 dark:bg-zinc-950"
          />
          <input
            type="text"
            value={queryArtist}
            onChange={(e) => setQueryArtist(e.target.value)}
            placeholder="Artista..."
            className="w-full rounded-lg border border-black/15 bg-white px-2 py-1 text-[10px] outline-none dark:border-white/15 dark:bg-zinc-950"
          />
          <div className="flex justify-end gap-1">
            <button
              type="button"
              onClick={() => setShowManualSearch(false)}
              className="rounded-md px-2 py-0.5 text-[9px] opacity-70 hover:opacity-100 cursor-pointer"
            >
              Chiudi
            </button>
            <button
              type="submit"
              className="wdi-accent-solid rounded-md px-2.5 py-0.5 text-[9px] font-bold cursor-pointer"
            >
              Cerca
            </button>
          </div>
        </form>
      ) : (
        <div
          style={{
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.72) 18%, black 36%, black 64%, rgba(0,0,0,0.72) 82%, transparent 100%)",
            maskImage:
              "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.72) 18%, black 36%, black 64%, rgba(0,0,0,0.72) 82%, transparent 100%)",
          }}
          className="relative z-10 flex min-h-0 w-full flex-1 flex-col items-center justify-center overflow-hidden px-1 text-center select-none"
        >
          {!hasKaraokeTarget ? (
            <span className="text-[10.5px] font-medium text-zinc-600 dark:text-zinc-300">
              Avvia un brano per il Karaoke
            </span>
          ) : activeLyrics.status === "loading" ||
            (showingRadioInLeftCard &&
              Boolean(radioNowPlaying?.title) &&
              activeLyrics.status === "idle") ? (
            <div className="flex flex-col items-center gap-1.5">
              <div className="flex items-end gap-1 h-3">
                {[0, 0.2, 0.4].map((d, i) => (
                  <span
                    key={i}
                    style={{
                      animationDelay: `${d}s`,
                      backgroundColor: "var(--wdi-accent)",
                    }}
                    className="wdi-eq-active h-3 w-[2.5px] rounded-full"
                  />
                ))}
              </div>
              <span className="text-[10px] font-medium opacity-75">
                Sincronizzazione testo...
              </span>
            </div>
          ) : activeLyrics.lines.length === 0 ? (
            <div className="flex flex-col items-center gap-1.5 px-2">
              {showingRadioInLeftCard && !radioNowPlaying?.title ? (
                <>
                  <span className="text-[10px] font-bold text-rose-600 dark:text-rose-300">
                    ♪ {radioActiveStation?.name}
                  </span>
                  <span className="text-[9.5px] font-medium text-zinc-600 dark:text-zinc-300">
                    {radioIsBuffering
                      ? "Connessione allo stream..."
                      : radioNowPlaying && !radioNowPlaying.supportsIcy
                      ? "Questa emittente non invia metadati brano (ICY)"
                      : radioIsPlaying
                      ? "In attesa del prossimo titolo in onda…"
                      : "Radio in pausa"}
                  </span>
                </>
              ) : (
                <span className="text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
                  Testo non trovato
                </span>
              )}
              {activeRetryHandler && (
                <button
                  type="button"
                  onClick={handleOpenManualSearch}
                  style={{
                    backgroundColor: "var(--wdi-accent-soft)",
                    color: "var(--wdi-accent)",
                  }}
                  className="rounded-lg px-2 py-0.5 text-[9px] font-bold transition hover:opacity-85 cursor-pointer"
                >
                  Cerca manualmente
                </button>
              )}
            </div>
          ) : (
            <div className="flex w-full flex-col items-center justify-center gap-1">
              {isInstrumentalBreak && (
                <div
                  style={{ color: "var(--wdi-accent)" }}
                  className="mb-0.5 flex items-center gap-1.5 text-[9px] font-extrabold tracking-widest"
                >
                  <span>♪</span>
                  <span>• • •</span>
                  <span>♪</span>
                </div>
              )}

              {[-2, -1, 0, 1, 2].map((offset) => {
                const targetIdx = activeLineIndex + offset;
                const line =
                  targetIdx >= 0 && targetIdx < activeLyrics.lines.length
                    ? activeLyrics.lines[targetIdx]
                    : null;

                const isCurrent = offset === 0 && !isInstrumentalBreak;
                const distance = Math.abs(offset);
                const targetOpacity = !line
                  ? 0
                  : isCurrent
                  ? 1
                  : distance === 1
                  ? 0.46
                  : 0.20;
                const targetScale = isCurrent ? 1 : distance === 1 ? 0.90 : 0.84;

                return (
                  <motion.div
                    key={line ? `${targetIdx}-${line.timeMs}` : `empty-${offset}`}
                    initial={false}
                    animate={{
                      opacity: targetOpacity,
                      scale: targetScale,
                      y: 0,
                    }}
                    transition={{
                      duration: 0.22,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    onClick={() => {
                      if (!line) return;
                      if (showingRadioInLeftCard && onSeekRadioLyricsMs) {
                        onSeekRadioLyricsMs(line.timeMs);
                      } else if (durationMs > 0) {
                        onSeekMs(Math.max(0, line.timeMs - lyricsOffsetMs));
                      }
                    }}
                    title={
                      line
                        ? showingRadioInLeftCard
                          ? `${line.text} (clicca per sincronizzare la diretta a questa strofa)`
                          : `${line.text} (clicca per saltare a questo punto)`
                        : undefined
                    }
                    className={`w-full px-1 transition-colors ${
                      line && canSeekKaraokeLine ? "cursor-pointer" : ""
                    } ${
                      isCurrent
                        ? "line-clamp-2"
                        : `line-clamp-1 font-medium text-zinc-600 dark:text-zinc-300 ${sideFontSizeClass}`
                    }`}
                  >
                    {!line ? (
                      "·"
                    ) : isCurrent ? (
                      <ActiveKaraokeLineContent
                        line={line}
                        effectivePosMs={effectivePosMs}
                        highlightMode={karaokeHighlightMode}
                        fontSize={karaokeFontSize}
                      />
                    ) : (
                      line.text
                    )}
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
