import React from "react";
import { RadioNowPlayingPayload, WebRadioStation } from "../../../types/plugins";
import { StationIcon } from "../../StationIcon";
import { isHlsStreamUrl, isLegacyPlaylistUrl } from "./mediaUtils";

interface WebRadioColumnProps {
  radioStations: WebRadioStation[];
  radioActiveStation: WebRadioStation | null;
  radioIsPlaying: boolean;
  radioIsBuffering: boolean;
  radioError: string | null;
  radioNowPlaying?: RadioNowPlayingPayload | null;
  onSelectRadioStation: (station: WebRadioStation) => void;
  onStopRadio: () => void;
}

export const WebRadioColumn: React.FC<WebRadioColumnProps> = ({
  radioStations,
  radioActiveStation,
  radioIsPlaying,
  radioIsBuffering,
  radioError,
  radioNowPlaying = null,
  onSelectRadioStation,
  onStopRadio,
}) => {
  const nowPlayingText = radioNowPlaying?.title
    ? [radioNowPlaying.title, radioNowPlaying.artist]
        .map((s) => (s ?? "").trim())
        .filter(Boolean)
        .join(" · ")
    : null;

  if (radioStations.length === 0) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl bg-black/3 px-4 py-6 text-center text-xs opacity-70 dark:bg-white/4">
        Nessuna stazione abilitata. Configurale da Impostazioni → Radio.
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col gap-1.5">
      <div className="grid min-h-0 flex-1 content-start grid-cols-3 gap-1.5 overflow-y-auto p-0.5 pr-1">
        {radioStations.map((st) => {
          const isSelected = radioActiveStation?.id === st.id;
          const isLive = isSelected && radioIsPlaying;
          const isWait = isSelected && radioIsBuffering;
          const isActive = isLive || isWait;
          const isHls = isHlsStreamUrl(st.streamUrl);
          const isLegacyPl = isLegacyPlaylistUrl(st.streamUrl);

          const subtitle = isWait
            ? "Connessione…"
            : isLive
            ? nowPlayingText || "In diretta"
            : isLegacyPl
            ? "Playlist legacy"
            : isHls
            ? "HLS"
            : "";

          return (
            <button
              key={st.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                if (isActive) {
                  onStopRadio();
                } else {
                  onSelectRadioStation(st);
                }
              }}
              title={
                isActive
                  ? `Ferma ${st.name}`
                  : isLegacyPl
                  ? `Ascolta ${st.name} · Playlist legacy (.pls/.asx)`
                  : isHls
                  ? `Ascolta ${st.name} · Flusso HLS (.m3u8)`
                  : `Ascolta ${st.name}`
              }
              style={
                isActive && st.accentHex
                  ? {
                      backgroundColor: `${st.accentHex}24`,
                      boxShadow: `inset 0 0 0 1px ${st.accentHex}66`,
                    }
                  : undefined
              }
              className={`group isolate relative flex h-12 min-w-0 items-center gap-2.5 overflow-hidden rounded-xl p-0 pr-2.5 text-left transition cursor-pointer ${
                isActive
                  ? "text-zinc-950 dark:text-white"
                  : isSelected
                  ? "wdi-accent-soft wdi-accent-ring text-zinc-900 dark:text-white"
                  : "bg-black/4 text-zinc-800 hover:bg-black/8 dark:bg-white/5 dark:text-zinc-100 dark:hover:bg-white/10"
              }`}
            >
              <StationIcon
                station={st}
                sizeClass="h-12 w-12"
                roundedClass="rounded-l-xl"
                fit="cover"
                surfaceClassName="bg-transparent"
                textClass="text-[10px]"
              />

              <div className="min-w-0 flex-1 py-1">
                <div className="truncate text-[11px] font-bold leading-tight">
                  {st.name}
                </div>
                {subtitle && (
                  <div
                    className={`mt-0.5 truncate text-[8.5px] font-medium leading-tight ${
                      isActive ? "opacity-90" : "opacity-55"
                    }`}
                  >
                    {subtitle}
                  </div>
                )}
              </div>

              {isLive ? (
                <span
                  aria-hidden="true"
                  className="flex h-3 shrink-0 items-end gap-[1.5px]"
                >
                  {[0, 0.2, 0.4].map((d, i) => (
                    <span
                      key={i}
                      style={{
                        animationDelay: `${d}s`,
                        backgroundColor: "#f43f5e",
                      }}
                      className="wdi-eq-active h-2.5 w-[2px] rounded-full"
                    />
                  ))}
                </span>
              ) : isWait ? (
                <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-amber-400" />
              ) : null}
            </button>
          );
        })}
      </div>

      {radioError && (
        <div
          title={radioError}
          className="shrink-0 line-clamp-2 wrap-break-word rounded-xl border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-[10px] font-medium leading-snug text-rose-700 dark:text-rose-300"
        >
          {radioError}
        </div>
      )}
    </div>
  );
};
