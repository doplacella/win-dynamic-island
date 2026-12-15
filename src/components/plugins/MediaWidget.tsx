import React from "react";
import { motion } from "motion/react";
import { MediaPayload } from "../../types/plugins";

interface MediaCompactProps {
  media: MediaPayload | null;
}

export const MediaCompact: React.FC<MediaCompactProps> = ({ media }) => {
  if (!media) {
    return (
      <div className="flex items-center gap-1.5 opacity-65">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
        <span className="truncate max-w-[95px]">Idle</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 min-w-0 max-w-[145px]">
      {media.thumbnail ? (
        <img
          src={media.thumbnail}
          alt=""
          className="h-3.5 w-3.5 shrink-0 rounded-full object-cover ring-1 ring-emerald-400/60"
        />
      ) : (
        <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
      )}

      <span className="truncate font-medium">{media.title}</span>

      <div className="flex h-2.5 items-end gap-[1.5px] shrink-0">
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
            className="h-2.5 w-[2px] rounded-full bg-emerald-500"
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
      className="flex flex-col justify-between rounded-xl border-[1.5px] border-emerald-500/65 bg-gradient-to-br from-white via-white to-emerald-50/80 p-2 shadow-sm shadow-emerald-500/10
                 dark:border-emerald-400/70 dark:from-zinc-800/95 dark:via-zinc-800/90 dark:to-emerald-950/55"
    >
      <div className="flex items-center justify-between gap-1 mb-1">
        <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
          Media
        </span>
        {media?.appName && (
          <span className="truncate max-w-[95px] rounded bg-emerald-500/15 px-1 py-0.2 text-[8px] font-semibold text-emerald-700 dark:text-emerald-300">
            {media.appName}
          </span>
        )}
      </div>

      {/* Riga centrale compatta: Cover + Info + Controlli inline */}
      <div className="flex items-center gap-2 min-w-0">
        {media?.thumbnail ? (
          <img
            src={media.thumbnail}
            alt={media.album || media.title}
            className="h-8 w-8 shrink-0 rounded-lg object-cover shadow-sm ring-1 ring-emerald-400/40"
          />
        ) : (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
            <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
            </svg>
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="truncate text-[11px] font-semibold leading-tight">
            {media ? media.title : "Nessun brano"}
          </div>
          <div className="truncate text-[9.5px] opacity-70 leading-tight mt-0.5">
            {media ? media.artist || "Sconosciuto" : "In attesa"}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            disabled={!media}
            onClick={onPrev}
            aria-label="Precedente"
            className="rounded-full p-1 transition hover:bg-emerald-500/15 disabled:opacity-30"
          >
            <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24">
              <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
            </svg>
          </button>

          <button
            disabled={!media}
            onClick={onTogglePlayPause}
            aria-label={media?.isPlaying ? "Pausa" : "Riproduci"}
            className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm transition hover:scale-105 hover:bg-emerald-400 disabled:opacity-30"
          >
            {media?.isPlaying ? (
              <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
              </svg>
            ) : (
              <svg className="h-3 w-3 translate-x-[0.5px]" fill="currentColor" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z" />
              </svg>
            )}
          </button>

          <button
            disabled={!media}
            onClick={onNext}
            aria-label="Successivo"
            className="rounded-full p-1 transition hover:bg-emerald-500/15 disabled:opacity-30"
          >
            <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24">
              <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Barra avanzamento con tempi inline */}
      <div className="mt-1.5 flex items-center gap-1.5 text-[9px] tabular-nums opacity-65">
        <span>{media ? formatTime(media.positionSec) : "0:00"}</span>
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <span>{media ? formatTime(media.durationSec) : "0:00"}</span>
      </div>
    </div>
  );
};
