import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  RadioStreamMatch,
  TvItaliaIconsCache,
  WebRadioPreferences,
  WebRadioStation,
} from "../types/plugins";
import {
  applyTvItaliaIconsToStations,
  loadWebRadioPrefs,
  saveWebRadioPrefs,
  WEBRADIO_PREFS_KEY,
} from "../utils/webRadio";

export function useWebRadio(options?: { enableAudio?: boolean }) {
  const enableAudio = options?.enableAudio ?? true;

  const [prefs, setPrefs] = useState<WebRadioPreferences>(loadWebRadioPrefs);
  const [iconsCache, setIconsCache] = useState<TvItaliaIconsCache | null>(null);
  const [activeStationId, setActiveStationId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSyncingIcons, setIsSyncingIcons] = useState(false);
  const [isRefreshingStreams, setIsRefreshingStreams] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const didAutoSyncIconsRef = useRef(false);

  const commitPrefs = useCallback((next: WebRadioPreferences) => {
    prefsRef.current = next;
    setPrefs(next);
    saveWebRadioPrefs(next);
  }, []);

  // Sincronizza preferenze tra finestra principale e Impostazioni
  useEffect(() => {
    const reload = () => {
      const fresh = loadWebRadioPrefs();
      prefsRef.current = fresh;
      setPrefs(fresh);
      if (audioRef.current) {
        audioRef.current.volume = Math.max(0, Math.min(1, fresh.volumePercent / 100));
      }
    };

    let unlisten: (() => void) | undefined;
    listen<{ key?: string }>("settings:prefs-updated", (event) => {
      if (!event.payload?.key || event.payload.key === WEBRADIO_PREFS_KEY) {
        reload();
      }
    }).then((fn) => {
      unlisten = fn;
    });

    window.addEventListener("storage", reload);
    return () => {
      if (unlisten) unlisten();
      window.removeEventListener("storage", reload);
    };
  }, []);

  // Carica SOLO la cache locale delle icone (nessuna chiamata di rete automatica all'avvio)
  useEffect(() => {
    invoke<TvItaliaIconsCache>("get_tvitalia_icons_cache")
      .then((cache) => {
        setIconsCache(cache);
        if (cache.icons.length > 0) {
          const { updated, matchedCount } = applyTvItaliaIconsToStations(
            prefsRef.current.stations,
            cache.icons,
            false
          );
          if (matchedCount > 0) {
            commitPrefs({ ...prefsRef.current, stations: updated });
          }
        }
      })
      .catch(() => {});
  }, [commitPrefs]);

  // Pulizia audio alla chiusura del componente radice
  useEffect(() => {
    if (!enableAudio) return;
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute("src");
        audioRef.current.load();
        audioRef.current = null;
      }
    };
  }, [enableAudio]);

  const ensureAudioElement = useCallback(() => {
    if (audioRef.current) return audioRef.current;
    const audio = new Audio();
    audio.preload = "none";
    audio.volume = Math.max(0, Math.min(1, prefsRef.current.volumePercent / 100));

    audio.addEventListener("playing", () => {
      setIsBuffering(false);
      setIsPlaying(true);
      setErrorMsg(null);
    });
    audio.addEventListener("waiting", () => {
      setIsBuffering(true);
    });
    audio.addEventListener("pause", () => {
      setIsPlaying(false);
      setIsBuffering(false);
    });
    audio.addEventListener("error", () => {
      setIsPlaying(false);
      setIsBuffering(false);
      setErrorMsg("Flusso non raggiungibile: aggiorna gli URL nelle Impostazioni.");
    });

    audioRef.current = audio;
    return audio;
  }, []);

  const stopRadio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
      audioRef.current.load();
    }
    setActiveStationId(null);
    setIsPlaying(false);
    setIsBuffering(false);
    setErrorMsg(null);
  }, []);

  const startStreamOnAudio = useCallback(
    (stationId: string, streamUrl: string) => {
      const audio = ensureAudioElement();
      setErrorMsg(null);
      setActiveStationId(stationId);
      setIsBuffering(true);
      audio.pause();
      audio.src = streamUrl;
      audio.volume = Math.max(0, Math.min(1, prefsRef.current.volumePercent / 100));
      audio.play().catch(() => {
        setIsPlaying(false);
        setIsBuffering(false);
        setErrorMsg("Impossibile avviare lo stream (formato o rete non validi).");
      });
    },
    [ensureAudioElement]
  );

  const toggleStation = useCallback(
    async (station: WebRadioStation) => {
      if (!enableAudio) return;

      if (activeStationId === station.id && (isPlaying || isBuffering)) {
        stopRadio();
        return;
      }

      let urlToPlay = station.streamUrl.trim();
      if (!urlToPlay) {
        // Risoluzione singola on-demand via Radio Browser solo se il flusso è vuoto
        setActiveStationId(station.id);
        setIsBuffering(true);
        setErrorMsg(null);
        try {
          const matches = await invoke<RadioStreamMatch[]>(
            "lookup_italian_radio_streams",
            {
              stations: [{ id: station.id, name: station.name }],
            }
          );
          const found = matches.find((m) => m.stationId === station.id);
          if (found && found.urlResolved) {
            urlToPlay = found.urlResolved;
            const nextStations = prefsRef.current.stations.map((s) =>
              s.id === station.id ? { ...s, streamUrl: urlToPlay } : s
            );
            commitPrefs({ ...prefsRef.current, stations: nextStations });
          } else {
            setIsBuffering(false);
            setActiveStationId(null);
            setErrorMsg(`Flusso non trovato per ${station.name}: impostalo in Impostazioni.`);
            return;
          }
        } catch (err) {
          setIsBuffering(false);
          setActiveStationId(null);
          setErrorMsg(String(err));
          return;
        }
      }

      startStreamOnAudio(station.id, urlToPlay);
    },
    [activeStationId, commitPrefs, enableAudio, isBuffering, isPlaying, startStreamOnAudio, stopRadio]
  );

  const setVolumePercent = useCallback(
    (percent: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(percent)));
      if (audioRef.current) {
        audioRef.current.volume = clamped / 100;
      }
      commitPrefs({ ...prefsRef.current, volumePercent: clamped });
    },
    [commitPrefs]
  );

  const syncIconsFromTvItalia = useCallback(
    async (overwriteExisting = false) => {
      setIsSyncingIcons(true);
      setSyncMessage(null);
      try {
        const cache = await invoke<TvItaliaIconsCache>("sync_tvitalia_icons");
        setIconsCache(cache);
        if (cache.icons.length === 0) {
          setSyncMessage("Nessuna icona trovata nel repository maginetweb-arch/TVITALIA.");
          return;
        }
        const { updated, matchedCount } = applyTvItaliaIconsToStations(
          prefsRef.current.stations,
          cache.icons,
          overwriteExisting
        );
        commitPrefs({ ...prefsRef.current, stations: updated });
        setSyncMessage(
          `Trovate ${cache.icons.length} icone in TVITALIA · abbinate ${matchedCount} stazioni.`
        );
      } catch (err) {
        setSyncMessage(String(err));
      } finally {
        setIsSyncingIcons(false);
      }
    },
    [commitPrefs]
  );

  // Sincronizzazione automatica una sola volta quando si apre il pannello Radio se la cache non esiste ancora
  const autoSyncIconsIfNeeded = useCallback(() => {
    if (didAutoSyncIconsRef.current) return;
    if (iconsCache && iconsCache.updatedAtUnix > 0) {
      didAutoSyncIconsRef.current = true;
      return;
    }
    didAutoSyncIconsRef.current = true;
    syncIconsFromTvItalia(false);
  }, [iconsCache, syncIconsFromTvItalia]);

  const refreshStreamsFromDirectory = useCallback(
    async (onlyMissing = false) => {
      const targets = prefsRef.current.stations
        .filter((s) => !onlyMissing || !s.streamUrl.trim())
        .map((s) => ({ id: s.id, name: s.name }));
      if (targets.length === 0) {
        setSyncMessage("Tutte le stazioni hanno già un URL stream configurato.");
        return;
      }

      setIsRefreshingStreams(true);
      setSyncMessage(null);
      try {
        const matches = await invoke<RadioStreamMatch[]>(
          "lookup_italian_radio_streams",
          { stations: targets }
        );
        const byId = new Map(matches.map((m) => [m.stationId, m.urlResolved]));
        let updatedCount = 0;
        const nextStations = prefsRef.current.stations.map((st) => {
          const url = byId.get(st.id);
          if (url && url !== st.streamUrl) {
            updatedCount += 1;
            return { ...st, streamUrl: url };
          }
          return st;
        });
        commitPrefs({ ...prefsRef.current, stations: nextStations });
        setSyncMessage(
          `Aggiornati ${updatedCount} flussi diretti su ${targets.length} stazioni verificate.`
        );
      } catch (err) {
        setSyncMessage(String(err));
      } finally {
        setIsRefreshingStreams(false);
      }
    },
    [commitPrefs]
  );

  const activeStation = useMemo(
    () => prefs.stations.find((s) => s.id === activeStationId) ?? null,
    [prefs.stations, activeStationId]
  );

  const enabledStations = useMemo(
    () => prefs.stations.filter((s) => s.enabled),
    [prefs.stations]
  );

  return {
    prefs,
    commitPrefs,
    iconsCache,
    enabledStations,
    activeStation,
    activeStationId,
    isPlaying,
    isBuffering,
    errorMsg,
    isSyncingIcons,
    isRefreshingStreams,
    syncMessage,
    toggleStation,
    stopRadio,
    setVolumePercent,
    syncIconsFromTvItalia,
    autoSyncIconsIfNeeded,
    refreshStreamsFromDirectory,
  };
}
