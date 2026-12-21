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
    <div className="wdi-accent-card relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="text-[8px] font-bold uppercase tracking-[0.12em] opacity-50">
            Radio
          </span>
          {radioActiveStation && (radioIsPlaying || radioIsBuffering) && (
            <span className="wdi-accent-chip shrink-0 rounded px-1 py-0.2 text-[7px] font-extrabold">
              {radioIsBuffering ? "..." : "ON"}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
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
        <div className="grid max-h-42 flex-1 grid-cols-3 content-start gap-1.5 overflow-y-auto pr-0.5">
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
                className={`group relative flex min-h-13.5 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-center transition cursor-pointer ${
                  isSelected
                    ? "wdi-accent-soft wdi-accent-ring shadow-xs"
                    : "bg-white/60 hover:bg-white/95 dark:bg-white/5 dark:hover:bg-white/11"
                }`}
              >
                {/* Micro badge protocollo in alto a sinistra */}
                {(isHls || isLegacyPl) && (
                  <span
                    className={`absolute top-1 left-1 rounded px-0.5 py-0.2 text-[6.5px] font-extrabold leading-none ${
                      isLegacyPl
                        ? "bg-amber-500/20 text-amber-800 dark:text-amber-300"
                        : "bg-sky-500/20 text-sky-700 dark:text-sky-300"
                    }`}
                  >
                    {isLegacyPl ? "PLS" : "HLS"}
                  </span>
                )}

                {/* Stato riproduzione in alto a destra */}
                {isLive ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 flex h-2.5 items-end gap-[1px]"
                  >
                    {[0, 0.2, 0.4].map((d, i) => (
                      <span
                        key={i}
                        style={{
                          animationDelay: `${d}s`,
                          backgroundColor: "#f43f5e",
                        }}
                        className="wdi-eq-active h-2 w-[1.8px] rounded-full"
                      />
                    ))}
                  </span>
                ) : isWait ? (
                  <span className="absolute top-1 right-1.5 text-[8px] font-extrabold opacity-65">
                    …
                  </span>
                ) : isPausedSel ? (
                  <svg
                    className="wdi-accent-icon absolute top-1 right-1 h-2.5 w-2.5"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                  </svg>
                ) : null}

                <StationIcon
                  station={st}
                  sizeClass="h-7 w-7"
                  textClass="text-[8.5px]"
                />
                <span className="w-full truncate text-[8.5px] font-semibold leading-tight">
                  {st.name}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
