import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  LyricsPayload,
  RadioNowPlayingPayload,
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

const EMPTY_RADIO_LYRICS: LyricsPayload = {
  trackKey: "",
  status: "idle",
  instrumental: false,
  sourceTitle: null,
  sourceArtist: null,
  lines: [],
};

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

  // Metadati brano corrente (ICY) + testi Karaoke per la Web Radio
  const [metadataPanelActive, setMetadataPanelActiveState] = useState(false);
  const [nowPlaying, setNowPlaying] = useState<RadioNowPlayingPayload | null>(null);
  const [radioLyrics, setRadioLyrics] = useState<LyricsPayload>(EMPTY_RADIO_LYRICS);
  const [radioLivePositionMs, setRadioLivePositionMs] = useState<number>(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const didAutoSyncIconsRef = useRef(false);
  const lyricsReqIdRef = useRef(0);
  const manualOverrideRef = useRef(false);
  const lastTrackKeyRef = useRef<string>("");
  const lastIcyRawRef = useRef<string>("");
  const activeStationIdRef = useRef<string | null>(null);
  activeStationIdRef.current = activeStationId;

  const radioAnchorRef = useRef<{
    baseMs: number;
    anchorTime: number;
    isPlaying: boolean;
  }>({
    baseMs: 0,
    anchorTime: performance.now(),
    isPlaying: false,
  });

  const setMetadataPanelActive = useCallback((active: boolean) => {
    setMetadataPanelActiveState((prev) => (prev === active ? prev : active));
  }, []);

  const commitPrefs = useCallback((next: WebRadioPreferences) => {
    prefsRef.current = next;
    setPrefs(next);
    saveWebRadioPrefs(next);
  }, []);

  const resetRadioMetadata = useCallback(() => {
    lyricsReqIdRef.current += 1;
    manualOverrideRef.current = false;
    lastTrackKeyRef.current = "";
    lastIcyRawRef.current = "";
    radioAnchorRef.current = {
      baseMs: 0,
      anchorTime: performance.now(),
      isPlaying: false,
    };
    setNowPlaying(null);
    setRadioLyrics(EMPTY_RADIO_LYRICS);
    setRadioLivePositionMs(0);
  }, []);

  const triggerLyricsLookup = useCallback(
    async (
      stationId: string,
      title: string,
      artist: string,
      forceRefresh: boolean
    ) => {
      const cleanTitle = title.trim();
      const cleanArtist = artist.trim();
      if (!cleanTitle && !cleanArtist) {
        lastTrackKeyRef.current = "";
        setRadioLyrics(EMPTY_RADIO_LYRICS);
        return;
      }

      const trackKey = `radio::${stationId}::${cleanTitle.toLowerCase()}::${cleanArtist.toLowerCase()}`;
      if (!forceRefresh && lastTrackKeyRef.current === trackKey) {
        return;
      }

      lastTrackKeyRef.current = trackKey;
      radioAnchorRef.current = {
        baseMs: 0,
        anchorTime: performance.now(),
        isPlaying: true,
      };
      setRadioLivePositionMs(0);

      const reqId = ++lyricsReqIdRef.current;
      setRadioLyrics({
        trackKey,
        status: "loading",
        instrumental: false,
        sourceTitle: null,
        sourceArtist: null,
        lines: [],
      });

      try {
        const fetched = await invoke<LyricsPayload>("fetch_radio_lyrics", {
          trackKey,
          title: cleanTitle,
          artist: cleanArtist,
          forceRefresh,
        });
        if (lyricsReqIdRef.current === reqId) {
          setRadioLyrics(fetched);
        }
      } catch {
        if (lyricsReqIdRef.current === reqId) {
          setRadioLyrics({
            trackKey,
            status: "not_found",
            instrumental: false,
            sourceTitle: null,
            sourceArtist: null,
            lines: [],
          });
        }
      }
    },
    []
  );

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

  // Sincronizza stato play/pause sull'ancora del timer Karaoke radio
  useEffect(() => {
    if (isPlaying) {
      radioAnchorRef.current = {
        baseMs: radioAnchorRef.current.baseMs,
        anchorTime: performance.now(),
        isPlaying: true,
      };
    } else if (radioAnchorRef.current.isPlaying) {
      const elapsed = performance.now() - radioAnchorRef.current.anchorTime;
      const next = radioAnchorRef.current.baseMs + elapsed;
      radioAnchorRef.current = {
        baseMs: next,
        anchorTime: performance.now(),
        isPlaying: false,
      };
      setRadioLivePositionMs(next);
    }
  }, [isPlaying]);

  // Polling leggero metadati ICY SOLO mentre la radio è in riproduzione E il pannello Media è aperto
  useEffect(() => {
    if (!enableAudio || !isPlaying || !activeStationId || !metadataPanelActive) {
      return;
    }

    const station = prefsRef.current.stations.find((s) => s.id === activeStationId);
    if (!station || !station.streamUrl.trim()) {
      return;
    }

    let cancelled = false;

    const pollMetadata = async () => {
      try {
        const res = await invoke<RadioNowPlayingPayload>(
          "fetch_radio_now_playing",
          {
            streamUrl: station.streamUrl.trim(),
            stationName: station.name,
          }
        );
        if (cancelled || activeStationIdRef.current !== station.id) return;

        // Se l'utente aveva cercato manualmente un brano ma la radio ha appena trasmesso un brano diverso, aggiorna
        const rawChanged =
          Boolean(res.rawTitle) && res.rawTitle !== lastIcyRawRef.current;
        if (res.rawTitle) {
          lastIcyRawRef.current = res.rawTitle;
        }

        if (manualOverrideRef.current && !rawChanged) {
          return;
        }
        if (rawChanged) {
          manualOverrideRef.current = false;
        }

        setNowPlaying(res);
        if (res.title) {
          triggerLyricsLookup(station.id, res.title, res.artist ?? "", false);
        } else if (!manualOverrideRef.current) {
          lastTrackKeyRef.current = "";
          setRadioLyrics(EMPTY_RADIO_LYRICS);
        }
      } catch {
        // Ignora errori transitori sul probe metadati senza interrompere la riproduzione audio
      }
    };

    pollMetadata();
    const interval = window.setInterval(pollMetadata, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [enableAudio, isPlaying, activeStationId, metadataPanelActive, triggerLyricsLookup]);

  // Avanzamento fluido Karaoke radio (100 ms) SOLO se in riproduzione + pannello aperto + testo presente
  useEffect(() => {
    if (
      !enableAudio ||
      !isPlaying ||
      !metadataPanelActive ||
      radioLyrics.lines.length === 0
    ) {
      return;
    }

    const syncNow = () => {
      const { baseMs, anchorTime, isPlaying: playing } = radioAnchorRef.current;
      const elapsed = playing ? performance.now() - anchorTime : 0;
      setRadioLivePositionMs(Math.max(0, baseMs + elapsed));
    };

    syncNow();
    const timer = window.setInterval(syncNow, 100);
    return () => window.clearInterval(timer);
  }, [enableAudio, isPlaying, metadataPanelActive, radioLyrics.lines.length, radioLyrics.trackKey]);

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
      if (!audio.getAttribute("src")) return;
      setIsPlaying(false);
      setIsBuffering(false);
      setErrorMsg("Flusso non raggiungibile: verifica URL nelle Impostazioni.");
    });

    audioRef.current = audio;
    return audio;
  }, []);

  const releaseStreamBuffer = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
      audioRef.current.load();
    }
  }, []);

  const pauseRadio = useCallback(() => {
    releaseStreamBuffer();
    setIsPlaying(false);
    setIsBuffering(false);
    setErrorMsg(null);
  }, [releaseStreamBuffer]);

  const stopRadio = useCallback(() => {
    releaseStreamBuffer();
    setActiveStationId(null);
    setIsPlaying(false);
    setIsBuffering(false);
    setErrorMsg(null);
    resetRadioMetadata();
  }, [releaseStreamBuffer, resetRadioMetadata]);

  const startStreamOnAudio = useCallback(
    (stationId: string, streamUrl: string) => {
      const audio = ensureAudioElement();
      setErrorMsg(null);
      if (activeStationIdRef.current !== stationId) {
        resetRadioMetadata();
      }
      setActiveStationId(stationId);
      setIsBuffering(true);
      audio.pause();
      audio.src = streamUrl;
      audio.volume = Math.max(0, Math.min(1, prefsRef.current.volumePercent / 100));
      audio.play().catch(() => {
        if (!audio.getAttribute("src")) return;
        setIsPlaying(false);
        setIsBuffering(false);
        setErrorMsg("Impossibile avviare lo stream (formato o rete non validi).");
      });
    },
    [ensureAudioElement, resetRadioMetadata]
  );

  const selectStation = useCallback(
    async (station: WebRadioStation) => {
      if (!enableAudio) return;

      if (activeStationId === station.id && (isPlaying || isBuffering)) {
        return;
      }

      let urlToPlay = station.streamUrl.trim();
      if (!urlToPlay) {
        if (activeStationIdRef.current !== station.id) {
          resetRadioMetadata();
        }
        setActiveStationId(station.id);
        setIsBuffering(true);
        setIsPlaying(false);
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
            setErrorMsg(`Flusso non trovato per ${station.name}: impostalo in Impostazioni.`);
            return;
          }
        } catch (err) {
          setIsBuffering(false);
          setErrorMsg(String(err));
          return;
        }
      }

      startStreamOnAudio(station.id, urlToPlay);
    },
    [
      activeStationId,
      commitPrefs,
      enableAudio,
      isBuffering,
      isPlaying,
      resetRadioMetadata,
      startStreamOnAudio,
    ]
  );

  const togglePlayPauseRadio = useCallback(() => {
    if (!enableAudio || !activeStationId) return;
    if (isPlaying || isBuffering) {
      pauseRadio();
      return;
    }
    const station = prefsRef.current.stations.find((s) => s.id === activeStationId);
    if (station) {
      selectStation(station);
    }
  }, [activeStationId, enableAudio, isBuffering, isPlaying, pauseRadio, selectStation]);

  const skipStation = useCallback(
    (delta: -1 | 1) => {
      if (!enableAudio) return;
      const list = prefsRef.current.stations.filter((s) => s.enabled);
      if (list.length === 0) return;
      const currentIdx = activeStationId
        ? list.findIndex((s) => s.id === activeStationId)
        : -1;
      const nextIdx =
        currentIdx === -1
          ? 0
          : (currentIdx + delta + list.length) % list.length;
      selectStation(list[nextIdx]);
    },
    [activeStationId, enableAudio, selectStation]
  );

  const seekRadioLyricsMs = useCallback(
    (positionMs: number) => {
      const clamped = Math.max(0, Math.round(positionMs));
      radioAnchorRef.current = {
        baseMs: clamped,
        anchorTime: performance.now(),
        isPlaying,
      };
      setRadioLivePositionMs(clamped);
    },
    [isPlaying]
  );

  const retryRadioLyrics = useCallback(
    (customTitle?: string, customArtist?: string) => {
      const stId = activeStationIdRef.current;
      if (!stId) return;
      const st = prefsRef.current.stations.find((s) => s.id === stId);
      const t = (customTitle ?? nowPlaying?.title ?? "").trim();
      const a = (customArtist ?? nowPlaying?.artist ?? "").trim();
      if (!t && !a) return;

      manualOverrideRef.current = true;
      setNowPlaying({
        streamUrl: st?.streamUrl ?? nowPlaying?.streamUrl ?? "",
        rawTitle: a ? `${a} - ${t}` : t,
        title: t || null,
        artist: a || null,
        supportsIcy: nowPlaying?.supportsIcy ?? true,
        icyName: nowPlaying?.icyName ?? null,
      });
      triggerLyricsLookup(stId, t, a, true);
    },
    [nowPlaying, triggerLyricsLookup]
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

  // Aggiorna navigator.mediaSession così Windows e WebView2 mostrano stazione e brano reali (mai "Dynamic Island")
  const radioActionsRef = useRef({
    togglePlayPauseRadio,
    pauseRadio,
    stopRadio,
    skipStation,
  });
  radioActionsRef.current = {
    togglePlayPauseRadio,
    pauseRadio,
    stopRadio,
    skipStation,
  };

  useEffect(() => {
    if (!enableAudio || typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;
    if (!activeStation) {
      try {
        ms.metadata = null;
        ms.playbackState = "none";
      } catch {
        // Ignora se non supportato
      }
      return;
    }

    const title = nowPlaying?.title?.trim() || activeStation.name;
    const artist = nowPlaying?.title?.trim()
      ? nowPlaying.artist?.trim()
        ? `${nowPlaying.artist.trim()} · ${activeStation.name}`
        : activeStation.name
      : "Web Radio";
    const artwork =
      activeStation.iconUrl && activeStation.iconUrl.trim()
        ? [{ src: activeStation.iconUrl.trim() }]
        : [];

    try {
      ms.metadata = new MediaMetadata({
        title,
        artist,
        album: "Win Dynamic Island",
        artwork,
      });
      ms.playbackState = isPlaying || isBuffering ? "playing" : "paused";
    } catch {
      // Ignora eventuali restrizioni WebView2
    }
  }, [enableAudio, activeStation, nowPlaying, isPlaying, isBuffering]);

  useEffect(() => {
    if (!enableAudio || typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;
    if (!activeStationId) {
      for (const action of ["play", "pause", "stop", "previoustrack", "nexttrack"] as const) {
        try {
          ms.setActionHandler(action, null);
        } catch {
          // Ignora azione non supportata
        }
      }
      return;
    }

    const bind = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Ignora azione non supportata
      }
    };

    bind("play", () => radioActionsRef.current.togglePlayPauseRadio());
    bind("pause", () => radioActionsRef.current.pauseRadio());
    bind("stop", () => radioActionsRef.current.stopRadio());
    bind("previoustrack", () => radioActionsRef.current.skipStation(-1));
    bind("nexttrack", () => radioActionsRef.current.skipStation(1));

    return () => {
      bind("play", null);
      bind("pause", null);
      bind("stop", null);
      bind("previoustrack", null);
      bind("nexttrack", null);
    };
  }, [enableAudio, activeStationId]);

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
    nowPlaying,
    radioLyrics,
    radioLivePositionMs,
    isSyncingIcons,
    isRefreshingStreams,
    syncMessage,
    setMetadataPanelActive,
    selectStation,
    togglePlayPauseRadio,
    pauseRadio,
    stopRadio,
    skipStation,
    seekRadioLyricsMs,
    retryRadioLyrics,
    setVolumePercent,
    syncIconsFromTvItalia,
    autoSyncIconsIfNeeded,
    refreshStreamsFromDirectory,
  };
}
