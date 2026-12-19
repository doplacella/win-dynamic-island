import React from "react";
import { WebRadioStation } from "../../../types/plugins";
import { StationIcon } from "../../StationIcon";
import { isHlsStreamUrl, isLegacyPlaylistUrl } from "./mediaUtils";

interface WebRadioColumnProps {
  radioStations: WebRadioStation[];
  radioActiveStation: WebRadioStation | null;
  radioIsPlaying: boolean;
  radioIsBuffering: boolean;
  isSyncingRadioIcons: boolean;
  onSelectRadioStation: (station: WebRadioStation) => void;
  onSyncRadioIcons: () => void;
  onOpenRadioSettings: () => void;
}

export const WebRadioColumn: React.FC<WebRadioColumnProps> = ({
  radioStations,
  radioActiveStation,
  radioIsPlaying,
  radioIsBuffering,
  isSyncingRadioIcons,
  onSelectRadioStation,
  onSyncRadioIcons,
  onOpenRadioSettings,
}) => {
  return (
    <div className="relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-rose-500/15 bg-rose-500/[0.05] p-2.5 dark:border-rose-400/15 dark:bg-rose-400/[0.07]">
      <div className="mb-1.5 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 min-w-0">
          <span className="truncate text-[8.5px] font-bold uppercase tracking-wider text-rose-700/85 dark:text-rose-300/85">
            Web Radio
          </span>
          {radioActiveStation && (radioIsPlaying || radioIsBuffering) && (
            <span className="shrink-0 rounded bg-rose-500/20 px-1 py-0.2 text-[7px] font-extrabold text-rose-600 dark:text-rose-300">
              {radioIsBuffering ? "..." : "ON"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            disabled={isSyncingRadioIcons}
            onClick={onSyncRadioIcons}
            title="Sincronizza icone radio da maginetweb-arch/TVITALIA"
            className="rounded-md px-1 py-0.5 text-[9px] font-bold opacity-70 transition hover:bg-black/10 hover:opacity-100 disabled:opacity-35 dark:hover:bg-white/10 cursor-pointer"
          >
            {isSyncingRadioIcons ? "…" : "↻"}
          </button>
          <button
            type="button"
            onClick={onOpenRadioSettings}
            title="Scegli quali stazioni mostrare nelle Impostazioni"
            className="rounded-md px-1 py-0.5 text-[9px] font-bold opacity-70 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10 cursor-pointer"
          >
            ⚙
          </button>
        </div>
      </div>

      {radioStations.length === 0 ? (
        <div className="my-auto flex flex-col items-center gap-1.5 px-2 py-4 text-center">
          <span className="text-[10px] opacity-65">
            Nessuna stazione selezionata
          </span>
          <button
            type="button"
            onClick={onOpenRadioSettings}
            style={{
              backgroundColor: "var(--wdi-accent-soft)",
              color: "var(--wdi-accent)",
            }}
            className="rounded-lg px-2 py-0.5 text-[9px] font-bold cursor-pointer"
          >
            Scegli stazioni
          </button>
        </div>
      ) : (
        <div className="max-h-[144px] flex-1 space-y-1 overflow-y-auto pr-0.5">
          {radioStations.map((st) => {
            const isSelected = radioActiveStation?.id === st.id;
            const isLive = isSelected && radioIsPlaying;
            const isWait = isSelected && radioIsBuffering;
            const isPausedSel = isSelected && !radioIsPlaying && !radioIsBuffering;
            const isHls = isHlsStreamUrl(st.streamUrl);
            const isLegacyPl = isLegacyPlaylistUrl(st.streamUrl);
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectRadioStation(st)}
                title={
                  isLegacyPl
                    ? `${st.name} · Playlist legacy (.pls/.asx): usa un URL MP3/AAC o .m3u8 diretto se non parte`
                    : isHls
                    ? `${st.name} · Flusso HLS (.m3u8) supportato tramite hls.js`
                    : isLive
                    ? `${st.name} in riproduzione (usa i controlli del Player a sinistra)`
                    : isPausedSel
                    ? `Riprendi ${st.name}`
                    : `Ascolta ${st.name}`
                }
                className={`flex w-full items-center gap-1.5 rounded-xl px-1.5 py-1 text-left transition cursor-pointer ${
                  isSelected
                    ? "bg-rose-500/18 ring-1 ring-rose-500/40 dark:bg-rose-400/20"
                    : "bg-white/60 hover:bg-white/95 dark:bg-white/[0.045] dark:hover:bg-white/[0.1]"
                }`}
              >
                <StationIcon
                  station={st}
                  sizeClass="h-5.5 w-5.5"
                  textClass="text-[7.5px]"
                />
                <span className="min-w-0 flex-1 truncate text-[10px] font-semibold leading-tight">
                  {st.name}
                </span>

                {isHls && (
                  <span className="shrink-0 rounded bg-sky-500/20 px-1 py-0.2 text-[7px] font-extrabold text-sky-700 dark:text-sky-300">
                    HLS
                  </span>
                )}
                {isLegacyPl && (
                  <span className="shrink-0 rounded bg-amber-500/20 px-1 py-0.2 text-[7px] font-extrabold text-amber-800 dark:text-amber-300">
                    PLS!
                  </span>
                )}

                {isLive ? (
                  <span
                    aria-hidden="true"
                    className="flex h-2.5 shrink-0 items-end gap-[1.5px] pr-0.5"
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
                  <span className="shrink-0 text-[8.5px] font-bold opacity-60">
                    …
                  </span>
                ) : isPausedSel ? (
                  <svg
                    className="h-3 w-3 shrink-0 text-rose-500 dark:text-rose-300"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                  </svg>
                ) : (
                  <svg
                    className="h-3 w-3 shrink-0 opacity-45"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M8 5v14l11-7z" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
