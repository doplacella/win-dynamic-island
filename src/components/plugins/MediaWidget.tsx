import React from "react";
import { motion } from "motion/react";
import { MediaPayload } from "../../types/plugins";

interface MediaCompactProps {
  media: MediaPayload | null;
}

export const MediaCompact: React.FC<MediaCompactProps> = ({ media }) => {
  if (!media) {
    return (
      <div className="flex items-center gap-1.5 opacity-70">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
        <span className="truncate max-w-[110px]">Nessun media</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 min-w-0 max-w-[165px]">
      {media.thumbnail ? (
        <img
          src={media.thumbnail}
          alt=""
          className="h-4 w-4 shrink-0 rounded-full object-cover ring-1 ring-emerald-400/60"
        />
      ) : (
        <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
      )}

      <span className="truncate font-medium">{media.title}</span>

      <div className="flex h-3 items-end gap-[2px] shrink-0">
        {[0.4, 0.9, 0.6].map((base, idx) => (
          <motion.span
            key={idx}
            animate={
              media.isPlaying
                ? { scaleY: [base, 1, 0.35, base] }
                : { scaleY: 0.3 }
            }
            transition={
              media.isPlaying
                ? {
                    repeat: Infinity,
                    duration: 0.8 + idx * 0.15,
                    ease: "easeInOut",
                  }
                : { duration: 0.2 }
            }
            style={{ originY: 1 }}
            className="h-3 w-[2px] rounded-full bg-emerald-500"
          />
        ))}
      </div>
    </div>
  );
};

interface MediaExpandedCardProps {
  media: MediaPayload | null;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export const MediaExpandedCard: React.FC<MediaExpandedCardProps> = ({
  media,
  onTogglePlayPause,
  onNext,
  onPrev,
}) => {
  const progressPct =
    media && media.durationSec > 0
      ? Math.min(100, (media.positionSec / media.durationSec) * 100)
      : 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl border-[1.5px] border-emerald-500/65 bg-gradient-to-br from-white via-white to-emerald-50/80 p-3 shadow-sm shadow-emerald-500/10
                 dark:border-emerald-400/70 dark:from-zinc-800/95 dark:via-zinc-800/90 dark:to-emerald-950/55"
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
          Media Control
        </span>
        {media?.appName && (
          <span className="truncate max-w-[110px] rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300">
            {media.appName}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        {media?.thumbnail ? (
          <img
            src={media.thumbnail}
            alt={media.album || media.title}
            className="h-10 w-10 shrink-0 rounded-xl object-cover shadow-md ring-1 ring-emerald-400/40"
          />
        ) : (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
            </svg>
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold">
            {media ? media.title : "Nessun brano attivo"}
          </div>
          <div className="truncate text-[11px] opacity-75">
            {media ? media.artist || "Artista sconosciuto" : "Avvia un lettore abilitato"}
          </div>
        </div>
      </div>

      <div className="mt-2">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="mt-1 flex justify-between text-[10px] opacity-65">
          <span>{media ? formatTime(media.positionSec) : "0:00"}</span>
          <span>{media ? formatTime(media.durationSec) : "0:00"}</span>
        </div>
      </div>

      <div className="mt-1 flex items-center justify-center gap-3">
        <button
          disabled={!media}
          onClick={onPrev}
          aria-label="Brano precedente"
          className="rounded-full p-1.5 transition hover:bg-emerald-500/15 disabled:opacity-30"
        >
          <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
          </svg>
        </button>

        <button
          disabled={!media}
          onClick={onTogglePlayPause}
          aria-label={media?.isPlaying ? "Pausa" : "Riproduci"}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md shadow-emerald-500/30 transition hover:scale-105 hover:bg-emerald-400 disabled:opacity-30"
        >
          {media?.isPlaying ? (
            <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
            </svg>
          ) : (
            <svg className="h-3.5 w-3.5 translate-x-[1px]" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>

        <button
          disabled={!media}
          onClick={onNext}
          aria-label="Brano successivo"
          className="rounded-full p-1.5 transition hover:bg-emerald-500/15 disabled:opacity-30"
        >
          <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
          </svg>
        </button>
      </div>
    </div>
  );
};
