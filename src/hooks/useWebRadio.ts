import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Hls from "hls.js";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { isHlsStreamUrl } from "../components/plugins/media/mediaUtils";
import { resolveFiniteSeekTargetSec } from "../utils/newsCore";
import {
  LyricsPayload,
  RadioBrowserCatalogCacheInfo,
  RadioBrowserCatalogItem,
  RadioBrowserSearchPayload,
  RadioNowPlayingPayload,
  RadioStreamMatch,
  TvItaliaIconsCache,
  WebRadioPreferences,
  WebRadioStation,
} from "../types/plugins";
import {
  applyTvItaliaIconsToStations,
  buildStationFromCatalogItem,
  buildWaterfallCandidateQueue,
  enqueueFallbackUrlsHttpsFirst,
  isLoopbackStreamUrl,
  loadWebRadioPrefs,
  mergeBackgroundRadioUrls,
  prioritizeStreamUrlsHttpsFirst,
  sanitizeFallbackUrls,
  saveWebRadioPrefs,
  WEBRADIO_PREFS_KEY,
} from "../utils/webRadio";
import {
  concatUint8,
  describeMediaError,
  describePlayError,
  extractAlignedMp3Chunk,
  findFirstMp3SyncOffset,
  isAbortError,
  isMp3ContentType,
  toExactArrayBuffer,
} from "../utils/mp3FrameCore";

interface RadioProxyUrls {
  streamProxyUrl: string;
  hlsProxyUrl: string;
}

interface RadioStreamHlsEvent {
  stationId: string;
  rawUrl: string;
  finalUrl: string;
  hlsProxyUrl: string;
}

interface HlsRedirectInfo {
  finalUrl: string;
  hlsProxyUrl: string;
}

interface RadioNowPlayingExtended extends RadioNowPlayingPayload {
  album?: string | null;
  durationSec?: number | null;
}

interface RadioStreamProbeResult {
  ok: boolean;
  status: number | null;
  contentType: string | null;
  finalUrl: string | null;
  isHls: boolean;
  error: string | null;
}

const PROXY_WATCHDOG_MS = 10_000;
const DIRECT_WATCHDOG_MS = 6_000;
const HLS_WATCHDOG_MS = 15_000;
const DATA_READY_TO_PLAY_MS = 5_000;
const MSE_WATCHDOG_MS = 6_000;
const WEBAUDIO_FIRST_BUFFER_BYTES = 16_384;
const WEBAUDIO_STEADY_BUFFER_BYTES = 24_576;
const WEBAUDIO_WATCHDOG_MS = 7_000;
const MSE_MAX_BUFFER_AHEAD_KEEP_SEC = 15;
const MSE_TRIM_TRIGGER_SEC = 28;
const WAITING_RECOVERY_MS = 10_000;
const STABLE_PLAYBACK_RESET_MS = 15_000;
const AUTO_RECONNECT_DELAY_MS = 600;
const MAX_STREAM_AUTO_RECONNECTS = 2;

function getMp3CodecProbeSummary(): string {
  try {
    const a = document.createElement("audio");
    const cp = a.canPlayType("audio/mpeg") || "no";
    const mse =
      typeof MediaSource !== "undefined" &&
      typeof MediaSource.isTypeSupported === "function" &&
      MediaSource.isTypeSupported("audio/mpeg")
        ? "yes"
        : "no";
    return `canPlay=${cp}, mse=${mse}`;
  } catch {
    return "probe=n/d";
  }
}

const isLoopbackUrl = isLoopbackStreamUrl;

function isPlainHttpStreamUrl(url: string): boolean {
  const clean = url.trim();
  return /^http:\/\//i.test(clean) && !isLoopbackUrl(clean);
}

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
  const [catalogCache, setCatalogCache] = useState<RadioBrowserCatalogCacheInfo | null>(null);
  const [catalogResults, setCatalogResults] = useState<RadioBrowserCatalogItem[]>([]);
  const [isSearchingCatalog, setIsSearchingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [activeStationId, setActiveStationId] = useState<string | null>(null);
  const [transientStation, setTransientStation] = useState<WebRadioStation | null>(null);
  const [isFiniteActive, setIsFiniteActive] = useState<boolean>(false);
  const [finitePositionMs, setFinitePositionMs] = useState<number>(0);
  const [finiteDurationMs, setFiniteDurationMs] = useState<number>(0);
  const [finiteCanSeek, setFiniteCanSeek] = useState<boolean>(false);
  const [activeStreamUrl, setActiveStreamUrl] = useState<string>("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSyncingIcons, setIsSyncingIcons] = useState(false);
  const [isRefreshingStreams, setIsRefreshingStreams] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  // Metadati brano corrente (ICY live dal proxy locale o polling di fallback) + testi Karaoke
  const [metadataPanelActive, setMetadataPanelActiveState] = useState(false);
  const [nowPlaying, setNowPlaying] = useState<RadioNowPlayingExtended | null>(null);
  const [radioLyrics, setRadioLyrics] = useState<LyricsPayload>(EMPTY_RADIO_LYRICS);
  const [radioLivePositionMs, setRadioLivePositionMs] = useState<number>(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCleanupRef = useRef<(() => void) | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const didAutoSyncIconsRef = useRef(false);
  const didBgPrefetchRef = useRef(false);
  const prefetchedFallbacksRef = useRef<Map<string, string[]>>(new Map());
  const attemptTokenRef = useRef(0);
  const playbackSeqRef = useRef(0);
  const failureHandledSeqRef = useRef(0);
  const pendingUrlsRef = useRef<string[]>([]);
  const triedUrlsRef = useRef<Set<string>>(new Set());
  const triedProxyForUrlRef = useRef<Set<string>>(new Set());
  const triedDirectForUrlRef = useRef<Set<string>>(new Set());
  const triedStreamEnginesForUrlRef = useRef<Set<string>>(new Set());
  const fetchAbortRef = useRef<AbortController | null>(null);
  const mseActiveRef = useRef<boolean>(false);
  const mseObjectUrlRef = useRef<string | null>(null);
  const mseLastChunkTsRef = useRef<number>(0);
  const isFiniteResponseRef = useRef<boolean>(false);
  const isFinitePlaybackRef = useRef<boolean>(false);
  const finiteDurationHintMsRef = useRef<number>(0);
  const transientStationRef = useRef<WebRadioStation | null>(null);
  transientStationRef.current = transientStation;
  const webAudioCtxRef = useRef<AudioContext | null>(null);
  const webAudioNodesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const webAudioActiveRef = useRef<boolean>(false);
  const hlsRedirectUrlsRef = useRef<Map<string, HlsRedirectInfo>>(new Map());
  const usingProxyRef = useRef<boolean>(false);
  const lastProxyEventTsRef = useRef<number>(0);
  const didAutoLookupRef = useRef(false);
  const bgLookupInFlightRef = useRef(false);
  const bgLookupTokenRef = useRef(0);
  const waitingForBgLookupRef = useRef(false);
  const finalizePlaybackErrorRef = useRef<
    (station: WebRadioStation | undefined, token: number, failedUrl: string) => void
  >(() => {});
  const currentAttemptUrlRef = useRef<string>("");
  const activePlaybackUrlRef = useRef<string>("");
  const lastMediaErrorCodeRef = useRef<number | undefined>(undefined);
  const lastFailureDetailRef = useRef<string>("");
  const failureTrailRef = useRef<string[]>([]);
  const switchingCandidateRef = useRef(false);
  const connectTimerRef = useRef<number | null>(null);
  const waitingRecoveryTimerRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const stablePlaybackTimerRef = useRef<number | null>(null);
  const hasConfirmedPlayingRef = useRef(false);
  const autoReconnectCountRef = useRef(0);
  const commitPrefsRef = useRef<(next: WebRadioPreferences) => void>(() => {});
  const onAttemptFailureRef = useRef<
    (failedUrl: string, failedSeq: number) => void
  >(() => {});
  const startHlsOnUrlRef = useRef<
    (
      stationId: string,
      rawUrl: string,
      hlsUrl: string,
      token: number,
      viaProxy: boolean
    ) => void
  >(() => {});
  const lyricsReqIdRef = useRef(0);
  const manualOverrideRef = useRef(false);
  const lastTrackKeyRef = useRef<string>("");
  const lastIcyRawRef = useRef<string>("");
  const activeStationIdRef = useRef<string | null>(null);
  activeStationIdRef.current = activeStationId;
  const resolveStationById = useCallback((id: string | null): WebRadioStation | undefined => {
    if (!id) return undefined;
    const saved = prefsRef.current.stations.find((s) => s.id === id);
    if (saved) return saved;
    if (transientStationRef.current?.id === id) {
      return transientStationRef.current;
    }
    return undefined;
  }, []);
  const metadataPanelActiveRef = useRef<boolean>(false);
  metadataPanelActiveRef.current = metadataPanelActive;
  const nowPlayingTitleRef = useRef<string | null>(null);
  nowPlayingTitleRef.current = nowPlaying?.title ?? null;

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
  commitPrefsRef.current = commitPrefs;

  const resetFiniteProgressState = useCallback(() => {
    finiteDurationHintMsRef.current = 0;
    setFinitePositionMs(0);
    setFiniteDurationMs(0);
    setFiniteCanSeek(false);
  }, []);

  const clearConnectTimer = useCallback(() => {
    if (connectTimerRef.current !== null) {
      window.clearTimeout(connectTimerRef.current);
      connectTimerRef.current = null;
    }
  }, []);

  const clearRecoveryTimers = useCallback(() => {
    if (waitingRecoveryTimerRef.current !== null) {
      window.clearTimeout(waitingRecoveryTimerRef.current);
      waitingRecoveryTimerRef.current = null;
    }
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (stablePlaybackTimerRef.current !== null) {
      window.clearTimeout(stablePlaybackTimerRef.current);
      stablePlaybackTimerRef.current = null;
    }
  }, []);

  const resetRadioMetadata = useCallback(() => {
    lyricsReqIdRef.current += 1;
    manualOverrideRef.current = false;
    lastTrackKeyRef.current = "";
    lastIcyRawRef.current = "";
    lastProxyEventTsRef.current = 0;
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
      forceRefresh: boolean,
      album?: string | null,
      durationSec?: number | null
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
          album: album?.trim() || null,
          durationSec:
            typeof durationSec === "number" && Number.isFinite(durationSec) && durationSec > 0
              ? Math.round(durationSec)
              : null,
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
        // Volume radio gestito dal mixer di sistema (slider dedicato rimosso dal pannello Media)
        audioRef.current.volume = 1.0;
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

  // Carica SOLO i metadati della cache locale Radio-Browser (nessuna chiamata di rete)
  useEffect(() => {
    invoke<RadioBrowserCatalogCacheInfo>("get_radiobrowser_catalog_cache")
      .then(setCatalogCache)
      .catch(() => {});
  }, []);

  // Pre-caricamento silenzioso in background (una sola volta, differito di 4s)
  // Compila SOLO gli URL vuoti senza sovrascrivere stazioni già configurate né URL manuali
  useEffect(() => {
    if (!enableAudio || didBgPrefetchRef.current) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled || didBgPrefetchRef.current) return;
      didBgPrefetchRef.current = true;
      try {
        const cacheInfo = await invoke<RadioBrowserCatalogCacheInfo>(
          "get_radiobrowser_catalog_cache"
        );
        if (cancelled) return;
        setCatalogCache(cacheInfo);

        const currentStations = prefsRef.current.stations;
        const missingStations = currentStations.filter((s) => !s.streamUrl.trim());
        const allowLiveSearch = missingStations.length > 0 || !cacheInfo.isFresh;

        // Anche a cache locale fresca idratiamo `prefetchedFallbacksRef` (HTTPS prioritari, HTTP come riserva via proxy)
        const targets = currentStations
          .filter((s) => !s.streamUrl.trim() || s.enabled)
          .map((s) => ({
            id: s.id,
            name: s.name,
            aliases: s.aliases ?? [],
            httpsOnly: false,
            allowLiveSearch,
          }));
        if (targets.length === 0) return;

        const matches = await invoke<RadioStreamMatch[]>(
          "lookup_italian_radio_streams",
          { stations: targets, forceRefresh: false }
        );
        if (cancelled) return;

        for (const m of matches) {
          const rankedUrls = prioritizeStreamUrlsHttpsFirst([
            m.urlResolved,
            ...(m.fallbackUrls ?? []),
          ]);
          if (rankedUrls.length > 0) {
            prefetchedFallbacksRef.current.set(m.stationId, rankedUrls);
          }
        }

        const { updated, updatedCount } = mergeBackgroundRadioUrls(
          prefsRef.current.stations,
          matches,
          true,
          false
        );
        if (updatedCount > 0) {
          commitPrefsRef.current({ ...prefsRef.current, stations: updated });
        }

        const freshInfo = await invoke<RadioBrowserCatalogCacheInfo>(
          "get_radiobrowser_catalog_cache"
        );
        if (!cancelled) {
          setCatalogCache(freshInfo);
        }
      } catch {
        // Offline o mirror non raggiungibile: nessun banner d'errore in background
      }
    }, 4_000);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enableAudio]);

  // Eventi live emessi dal proxy audio locale (metadati ICY in tempo reale + rilevamento redirect HLS)
  useEffect(() => {
    if (!enableAudio) return;
    let unlistenMeta: (() => void) | undefined;
    let unlistenHls: (() => void) | undefined;

    listen<RadioNowPlayingExtended>("webradio:now-playing", (event) => {
      const res = event.payload;
      if (!res) return;
      const curSid = activeStationIdRef.current;
      if (!curSid) return;
      if (res.stationId && res.stationId !== curSid) return;

      if (res.rawTitle || lastProxyEventTsRef.current === 0) {
        lastProxyEventTsRef.current = Date.now();
      }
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
        if (metadataPanelActiveRef.current) {
          void triggerLyricsLookup(
            curSid,
            res.title,
            res.artist ?? "",
            false,
            res.album ?? null,
            res.durationSec ?? null
          );
        } else if (rawChanged) {
          lastTrackKeyRef.current = "";
          setRadioLyrics(EMPTY_RADIO_LYRICS);
        }
      } else if ((!res.supportsIcy || Boolean(res.rawTitle)) && !manualOverrideRef.current) {
        lastTrackKeyRef.current = "";
        setRadioLyrics(EMPTY_RADIO_LYRICS);
      }
    }).then((fn) => {
      unlistenMeta = fn;
    });

    listen<RadioStreamHlsEvent>("webradio:stream-hls", (event) => {
      const info = event.payload;
      if (!info) return;
      hlsRedirectUrlsRef.current.set(info.rawUrl.trim().toLowerCase(), {
        finalUrl: info.finalUrl,
        hlsProxyUrl: info.hlsProxyUrl,
      });
      if (activeStationIdRef.current !== info.stationId) return;
      if (currentAttemptUrlRef.current !== info.rawUrl) return;
      if (hlsRef.current) return;
      startHlsOnUrlRef.current(
        info.stationId,
        info.rawUrl,
        info.hlsProxyUrl,
        attemptTokenRef.current,
        true
      );
    }).then((fn) => {
      unlistenHls = fn;
    });

    return () => {
      if (unlistenMeta) unlistenMeta();
      if (unlistenHls) unlistenHls();
    };
  }, [enableAudio, triggerLyricsLookup]);

  // Se il pannello Media si apre quando il proxy ha già rilevato il brano corrente, carica subito il testo Karaoke
  useEffect(() => {
    if (!enableAudio || !metadataPanelActive || !activeStationId) return;
    const title = nowPlaying?.title?.trim() ?? "";
    if (!title) return;
    const artist = nowPlaying?.artist?.trim() ?? "";
    const expectedKey = `radio::${activeStationId}::${title.toLowerCase()}::${artist.toLowerCase()}`;
    if (radioLyrics.status === "idle" || lastTrackKeyRef.current !== expectedKey) {
      void triggerLyricsLookup(
        activeStationId,
        title,
        artist,
        false,
        nowPlaying?.album ?? null,
        nowPlaying?.durationSec ?? null
      );
    }
  }, [
    enableAudio,
    metadataPanelActive,
    activeStationId,
    nowPlaying?.title,
    nowPlaying?.artist,
    nowPlaying?.album,
    nowPlaying?.durationSec,
    radioLyrics.status,
    triggerLyricsLookup,
  ]);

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

  // Polling leggero di fallback SOLO se non arrivano eventi ICY live dal proxy (es. riproduzione diretta)
  useEffect(() => {
    if (
      !enableAudio ||
      !isPlaying ||
      !activeStationId ||
      !metadataPanelActive ||
      !activeStreamUrl
    ) {
      return;
    }

    const station = prefsRef.current.stations.find((s) => s.id === activeStationId);
    if (!station) {
      return;
    }

    let cancelled = false;

    const pollMetadata = async () => {
      if (isBuffering || isFinitePlaybackRef.current) return;
      if (usingProxyRef.current && lastProxyEventTsRef.current > 0) {
        const proxyQuietMs = Date.now() - lastProxyEventTsRef.current;
        if (nowPlayingTitleRef.current && proxyQuietMs < 45_000) return;
        if (proxyQuietMs < 12_000) return;
      }
      try {
        const res = await invoke<RadioNowPlayingExtended>(
          "fetch_radio_now_playing",
          {
            streamUrl: activeStreamUrl,
            stationName: station.name,
          }
        );
        if (cancelled || activeStationIdRef.current !== station.id) return;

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

        setNowPlaying((prev) =>
          res.rawTitle || !prev?.rawTitle ? { ...res, stationId: station.id } : prev
        );
        if (res.title) {
          void triggerLyricsLookup(
            station.id,
            res.title,
            res.artist ?? "",
            false,
            res.album ?? null,
            res.durationSec ?? null
          );
        } else if (!manualOverrideRef.current && !nowPlayingTitleRef.current) {
          lastTrackKeyRef.current = "";
          setRadioLyrics(EMPTY_RADIO_LYRICS);
        }
      } catch {
        // Ignora errori transitori sul probe metadati senza interrompere la riproduzione audio
      }
    };

    const initialTimer = window.setTimeout(
      pollMetadata,
      usingProxyRef.current ? 5_000 : 2_500
    );
    const interval = window.setInterval(pollMetadata, 30_000);
    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [
    enableAudio,
    isPlaying,
    isBuffering,
    activeStationId,
    activeStreamUrl,
    metadataPanelActive,
    triggerLyricsLookup,
  ]);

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

  const destroyHls = useCallback(() => {
    if (hlsRef.current) {
      try {
        hlsRef.current.destroy();
      } catch {
        // Ignora errori di teardown HLS
      }
      hlsRef.current = null;
    }
  }, []);

  const stopStreamPipelines = useCallback(() => {
    if (fetchAbortRef.current) {
      try {
        fetchAbortRef.current.abort();
      } catch {
        // Ignora errori abort fetch
      }
      fetchAbortRef.current = null;
    }
    mseActiveRef.current = false;
    mseLastChunkTsRef.current = 0;
    isFiniteResponseRef.current = false;
    if (mseObjectUrlRef.current) {
      try {
        URL.revokeObjectURL(mseObjectUrlRef.current);
      } catch {
        // Ignora errori revoke URL blob
      }
      mseObjectUrlRef.current = null;
    }
    webAudioActiveRef.current = false;
    for (const node of webAudioNodesRef.current) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Ignora errori arresto nodo audio
      }
    }
    webAudioNodesRef.current.clear();
    if (webAudioCtxRef.current) {
      const ctx = webAudioCtxRef.current;
      webAudioCtxRef.current = null;
      ctx.close().catch(() => {});
    }
  }, []);

  const teardownAudioInstance = useCallback(() => {
    stopStreamPipelines();
    destroyHls();
    if (audioCleanupRef.current) {
      try {
        audioCleanupRef.current();
      } catch {
        // Ignora errori cleanup listener audio
      }
      audioCleanupRef.current = null;
    }
    const oldAudio = audioRef.current;
    audioRef.current = null;
    if (oldAudio) {
      try {
        oldAudio.pause();
        oldAudio.removeAttribute("src");
        oldAudio.load();
        oldAudio.remove();
      } catch {
        // Ignora errori di rilascio buffer media
      }
    }
  }, [destroyHls, stopStreamPipelines]);

  const ensureAudioElement = useCallback(() => {
    if (audioRef.current) return audioRef.current;
    const audio = document.createElement("audio");
    audio.preload = "auto";
    audio.volume = 1.0;
    audio.setAttribute("aria-hidden", "true");
    audio.style.display = "none";
    document.body?.appendChild(audio);

    const scheduleWaitingRecovery = () => {
      if (!hasConfirmedPlayingRef.current || !currentAttemptUrlRef.current) return;
      if (waitingRecoveryTimerRef.current !== null) return;
      const failedUrl = currentAttemptUrlRef.current;
      const seq = playbackSeqRef.current;
      waitingRecoveryTimerRef.current = window.setTimeout(() => {
        waitingRecoveryTimerRef.current = null;
        if (audioRef.current !== audio || seq !== playbackSeqRef.current) return;
        if (!currentAttemptUrlRef.current) return;
        if (
          mseActiveRef.current &&
          mseLastChunkTsRef.current > 0 &&
          Date.now() - mseLastChunkTsRef.current < 4_000
        ) {
          return;
        }
        console.info("[WebRadio] Waiting recovery 10s", {
          url: failedUrl,
          mse: mseActiveRef.current,
          net: audio.networkState,
          ready: audio.readyState,
        });
        lastFailureDetailRef.current = "buffering bloccato oltre 10s";
        onAttemptFailureRef.current(failedUrl, seq);
      }, WAITING_RECOVERY_MS);
    };

    const clearWaitingRecovery = () => {
      if (waitingRecoveryTimerRef.current !== null) {
        window.clearTimeout(waitingRecoveryTimerRef.current);
        waitingRecoveryTimerRef.current = null;
      }
    };

    const syncFiniteProgress = () => {
      if (audioRef.current !== audio || !isFinitePlaybackRef.current) return;
      const curSec =
        Number.isFinite(audio.currentTime) && audio.currentTime >= 0
          ? audio.currentTime
          : 0;
      const durSec =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : 0;
      let seekableEnd = 0;
      try {
        if (audio.seekable.length > 0) {
          const end = audio.seekable.end(audio.seekable.length - 1);
          if (Number.isFinite(end) && end > 0) {
            seekableEnd = end;
          }
        }
      } catch {
        seekableEnd = 0;
      }
      setFinitePositionMs(Math.round(curSec * 1000));
      if (durSec > 0) {
        setFiniteDurationMs(Math.round(durSec * 1000));
      } else if (finiteDurationHintMsRef.current > 0) {
        setFiniteDurationMs(finiteDurationHintMsRef.current);
      }
      setFiniteCanSeek(!usingProxyRef.current && durSec > 0 && seekableEnd > 0);
    };

    const handlePlaying = () => {
      if (audioRef.current !== audio) return;
      if (!currentAttemptUrlRef.current) return;
      clearConnectTimer();
      syncFiniteProgress();
      clearWaitingRecovery();
      if (stablePlaybackTimerRef.current !== null) {
        window.clearTimeout(stablePlaybackTimerRef.current);
      }
      const seq = playbackSeqRef.current;
      stablePlaybackTimerRef.current = window.setTimeout(() => {
        stablePlaybackTimerRef.current = null;
        if (audioRef.current === audio && seq === playbackSeqRef.current) {
          autoReconnectCountRef.current = 0;
        }
      }, STABLE_PLAYBACK_RESET_MS);

      hasConfirmedPlayingRef.current = true;
      switchingCandidateRef.current = false;
      waitingForBgLookupRef.current = false;
      lastMediaErrorCodeRef.current = undefined;
      lastFailureDetailRef.current = "";
      failureTrailRef.current = [];
      setIsBuffering(false);
      setIsPlaying(true);
      setErrorMsg(null);

      // Compila streamUrl SOLO se vuoto: non sovrascrive mai URL curati o manuali con un mirror temporaneo
      const activeId = activeStationIdRef.current;
      const workingUrl = currentAttemptUrlRef.current.trim();
      if (activeId && workingUrl && !isLoopbackUrl(workingUrl)) {
        setActiveStreamUrl(workingUrl);
        const curStation = prefsRef.current.stations.find((s) => s.id === activeId);
        if (curStation && !curStation.streamUrl.trim()) {
          const nextStations = prefsRef.current.stations.map((s) =>
            s.id === activeId
              ? { ...s, streamUrl: workingUrl, isCustomStream: false }
              : s
          );
          commitPrefsRef.current({ ...prefsRef.current, stations: nextStations });
        }
      }
    };

    // Se arrivano dati ma `playing` non è ancora scattato, riarma un watchdog breve per evitare stalli infiniti
    const handleStreamDataReady = () => {
      if (audioRef.current !== audio) return;
      if (mseActiveRef.current || webAudioActiveRef.current) return;
      if (!currentAttemptUrlRef.current) return;
      clearWaitingRecovery();
      if (hasConfirmedPlayingRef.current) {
        clearConnectTimer();
        return;
      }
      const failedUrl = currentAttemptUrlRef.current;
      const seq = playbackSeqRef.current;
      const token = attemptTokenRef.current;
      const viaProxy = usingProxyRef.current;
      clearConnectTimer();
      connectTimerRef.current = window.setTimeout(() => {
        if (
          audioRef.current !== audio ||
          token !== attemptTokenRef.current ||
          seq !== playbackSeqRef.current ||
          hasConfirmedPlayingRef.current
        ) {
          return;
        }
        const label = viaProxy ? "proxy" : "diretto";
        lastFailureDetailRef.current = `${label}: dati ricevuti ma riproduzione non avviata (n=${audio.networkState}, r=${audio.readyState})`;
        onAttemptFailureRef.current(failedUrl, seq);
      }, DATA_READY_TO_PLAY_MS);
    };

    const handleTimeUpdate = () => {
      if (audioRef.current !== audio) return;
      if (waitingRecoveryTimerRef.current !== null) {
        clearWaitingRecovery();
      }
      syncFiniteProgress();
    };

    const handleWaiting = () => {
      if (audioRef.current !== audio) return;
      if (webAudioActiveRef.current) return;
      if (!currentAttemptUrlRef.current) return;
      if (
        mseActiveRef.current &&
        mseLastChunkTsRef.current > 0 &&
        Date.now() - mseLastChunkTsRef.current < 1_500
      ) {
        return;
      }
      setIsBuffering(true);
      scheduleWaitingRecovery();
    };

    const handleStalled = () => {
      if (audioRef.current !== audio) return;
      // Su MSE/WebAudio la rete è gestita da fetch(): `stalled` su <audio> è spesso spurio
      if (mseActiveRef.current || webAudioActiveRef.current) return;
      if (!currentAttemptUrlRef.current) return;
      if (hasConfirmedPlayingRef.current) {
        scheduleWaitingRecovery();
      }
    };

    const handleEnded = () => {
      if (audioRef.current !== audio) return;
      if (webAudioActiveRef.current) return;
      if (switchingCandidateRef.current) return;
      clearWaitingRecovery();
      if (isFinitePlaybackRef.current) {
        clearConnectTimer();
        hasConfirmedPlayingRef.current = false;
        autoReconnectCountRef.current = 0;
        const endDurSec =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration
            : 0;
        const endMs =
          endDurSec > 0
            ? Math.round(endDurSec * 1000)
            : finiteDurationHintMsRef.current;
        if (endMs > 0) {
          setFiniteDurationMs(endMs);
          setFinitePositionMs(endMs);
        }
        setIsPlaying(false);
        setIsBuffering(false);
        setErrorMsg(null);
        return;
      }
      const failedUrl = currentAttemptUrlRef.current;
      if (!failedUrl) return;
      lastFailureDetailRef.current = "flusso interrotto dal server";
      onAttemptFailureRef.current(failedUrl, playbackSeqRef.current);
    };

    const handlePause = () => {
      if (audioRef.current !== audio) return;
      if (webAudioActiveRef.current) return;
      if (switchingCandidateRef.current) return;
      if (waitingRecoveryTimerRef.current !== null || reconnectTimerRef.current !== null) return;
      setIsPlaying(false);
      setIsBuffering(false);
    };

    const handleError = () => {
      if (audioRef.current !== audio) return;
      // Quando è attivo hls.js o MSE/WebAudio gli errori vengono gestiti dal rispettivo motore
      if (hlsRef.current || mseActiveRef.current || webAudioActiveRef.current) return;
      const srcAttr = audio.getAttribute("src") ?? "";
      if (!srcAttr) return;
      if (srcAttr !== activePlaybackUrlRef.current) return;
      const errCode = audio.error?.code;
      if (errCode === 1) return; // MEDIA_ERR_ABORTED: cambio sorgente intenzionale
      lastMediaErrorCodeRef.current = errCode;
      const errText = audio.error?.message?.trim();
      if (errCode !== undefined) {
        lastFailureDetailRef.current = errText
          ? `${describeMediaError(errCode)} (${errText})`
          : describeMediaError(errCode);
      } else if (errText) {
        lastFailureDetailRef.current = errText;
      }
      const failedUrl = currentAttemptUrlRef.current;
      if (!failedUrl) return;
      onAttemptFailureRef.current(failedUrl, playbackSeqRef.current);
    };

    audio.addEventListener("playing", handlePlaying);
    audio.addEventListener("loadeddata", handleStreamDataReady);
    audio.addEventListener("canplay", handleStreamDataReady);
    audio.addEventListener("loadedmetadata", syncFiniteProgress);
    audio.addEventListener("durationchange", syncFiniteProgress);
    audio.addEventListener("progress", syncFiniteProgress);
    audio.addEventListener("seeked", syncFiniteProgress);
    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("waiting", handleWaiting);
    audio.addEventListener("stalled", handleStalled);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("error", handleError);

    audioCleanupRef.current = () => {
      audio.removeEventListener("playing", handlePlaying);
      audio.removeEventListener("loadeddata", handleStreamDataReady);
      audio.removeEventListener("canplay", handleStreamDataReady);
      audio.removeEventListener("loadedmetadata", syncFiniteProgress);
      audio.removeEventListener("durationchange", syncFiniteProgress);
      audio.removeEventListener("progress", syncFiniteProgress);
      audio.removeEventListener("seeked", syncFiniteProgress);
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("waiting", handleWaiting);
      audio.removeEventListener("stalled", handleStalled);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("error", handleError);
    };

    audioRef.current = audio;
    return audio;
  }, [clearConnectTimer]);

  const releaseStreamBuffer = useCallback(() => {
    playbackSeqRef.current += 1;
    clearConnectTimer();
    clearRecoveryTimers();
    switchingCandidateRef.current = false;
    hasConfirmedPlayingRef.current = false;
    currentAttemptUrlRef.current = "";
    activePlaybackUrlRef.current = "";
    usingProxyRef.current = false;
    teardownAudioInstance();
  }, [clearConnectTimer, clearRecoveryTimers, teardownAudioInstance]);

  // Pulizia completa di HLS, listener e istanza Audio alla chiusura del componente radice
  useEffect(() => {
    if (!enableAudio) return;
    return () => {
      attemptTokenRef.current += 1;
      bgLookupInFlightRef.current = false;
      waitingForBgLookupRef.current = false;
      clearConnectTimer();
      clearRecoveryTimers();
      teardownAudioInstance();
    };
  }, [enableAudio, clearConnectTimer, clearRecoveryTimers, teardownAudioInstance]);

  const pauseRadio = useCallback(() => {
    attemptTokenRef.current += 1;
    bgLookupInFlightRef.current = false;
    waitingForBgLookupRef.current = false;
    autoReconnectCountRef.current = 0;
    pendingUrlsRef.current = [];
    clearConnectTimer();
    clearRecoveryTimers();
    const canPauseInPlace =
      isFinitePlaybackRef.current &&
      Boolean(audioRef.current) &&
      !hlsRef.current &&
      !mseActiveRef.current &&
      !webAudioActiveRef.current &&
      Boolean(activePlaybackUrlRef.current) &&
      !usingProxyRef.current;
    if (canPauseInPlace && audioRef.current) {
      try {
        audioRef.current.pause();
      } catch {
        // Ignora errore pausa elemento audio
      }
    } else {
      releaseStreamBuffer();
    }
    setIsPlaying(false);
    setIsBuffering(false);
    setErrorMsg(null);
  }, [clearConnectTimer, clearRecoveryTimers, releaseStreamBuffer]);

  const stopRadio = useCallback(() => {
    attemptTokenRef.current += 1;
    bgLookupInFlightRef.current = false;
    waitingForBgLookupRef.current = false;
    autoReconnectCountRef.current = 0;
    pendingUrlsRef.current = [];
    releaseStreamBuffer();
    isFinitePlaybackRef.current = false;
    setIsFiniteActive(false);
    resetFiniteProgressState();
    setTransientStation(null);
    transientStationRef.current = null;
    setActiveStationId(null);
    setActiveStreamUrl("");
    setIsPlaying(false);
    setIsBuffering(false);
    setErrorMsg(null);
    resetRadioMetadata();
  }, [releaseStreamBuffer, resetFiniteProgressState, resetRadioMetadata]);

  const startHlsOnUrl = useCallback(
    (
      stationId: string,
      rawUrl: string,
      hlsUrl: string,
      token: number,
      viaProxy: boolean
    ) => {
      if (token !== attemptTokenRef.current) return;
      const seq = ++playbackSeqRef.current;
      const lowRaw = rawUrl.toLowerCase();
      if (viaProxy) {
        triedProxyForUrlRef.current.add(lowRaw);
      } else {
        triedDirectForUrlRef.current.add(lowRaw);
      }
      clearConnectTimer();
      teardownAudioInstance();
      const audio = ensureAudioElement();
      setErrorMsg(null);
      setActiveStationId(stationId);
      setActiveStreamUrl(rawUrl);
      setIsBuffering(true);
      currentAttemptUrlRef.current = rawUrl;
      activePlaybackUrlRef.current = hlsUrl;
      usingProxyRef.current = viaProxy;
      switchingCandidateRef.current = true;
      lastFailureDetailRef.current = "";
      audio.volume = 1.0;

      connectTimerRef.current = window.setTimeout(() => {
        if (token !== attemptTokenRef.current || seq !== playbackSeqRef.current) {
          return;
        }
        if (!lastFailureDetailRef.current) {
          lastFailureDetailRef.current = `HLS: timeout dopo 15s (n=${audio.networkState}, r=${audio.readyState})`;
        }
        onAttemptFailureRef.current(rawUrl, seq);
      }, HLS_WATCHDOG_MS);

      const triggerPlay = () => {
        audio.play().catch((err: unknown) => {
          if (token !== attemptTokenRef.current || seq !== playbackSeqRef.current) {
            return;
          }
          if (isAbortError(err)) return;
          lastFailureDetailRef.current = describePlayError(err);
          onAttemptFailureRef.current(rawUrl, seq);
        });
      };

      if (Hls.isSupported()) {
        // enableWorker: false e lowLatencyMode: false evitano blocchi su WebView2 con stream radio AAC/MP3
        const hls = new Hls({
          enableWorker: false,
          lowLatencyMode: false,
          backBufferLength: 30,
        });
        let recoveredMediaOnce = false;
        let recoveredNetworkOnce = false;
        hlsRef.current = hls;
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (
            token !== attemptTokenRef.current ||
            seq !== playbackSeqRef.current ||
            hlsRef.current !== hls
          ) {
            return;
          }
          triggerPlay();
        });
        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (
            token !== attemptTokenRef.current ||
            seq !== playbackSeqRef.current ||
            hlsRef.current !== hls
          ) {
            return;
          }
          if (data.fatal) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !recoveredNetworkOnce) {
              recoveredNetworkOnce = true;
              try {
                hls.startLoad();
                return;
              } catch {
                // Fallback standard al prossimo tentativo
              }
            }
            if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recoveredMediaOnce) {
              recoveredMediaOnce = true;
              try {
                hls.recoverMediaError();
                return;
              } catch {
                // Fallback standard al prossimo tentativo
              }
            }
            const httpCode = data.response?.code;
            const detail = data.details ? String(data.details) : String(data.type);
            lastFailureDetailRef.current = httpCode
              ? `HLS HTTP ${httpCode} (${detail})`
              : `HLS ${detail}`;
            onAttemptFailureRef.current(rawUrl, seq);
          }
        });
        hls.loadSource(hlsUrl);
        hls.attachMedia(audio);
        return;
      }

      if (audio.canPlayType("application/vnd.apple.mpegurl")) {
        audio.src = hlsUrl;
        triggerPlay();
        return;
      }

      onAttemptFailureRef.current(rawUrl, seq);
    },
    [clearConnectTimer, ensureAudioElement, teardownAudioInstance]
  );
  startHlsOnUrlRef.current = startHlsOnUrl;

  const runWebAudioMp3Stream = useCallback(
    async (
      rawUrl: string,
      playbackUrl: string,
      token: number,
      seq: number,
      existingReader: ReadableStreamDefaultReader<Uint8Array> | null,
      abortCtrl: AbortController
    ): Promise<boolean> => {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) {
        lastFailureDetailRef.current = "WebAudio: AudioContext non disponibile";
        return false;
      }

      let reader = existingReader;
      if (!reader) {
        const resp = await fetch(playbackUrl, {
          signal: abortCtrl.signal,
          cache: "no-store",
        });
        if (!resp.ok || !resp.body) {
          lastFailureDetailRef.current = `WebAudio: HTTP ${resp.status}`;
          return false;
        }
        reader = resp.body.getReader();
      }

      const ctx = new AudioCtxCtor();
      webAudioCtxRef.current = ctx;
      webAudioActiveRef.current = true;
      const gain = ctx.createGain();
      gain.gain.value = 1.0;
      gain.connect(ctx.destination);
      void ctx.resume().catch(() => {});

      const isActive = () =>
        token === attemptTokenRef.current &&
        seq === playbackSeqRef.current &&
        webAudioCtxRef.current === ctx &&
        !abortCtrl.signal.aborted;

      let acc = new Uint8Array(0);
      let startedPlayback = false;
      let nextStartTime = 0;
      let watchdogTimer: number | null = window.setTimeout(() => {
        if (!isActive() || startedPlayback) return;
        lastFailureDetailRef.current = "WebAudio: timeout decodifica MP3 dopo 7s";
        abortCtrl.abort();
      }, WEBAUDIO_WATCHDOG_MS);

      const clearWaTimer = () => {
        if (watchdogTimer !== null) {
          window.clearTimeout(watchdogTimer);
          watchdogTimer = null;
        }
      };

      try {
        while (isActive()) {
          const { done, value } = await reader.read();
          if (!isActive()) break;
          if (done) {
            if (startedPlayback) {
              console.info("[WebRadio] WebAudio EOF", {
                url: rawUrl,
                finite: isFiniteResponseRef.current,
              });
              if (isFinitePlaybackRef.current) {
                clearConnectTimer();
                clearRecoveryTimers();
                hasConfirmedPlayingRef.current = false;
                setIsPlaying(false);
                setIsBuffering(false);
                setErrorMsg(null);
                return true;
              }
              if (isFiniteResponseRef.current) {
                hasConfirmedPlayingRef.current = false;
                lastFailureDetailRef.current = "WebAudio: file audio finito (non live)";
              } else {
                lastFailureDetailRef.current = "WebAudio: flusso interrotto dal server";
              }
              onAttemptFailureRef.current(rawUrl, seq);
              return true;
            }
            lastFailureDetailRef.current = "WebAudio: stream chiuso prima della decodifica";
            return false;
          }
          if (!value || value.byteLength === 0) continue;
          acc = concatUint8(acc, value);

          const minBytes = startedPlayback
            ? WEBAUDIO_STEADY_BUFFER_BYTES
            : WEBAUDIO_FIRST_BUFFER_BYTES;

          while (isActive()) {
            const extracted = extractAlignedMp3Chunk(acc, minBytes);
            if (!extracted) break;
            acc = extracted.rest;

            const audioBuf = await ctx.decodeAudioData(
              toExactArrayBuffer(extracted.chunk)
            );
            if (!isActive()) break;

            const srcNode = ctx.createBufferSource();
            srcNode.buffer = audioBuf;
            srcNode.connect(gain);
            const now = ctx.currentTime;
            if (nextStartTime < now + 0.04) {
              nextStartTime = now + (startedPlayback ? 0.04 : 0.08);
            }
            webAudioNodesRef.current.add(srcNode);
            srcNode.onended = () => {
              webAudioNodesRef.current.delete(srcNode);
              try {
                srcNode.disconnect();
              } catch {
                // Ignora errori cleanup nodo
              }
            };
            srcNode.start(nextStartTime);
            nextStartTime += audioBuf.duration;

            if (!startedPlayback) {
              startedPlayback = true;
              clearWaTimer();
              clearConnectTimer();
              clearRecoveryTimers();
              hasConfirmedPlayingRef.current = true;
              switchingCandidateRef.current = false;
              waitingForBgLookupRef.current = false;
              lastMediaErrorCodeRef.current = undefined;
              lastFailureDetailRef.current = "";
              failureTrailRef.current = [];
              setIsBuffering(false);
              setIsPlaying(true);
              setErrorMsg(null);
              if (stablePlaybackTimerRef.current !== null) {
                window.clearTimeout(stablePlaybackTimerRef.current);
              }
              stablePlaybackTimerRef.current = window.setTimeout(() => {
                stablePlaybackTimerRef.current = null;
                if (isActive()) {
                  autoReconnectCountRef.current = 0;
                }
              }, STABLE_PLAYBACK_RESET_MS);
            }
          }
        }
        return startedPlayback;
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return startedPlayback;
        }
        const desc = describePlayError(err);
        console.warn("[WebRadio] WebAudio error:", desc, { url: rawUrl, startedPlayback });
        lastFailureDetailRef.current = `WebAudio: ${desc}`;
        if (startedPlayback && token === attemptTokenRef.current && seq === playbackSeqRef.current) {
          onAttemptFailureRef.current(rawUrl, seq);
          return true;
        }
        return false;
      } finally {
        clearWaTimer();
        if (webAudioCtxRef.current === ctx) {
          for (const node of webAudioNodesRef.current) {
            try {
              node.stop();
              node.disconnect();
            } catch {
              // Ignora errori cleanup
            }
          }
          webAudioNodesRef.current.clear();
          webAudioActiveRef.current = false;
          webAudioCtxRef.current = null;
          ctx.close().catch(() => {});
        }
      }
    },
    [clearConnectTimer, clearRecoveryTimers]
  );

  const runMseMp3Stream = useCallback(
    async (
      audio: HTMLAudioElement,
      rawUrl: string,
      token: number,
      seq: number,
      reader: ReadableStreamDefaultReader<Uint8Array>,
      abortCtrl: AbortController
    ): Promise<boolean> => {
      if (
        typeof MediaSource === "undefined" ||
        typeof MediaSource.isTypeSupported !== "function" ||
        !MediaSource.isTypeSupported("audio/mpeg")
      ) {
        lastFailureDetailRef.current = "MSE: audio/mpeg non supportato";
        return false;
      }

      const ms = new MediaSource();
      const objUrl = URL.createObjectURL(ms);
      const mseStartTs = Date.now();
      mseActiveRef.current = true;
      mseObjectUrlRef.current = objUrl;
      mseLastChunkTsRef.current = mseStartTs;
      activePlaybackUrlRef.current = objUrl;

      const isActive = () =>
        token === attemptTokenRef.current &&
        seq === playbackSeqRef.current &&
        audioRef.current === audio &&
        mseActiveRef.current &&
        !abortCtrl.signal.aborted;

      let settled = false;
      let startedPlayback = false;
      let mseFailedReason = "";

      const finish = (_ok: boolean, reason = "") => {
        if (settled) return;
        settled = true;
        if (reason) mseFailedReason = reason;
      };

      const onAudioPlaying = () => {
        if (!isActive()) return;
        startedPlayback = true;
        finish(true);
      };
      const onAudioError = () => {
        if (!isActive()) return;
        const code = audio.error?.code;
        const reason = code ? describeMediaError(code) : "errore elemento audio MSE";
        console.warn("[WebRadio] MSE audio error:", reason, {
          url: rawUrl,
          startedPlayback,
          elapsedMs: Date.now() - mseStartTs,
        });
        finish(false, reason);
        abortCtrl.abort();
        if (startedPlayback && token === attemptTokenRef.current && seq === playbackSeqRef.current) {
          lastFailureDetailRef.current = `MSE: ${reason}`;
          onAttemptFailureRef.current(rawUrl, seq);
        }
      };
      audio.addEventListener("playing", onAudioPlaying);
      audio.addEventListener("error", onAudioError);

      let waTimer: number | null = window.setTimeout(() => {
        if (!isActive() || startedPlayback) return;
        finish(false, `timeout MSE dopo 6s (n=${audio.networkState}, r=${audio.readyState})`);
        abortCtrl.abort();
      }, MSE_WATCHDOG_MS);

      const clearMseTimer = () => {
        if (waTimer !== null) {
          window.clearTimeout(waTimer);
          waTimer = null;
        }
      };

      try {
        await new Promise<void>((resolve, reject) => {
          const onAbort = () => {
            ms.removeEventListener("sourceopen", onOpen);
            reject(new Error("sourceopen aborted"));
          };
          const onOpen = () => {
            ms.removeEventListener("sourceopen", onOpen);
            abortCtrl.signal.removeEventListener("abort", onAbort);
            resolve();
          };
          ms.addEventListener("sourceopen", onOpen);
          abortCtrl.signal.addEventListener("abort", onAbort, { once: true });
          audio.src = objUrl;
          audio.play().catch((err: unknown) => {
            if (!isActive()) return;
            if (isAbortError(err)) return;
            finish(false, describePlayError(err));
            abortCtrl.abort();
          });
        });

        if (!isActive()) {
          return false;
        }

        const sb = ms.addSourceBuffer("audio/mpeg");
        sb.mode = "sequence";

        const queue: Uint8Array[] = [];
        let appending = false;
        let aligned = false;
        let alignBuf = new Uint8Array(0);
        let readerDone = false;

        const waitUpdateEnd = () =>
          new Promise<void>((resolve) => {
            if (!sb.updating) {
              resolve();
              return;
            }
            const onEnd = () => {
              sb.removeEventListener("updateend", onEnd);
              resolve();
            };
            sb.addEventListener("updateend", onEnd);
          });

        const pump = async () => {
          if (appending || !isActive()) return;
          appending = true;
          try {
            while (isActive() && queue.length > 0 && ms.readyState === "open") {
              await waitUpdateEnd();
              if (!isActive() || ms.readyState !== "open") break;

              // Mantiene leggero il buffer in RAM rimuovendo i segmenti già ascoltati
              if (sb.buffered.length > 0 && audio.currentTime > MSE_TRIM_TRIGGER_SEC) {
                const startT = sb.buffered.start(0);
                const removeEnd = Math.max(startT, audio.currentTime - MSE_MAX_BUFFER_AHEAD_KEEP_SEC);
                if (removeEnd > startT + 1) {
                  try {
                    sb.remove(startT, removeEnd);
                    await waitUpdateEnd();
                  } catch {
                    // Ignora trim non critico
                  }
                }
              }

              const next = queue.shift()!;
              try {
                sb.appendBuffer(toExactArrayBuffer(next));
                await waitUpdateEnd();
              } catch (err: unknown) {
                if (err instanceof DOMException && err.name === "QuotaExceededError") {
                  queue.unshift(next);
                  if (sb.buffered.length > 0) {
                    const st = sb.buffered.start(0);
                    const en = Math.max(st + 1, audio.currentTime - 5);
                    if (en > st) {
                      sb.remove(st, en);
                      await waitUpdateEnd();
                      continue;
                    }
                  }
                }
                throw err;
              }
            }
            if (readerDone && isActive() && ms.readyState === "open") {
              await waitUpdateEnd();
              try {
                ms.endOfStream();
              } catch {
                // Ignora endOfStream tardivo
              }
            }
          } catch (err: unknown) {
            const msg = describePlayError(err);
            console.warn("[WebRadio] MSE append error:", msg, {
              url: rawUrl,
              startedPlayback,
              elapsedMs: Date.now() - mseStartTs,
            });
            finish(false, msg);
            abortCtrl.abort();
            if (startedPlayback && token === attemptTokenRef.current && seq === playbackSeqRef.current) {
              lastFailureDetailRef.current = `MSE: ${msg}`;
              onAttemptFailureRef.current(rawUrl, seq);
            }
          } finally {
            appending = false;
          }
        };

        while (isActive()) {
          const { done, value } = await reader.read();
          if (!isActive()) break;
          if (done) {
            readerDone = true;
            void pump();
            if (startedPlayback) {
              console.info("[WebRadio] MSE EOF", {
                url: rawUrl,
                finite: isFiniteResponseRef.current,
                elapsedMs: Date.now() - mseStartTs,
              });
              if (isFinitePlaybackRef.current) {
                clearConnectTimer();
                clearRecoveryTimers();
                hasConfirmedPlayingRef.current = false;
                setIsPlaying(false);
                setIsBuffering(false);
                setErrorMsg(null);
                return true;
              }
              if (isFiniteResponseRef.current) {
                hasConfirmedPlayingRef.current = false;
                lastFailureDetailRef.current = "MSE: file audio finito (non live)";
              } else {
                lastFailureDetailRef.current = "MSE: flusso interrotto dal server";
              }
              onAttemptFailureRef.current(rawUrl, seq);
              return true;
            }
            finish(false, "stream chiuso prima della riproduzione");
            return false;
          }
          if (!value || value.byteLength === 0) continue;
          mseLastChunkTsRef.current = Date.now();
          if (!aligned) {
            alignBuf = concatUint8(alignBuf, value);
            const syncAt = findFirstMp3SyncOffset(alignBuf);
            if (syncAt < 0) {
              if (alignBuf.length > 65_536) {
                aligned = true;
                queue.push(alignBuf);
                alignBuf = new Uint8Array(0);
              }
              continue;
            }
            aligned = true;
            queue.push(alignBuf.slice(syncAt));
            alignBuf = new Uint8Array(0);
          } else {
            queue.push(value);
          }
          void pump();
          if (startedPlayback) {
            clearMseTimer();
          }
        }
        return startedPlayback;
      } catch (err: unknown) {
        if (!mseFailedReason && !(err instanceof DOMException && err.name === "AbortError")) {
          mseFailedReason = describePlayError(err);
        }
        return startedPlayback;
      } finally {
        clearMseTimer();
        audio.removeEventListener("playing", onAudioPlaying);
        audio.removeEventListener("error", onAudioError);
        if (!startedPlayback) {
          mseActiveRef.current = false;
          if (mseObjectUrlRef.current === objUrl) {
            mseObjectUrlRef.current = null;
          }
          try {
            URL.revokeObjectURL(objUrl);
          } catch {
            // Ignora errori revoke
          }
          if (mseFailedReason) {
            lastFailureDetailRef.current = `MSE: ${mseFailedReason}`;
          }
        }
      }
    },
    [clearConnectTimer, clearRecoveryTimers]
  );

  const startCandidateOnAudio = useCallback(
    (
      stationId: string,
      streamUrl: string,
      token: number,
      viaProxy = false
    ) => {
      if (token !== attemptTokenRef.current) return;
      const station = resolveStationById(stationId);
      clearConnectTimer();
      clearRecoveryTimers();
      teardownAudioInstance();
      const audio = ensureAudioElement();
      setErrorMsg(null);
      if (activeStationIdRef.current !== stationId) {
        resetRadioMetadata();
      }
      setActiveStationId(stationId);
      setActiveStreamUrl(streamUrl);
      setIsBuffering(true);
      const lowUrl = streamUrl.toLowerCase();
      const forceProxyForHttp = !viaProxy && isPlainHttpStreamUrl(streamUrl);
      const effectiveViaProxy = viaProxy || forceProxyForHttp;
      if (forceProxyForHttp) {
        triedDirectForUrlRef.current.add(lowUrl);
      }
      triedUrlsRef.current.add(lowUrl);
      currentAttemptUrlRef.current = streamUrl;
      switchingCandidateRef.current = true;
      activePlaybackUrlRef.current = "";
      lastFailureDetailRef.current = "";
      audio.volume = 1.0;

      const knownRedirect = hlsRedirectUrlsRef.current.get(lowUrl);
      if (knownRedirect) {
        if (!effectiveViaProxy && !triedDirectForUrlRef.current.has(lowUrl)) {
          startHlsOnUrl(stationId, streamUrl, knownRedirect.finalUrl, token, false);
          return;
        }
        if (effectiveViaProxy && !triedProxyForUrlRef.current.has(lowUrl)) {
          startHlsOnUrl(stationId, streamUrl, knownRedirect.hlsProxyUrl, token, true);
          return;
        }
      }

      const wantHls = isHlsStreamUrl(streamUrl);

      // Riproduzione diretta sincrona per HTTPS (HTTP in chiaro passa subito dal proxy locale 127.0.0.1)
      if (!effectiveViaProxy) {
        triedDirectForUrlRef.current.add(lowUrl);
        usingProxyRef.current = false;
        if (wantHls) {
          startHlsOnUrl(stationId, streamUrl, streamUrl, token, false);
          return;
        }
        const seq = ++playbackSeqRef.current;
        activePlaybackUrlRef.current = streamUrl;

        connectTimerRef.current = window.setTimeout(() => {
          if (token !== attemptTokenRef.current || seq !== playbackSeqRef.current) {
            return;
          }
          if (!lastFailureDetailRef.current) {
            lastFailureDetailRef.current = `diretto: timeout dopo 6s (n=${audio.networkState}, r=${audio.readyState})`;
          }
          onAttemptFailureRef.current(streamUrl, seq);
        }, DIRECT_WATCHDOG_MS);

        audio.src = streamUrl;
        audio.play().catch((err: unknown) => {
          if (token !== attemptTokenRef.current || seq !== playbackSeqRef.current) {
            return;
          }
          if (isAbortError(err)) return;
          lastFailureDetailRef.current = describePlayError(err);
          onAttemptFailureRef.current(streamUrl, seq);
        });
        return;
      }

      // Fallback tramite proxy loopback locale (bypass CORS, rewriting HLS e rilevamento redirect #EXTM3U)
      triedProxyForUrlRef.current.add(lowUrl);
      const seq = ++playbackSeqRef.current;
      usingProxyRef.current = true;
      setFiniteCanSeek(false);
      activePlaybackUrlRef.current = "";

      void (async () => {
        let playbackUrl = "";
        try {
          const urls = await invoke<RadioProxyUrls>("get_radio_proxy_url", {
            streamUrl,
            stationId,
            stationName: station?.name ?? "",
          });
          if (token !== attemptTokenRef.current || seq !== playbackSeqRef.current) {
            return;
          }
          playbackUrl = wantHls ? urls.hlsProxyUrl : urls.streamProxyUrl;
        } catch (err: unknown) {
          if (token !== attemptTokenRef.current || seq !== playbackSeqRef.current) {
            return;
          }
          lastFailureDetailRef.current = `proxy locale: ${String(err)}`;
          onAttemptFailureRef.current(streamUrl, seq);
          return;
        }

        if (wantHls) {
          startHlsOnUrl(stationId, streamUrl, playbackUrl, token, true);
          return;
        }

        // Verifica il Content-Type reale del proxy: gli stream MP3 passano prima da MSE/WebAudio
        // per evitare lo stallo `n=2, r=0` di <audio src=...> in WebView2; AAC (es. R101) resta su <audio>.
        const probeCtrl = new AbortController();
        fetchAbortRef.current = probeCtrl;
        let detectedCt = "";
        let probeResp: Response | null = null;
        let probeTimer: number | null = window.setTimeout(() => probeCtrl.abort(), 5_000);
        try {
          probeResp = await fetch(playbackUrl, {
            signal: probeCtrl.signal,
            cache: "no-store",
          });
          window.clearTimeout(probeTimer);
          probeTimer = null;
          if (token !== attemptTokenRef.current || seq !== playbackSeqRef.current) {
            probeCtrl.abort();
            return;
          }
          if (probeResp.ok) {
            detectedCt = (probeResp.headers.get("content-type") || "").toLowerCase();
            isFiniteResponseRef.current = probeResp.headers.get("x-wdi-finite") === "1";
            if (isFiniteResponseRef.current) {
              console.warn("[WebRadio] Stream finito rilevato (Content-Length presente):", streamUrl);
            }
          } else {
            const errTxt = `proxy: HTTP ${probeResp.status}`;
            probeCtrl.abort();
            lastFailureDetailRef.current = errTxt;
            onAttemptFailureRef.current(streamUrl, seq);
            return;
          }
        } catch (err: unknown) {
          if (token !== attemptTokenRef.current || seq !== playbackSeqRef.current) {
            return;
          }
          if (!isAbortError(err)) {
            lastFailureDetailRef.current = `proxy fetch: ${describePlayError(err)}`;
            onAttemptFailureRef.current(streamUrl, seq);
            return;
          }
        } finally {
          if (probeTimer !== null) {
            window.clearTimeout(probeTimer);
          }
        }

        const isMp3 = isMp3ContentType(detectedCt);
        if (
          isMp3 &&
          !isFinitePlaybackRef.current &&
          probeResp?.body &&
          !triedStreamEnginesForUrlRef.current.has(lowUrl)
        ) {
          console.info("[WebRadio] Avvio motore MSE", { station: station?.name, url: streamUrl, ct: detectedCt });
          triedStreamEnginesForUrlRef.current.add(lowUrl);
          const mseReader = probeResp.body.getReader();
          const mseOk = await runMseMp3Stream(
            audio,
            streamUrl,
            token,
            seq,
            mseReader,
            probeCtrl
          );
          if (token !== attemptTokenRef.current || seq !== playbackSeqRef.current) {
            return;
          }
          if (mseOk) {
            return;
          }
          const mseErr = lastFailureDetailRef.current.trim();
          if (mseErr) {
            failureTrailRef.current = [...failureTrailRef.current.slice(-3), mseErr];
          }
          // Ripulisce il blob MSE fallito e prova Web Audio API (decodeAudioData) su frame MP3 allineati
          mseActiveRef.current = false;
          try {
            audio.pause();
            audio.removeAttribute("src");
            audio.load();
          } catch {
            // Ignora errori reset
          }
          console.info("[WebRadio] Fallback motore WebAudio", { station: station?.name, url: streamUrl, mseErr });
          const waCtrl = new AbortController();
          fetchAbortRef.current = waCtrl;
          const waOk = await runWebAudioMp3Stream(
            streamUrl,
            playbackUrl,
            token,
            seq,
            null,
            waCtrl
          );
          if (token !== attemptTokenRef.current || seq !== playbackSeqRef.current) {
            return;
          }
          if (waOk) {
            return;
          }
          const waErr = lastFailureDetailRef.current.trim();
          if (waErr && waErr !== mseErr) {
            failureTrailRef.current = [...failureTrailRef.current.slice(-3), waErr];
          }
        } else if (probeCtrl === fetchAbortRef.current) {
          try {
            probeCtrl.abort();
          } catch {
            // Ignora abort probe non-MP3
          }
          fetchAbortRef.current = null;
        }

        if (token !== attemptTokenRef.current || seq !== playbackSeqRef.current) {
          return;
        }

        console.info("[WebRadio] Avvio motore HTMLAudio (proxy)", { station: station?.name, url: streamUrl, ct: detectedCt });
        activePlaybackUrlRef.current = playbackUrl;
        connectTimerRef.current = window.setTimeout(() => {
          if (token !== attemptTokenRef.current || seq !== playbackSeqRef.current) {
            return;
          }
          if (!lastFailureDetailRef.current) {
            lastFailureDetailRef.current = `proxy: timeout dopo 10s (n=${audio.networkState}, r=${audio.readyState})`;
          }
          onAttemptFailureRef.current(streamUrl, seq);
        }, PROXY_WATCHDOG_MS);

        audio.src = playbackUrl;
        audio.play().catch((err: unknown) => {
          if (token !== attemptTokenRef.current || seq !== playbackSeqRef.current) {
            return;
          }
          if (isAbortError(err)) return;
          lastFailureDetailRef.current = describePlayError(err);
          onAttemptFailureRef.current(streamUrl, seq);
        });
      })();
    },
    [
      clearConnectTimer,
      clearRecoveryTimers,
      ensureAudioElement,
      resetRadioMetadata,
      resolveStationById,
      runMseMp3Stream,
      runWebAudioMp3Stream,
      startHlsOnUrl,
      teardownAudioInstance,
    ]
  );

  finalizePlaybackErrorRef.current = (
    station: WebRadioStation | undefined,
    token: number,
    failedUrl: string
  ) => {
    const activeId = station?.id ?? activeStationIdRef.current;
    releaseStreamBuffer();
    setIsPlaying(false);
    setIsBuffering(false);
    const trailDetail = failureTrailRef.current.join(" · ");
    const capturedDetail = (trailDetail || lastFailureDetailRef.current).trim();
    const codecInfo = getMp3CodecProbeSummary();
    const baseReason =
      capturedDetail || describeMediaError(lastMediaErrorCodeRef.current);
    const stationLabel = station ? station.name : "stazione";
    setErrorMsg(`Flusso non raggiungibile per ${stationLabel} (${baseReason} · ${codecInfo}).`);

    // Probe leggero in background sull'URL configurato per mostrare HTTP/TLS/ICY reale
    const diagUrl = (station?.streamUrl || failedUrl || "").trim();
    if (activeId && diagUrl && !isLoopbackUrl(diagUrl)) {
      void invoke<RadioStreamProbeResult>("probe_radio_stream", {
        streamUrl: diagUrl,
      })
        .then((probe) => {
          if (token !== attemptTokenRef.current) return;
          if (activeStationIdRef.current !== activeId) return;
          if (probe.ok) {
            const ct = probe.contentType || "MIME sconosciuto";
            const st = probe.status ?? 200;
            const detail = capturedDetail || "errore riproduzione WebView2";
            setErrorMsg(
              `${stationLabel}: server ok (HTTP ${st}, ${ct}), ma ${detail} [${codecInfo}].`
            );
          } else if (probe.error) {
            setErrorMsg(
              `Flusso non raggiungibile per ${stationLabel} (${probe.error}).`
            );
          }
        })
        .catch(() => {
          // Mantieni il messaggio immediato già mostrato
        });
    }
  };

  // Recupero asincrono in background da Radio-Browser: accoda solo URL `https://`
  // senza interrompere lo stream corrente e riprende la coda se i mirror locali si esauriscono nel frattempo
  const enqueueBackgroundHttpsFallbacks = useCallback(
    async (station: WebRadioStation, token: number) => {
      if (bgLookupInFlightRef.current && bgLookupTokenRef.current === token) {
        return;
      }
      didAutoLookupRef.current = true;
      bgLookupInFlightRef.current = true;
      bgLookupTokenRef.current = token;
      try {
        const matches = await invoke<RadioStreamMatch[]>(
          "lookup_italian_radio_streams",
          {
            stations: [
              {
                id: station.id,
                name: station.name,
                aliases: station.aliases ?? [],
                excludeUrls: [],
                httpsOnly: false,
                allowLiveSearch: true,
              },
            ],
            forceRefresh: false,
          }
        );
        if (token !== attemptTokenRef.current || activeStationIdRef.current !== station.id) {
          return;
        }
        const found = matches.find((m) => m.stationId === station.id);
        const rankedUrls = found
          ? prioritizeStreamUrlsHttpsFirst([
              found.urlResolved,
              ...(found.fallbackUrls ?? []),
            ])
          : [];
        if (rankedUrls.length > 0) {
          const prevCached = prefetchedFallbacksRef.current.get(station.id) ?? [];
          const mergedCache = prioritizeStreamUrlsHttpsFirst([
            ...prevCached,
            ...rankedUrls,
          ]);
          prefetchedFallbacksRef.current.set(station.id, mergedCache);

          const { nextQueue } = enqueueFallbackUrlsHttpsFirst(
            pendingUrlsRef.current,
            rankedUrls,
            triedUrlsRef.current
          );
          pendingUrlsRef.current = nextQueue;
        }

        if (waitingForBgLookupRef.current) {
          waitingForBgLookupRef.current = false;
          while (pendingUrlsRef.current.length > 0) {
            const nextUrl = pendingUrlsRef.current.shift()!;
            if (!triedUrlsRef.current.has(nextUrl.toLowerCase())) {
              startCandidateOnAudio(station.id, nextUrl, token, true);
              return;
            }
          }
          finalizePlaybackErrorRef.current(station, token, currentAttemptUrlRef.current);
        }
      } catch (err) {
        if (token !== attemptTokenRef.current || activeStationIdRef.current !== station.id) {
          return;
        }
        if (waitingForBgLookupRef.current) {
          waitingForBgLookupRef.current = false;
          lastFailureDetailRef.current = String(err);
          finalizePlaybackErrorRef.current(station, token, currentAttemptUrlRef.current);
        }
      } finally {
        if (bgLookupTokenRef.current === token) {
          bgLookupInFlightRef.current = false;
        }
      }
    },
    [startCandidateOnAudio]
  );

  const lookupCandidatesAndPlay = useCallback(
    async (station: WebRadioStation, token: number) => {
      didAutoLookupRef.current = true;
      setIsBuffering(true);
      setIsPlaying(false);
      setErrorMsg(null);
      try {
        const matches = await invoke<RadioStreamMatch[]>(
          "lookup_italian_radio_streams",
          {
            stations: [
              {
                id: station.id,
                name: station.name,
                aliases: station.aliases ?? [],
                excludeUrls: Array.from(triedUrlsRef.current),
                httpsOnly: false,
                allowLiveSearch: true,
              },
            ],
            forceRefresh: false,
          }
        );
        if (token !== attemptTokenRef.current) return;
        const found = matches.find((m) => m.stationId === station.id);
        const rankedFound = found
          ? prioritizeStreamUrlsHttpsFirst([
              found.urlResolved,
              ...(found.fallbackUrls ?? []),
            ])
          : [];
        if (rankedFound.length > 0) {
          const prevCached = prefetchedFallbacksRef.current.get(station.id) ?? [];
          prefetchedFallbacksRef.current.set(
            station.id,
            prioritizeStreamUrlsHttpsFirst([...prevCached, ...rankedFound])
          );
        }
        const baseCandidates = buildWaterfallCandidateQueue(
          "",
          sanitizeFallbackUrls(station.fallbackUrls),
          [],
          triedUrlsRef.current
        );
        const { nextQueue: candidates } = enqueueFallbackUrlsHttpsFirst(
          baseCandidates,
          rankedFound,
          triedUrlsRef.current
        );

        if (candidates.length > 0) {
          const [first, ...rest] = candidates;
          pendingUrlsRef.current = rest;
          startCandidateOnAudio(station.id, first, token, true);
        } else {
          releaseStreamBuffer();
          setIsPlaying(false);
          setIsBuffering(false);
          setErrorMsg(
            `Nessun flusso MP3/AAC/HLS trovato per ${station.name}: impostalo in Impostazioni (✎).`
          );
        }
      } catch (err) {
        if (token !== attemptTokenRef.current) return;
        releaseStreamBuffer();
        setIsPlaying(false);
        setIsBuffering(false);
        setErrorMsg(String(err));
      }
    },
    [releaseStreamBuffer, startCandidateOnAudio]
  );

  onAttemptFailureRef.current = (failedUrl: string, failedSeq: number) => {
    if (failedSeq !== playbackSeqRef.current) return;
    if (failureHandledSeqRef.current === failedSeq) return;
    failureHandledSeqRef.current = failedSeq;

    const token = attemptTokenRef.current;
    const activeId = activeStationIdRef.current;
    if (!activeId) return;
    clearConnectTimer();

    // Se WebView2 blocca l'autoplay per policy interna, inutile ciclare altri URL
    if (lastFailureDetailRef.current.includes("NotAllowedError")) {
      releaseStreamBuffer();
      setIsPlaying(false);
      setIsBuffering(false);
      const station = resolveStationById(activeId);
      setErrorMsg(
        station
          ? `${station.name}: ${lastFailureDetailRef.current}.`
          : lastFailureDetailRef.current
      );
      return;
    }

    const rawDetail = lastFailureDetailRef.current.trim();
    if (rawDetail) {
      const modeTag = usingProxyRef.current ? "proxy" : "diretto";
      const entry =
        rawDetail.startsWith("proxy") || rawDetail.startsWith("diretto:") || rawDetail.startsWith("HLS") || rawDetail.startsWith("MSE:") || rawDetail.startsWith("WebAudio:")
          ? rawDetail
          : `${modeTag}: ${rawDetail}`;
      if (!failureTrailRef.current.includes(entry)) {
        failureTrailRef.current = [...failureTrailRef.current.slice(-3), entry];
      }
    }

    const lowFailed = failedUrl.toLowerCase();
    // Se lo stream stava già suonando ed è caduto (ended/stalled/drop TCP), riprova in silenzio prima di ruotare
    if (
      failedUrl &&
      !isFinitePlaybackRef.current &&
      hasConfirmedPlayingRef.current &&
      autoReconnectCountRef.current < MAX_STREAM_AUTO_RECONNECTS
    ) {
      const attemptNo = ++autoReconnectCountRef.current;
      const wasUsingStreamEngine = mseActiveRef.current || webAudioActiveRef.current;
      // Riprova prima via proxy locale (evita Tracking Prevention WebView2); diretto HTTPS solo al 2° tentativo
      const retryViaProxy = attemptNo === 1 || isPlainHttpStreamUrl(failedUrl);
      console.info("[WebRadio] Auto-reconnect", {
        attemptNo,
        retryViaProxy,
        wasUsingStreamEngine,
        url: failedUrl,
        reason: rawDetail || "sconosciuto",
      });
      if (retryViaProxy && wasUsingStreamEngine) {
        // Mantiene MSE/WebAudio sul reconnect transitorio invece di ripiegare su <audio src=...>
        triedStreamEnginesForUrlRef.current.delete(lowFailed);
      }
      clearRecoveryTimers();
      hasConfirmedPlayingRef.current = false;
      teardownAudioInstance();
      setIsPlaying(false);
      setIsBuffering(true);
      setErrorMsg(null);
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        if (token !== attemptTokenRef.current || activeStationIdRef.current !== activeId) {
          return;
        }
        startCandidateOnAudio(activeId, failedUrl, token, retryViaProxy);
      }, AUTO_RECONNECT_DELAY_MS * attemptNo);
      return;
    }

    // Se il proxy ha appena rilevato un redirect HLS per questo URL, passa subito a hls.js
    const knownRedirect = hlsRedirectUrlsRef.current.get(lowFailed);
    if (knownRedirect && !hlsRef.current) {
      startHlsOnUrlRef.current(
        activeId,
        failedUrl,
        knownRedirect.hlsProxyUrl,
        token,
        true
      );
      return;
    }

    // Strategia proxy-first: proxy loopback 127.0.0.1 (evita Tracking Prevention e unifica reqwest/curl.exe)
    // con fallback diretto solo per URL HTTPS
    if (failedUrl && !triedProxyForUrlRef.current.has(lowFailed)) {
      startCandidateOnAudio(activeId, failedUrl, token, true);
      return;
    }
    if (
      failedUrl &&
      !triedDirectForUrlRef.current.has(lowFailed) &&
      !isPlainHttpStreamUrl(failedUrl)
    ) {
      startCandidateOnAudio(activeId, failedUrl, token, false);
      return;
    }

    if (failedUrl) {
      triedUrlsRef.current.add(lowFailed);
    }

    while (pendingUrlsRef.current.length > 0) {
      const nextUrl = pendingUrlsRef.current.shift()!;
      if (!triedUrlsRef.current.has(nextUrl.toLowerCase())) {
        startCandidateOnAudio(activeId, nextUrl, token, true);
        return;
      }
    }

    const station = resolveStationById(activeId);
    const isTransientNews = transientStationRef.current?.id === activeId;
    if (
      !isTransientNews &&
      station &&
      bgLookupInFlightRef.current &&
      bgLookupTokenRef.current === token
    ) {
      // Coda locale esaurita mentre Radio-Browser sta ancora rispondendo: ripulisce e attende
      teardownAudioInstance();
      waitingForBgLookupRef.current = true;
      setIsPlaying(false);
      setIsBuffering(true);
      return;
    }

    if (!isTransientNews && station && !didAutoLookupRef.current) {
      teardownAudioInstance();
      void lookupCandidatesAndPlay(station, token);
      return;
    }

    finalizePlaybackErrorRef.current(station, token, failedUrl);
  };

  const selectStation = useCallback(
    async (station: WebRadioStation) => {
      if (!enableAudio) return;

      if (activeStationId === station.id && (isPlaying || isBuffering)) {
        return;
      }

      const token = ++attemptTokenRef.current;
      clearConnectTimer();
      clearRecoveryTimers();
      hasConfirmedPlayingRef.current = false;
      autoReconnectCountRef.current = 0;
      pendingUrlsRef.current = [];
      triedUrlsRef.current = new Set();
      triedProxyForUrlRef.current = new Set();
      triedDirectForUrlRef.current = new Set();
      triedStreamEnginesForUrlRef.current = new Set();
      failureHandledSeqRef.current = 0;
      didAutoLookupRef.current = false;
      bgLookupInFlightRef.current = false;
      waitingForBgLookupRef.current = false;
      lastMediaErrorCodeRef.current = undefined;
      lastFailureDetailRef.current = "";
      failureTrailRef.current = [];

      isFinitePlaybackRef.current = false;
      setIsFiniteActive(false);
      resetFiniteProgressState();
      setTransientStation(null);
      transientStationRef.current = null;
      if (activeStationIdRef.current !== station.id) {
        resetRadioMetadata();
      }
      setActiveStationId(station.id);
      setIsBuffering(true);
      setIsPlaying(false);
      setErrorMsg(null);

      const savedUrl = station.streamUrl.trim();
      const staticFallbacks = sanitizeFallbackUrls(station.fallbackUrls);
      const cachedFallbacks = prioritizeStreamUrlsHttpsFirst(
        prefetchedFallbacksRef.current.get(station.id) ?? []
      );
      const baseQueue = buildWaterfallCandidateQueue(savedUrl, staticFallbacks, []);
      const { nextQueue: initialQueue } = enqueueFallbackUrlsHttpsFirst(
        baseQueue,
        cachedFallbacks
      );

      if (initialQueue.length === 0) {
        await lookupCandidatesAndPlay(station, token);
        return;
      }

      const [firstUrl, ...restQueue] = initialQueue;
      pendingUrlsRef.current = restQueue;
      startCandidateOnAudio(station.id, firstUrl, token, true);
      // Accoda in parallelo altri mirror HTTPS da Radio-Browser senza interrompere il primo tentativo
      void enqueueBackgroundHttpsFallbacks(station, token);
    },
    [
      activeStationId,
      clearConnectTimer,
      clearRecoveryTimers,
      enableAudio,
      enqueueBackgroundHttpsFallbacks,
      isBuffering,
      isPlaying,
      lookupCandidatesAndPlay,
      resetFiniteProgressState,
      resetRadioMetadata,
      startCandidateOnAudio,
    ]
  );

  const resumeFiniteElement = useCallback((): boolean => {
    const audio = audioRef.current;
    if (
      !audio ||
      !isFinitePlaybackRef.current ||
      !activePlaybackUrlRef.current ||
      usingProxyRef.current
    ) {
      return false;
    }
    const durSec =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : 0;
    if (audio.ended || (durSec > 0 && audio.currentTime >= durSec - 0.2)) {
      try {
        audio.currentTime = 0;
      } catch {
        // Ignora reset non supportato
      }
      setFinitePositionMs(0);
    }
    setErrorMsg(null);
    setIsBuffering(audio.readyState < 3);
    const seq = playbackSeqRef.current;
    audio.play().catch((err: unknown) => {
      if (audioRef.current !== audio || seq !== playbackSeqRef.current) return;
      if (isAbortError(err)) return;
      lastFailureDetailRef.current = describePlayError(err);
      setIsBuffering(false);
      setIsPlaying(false);
    });
    return true;
  }, []);

  const seekFiniteMs = useCallback((positionMs: number) => {
    const audio = audioRef.current;
    if (!audio || !isFinitePlaybackRef.current || usingProxyRef.current) {
      return;
    }
    const durSec =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : 0;
    if (durSec <= 0) return;
    let seekableEnd: number | null = null;
    try {
      if (audio.seekable.length > 0) {
        const end = audio.seekable.end(audio.seekable.length - 1);
        if (Number.isFinite(end) && end > 0) {
          seekableEnd = end;
        }
      }
    } catch {
      seekableEnd = null;
    }
    const ratio = positionMs / (durSec * 1000);
    const targetSec = resolveFiniteSeekTargetSec(ratio, durSec, seekableEnd);
    if (targetSec === null) return;
    try {
      audio.currentTime = targetSec;
      setFinitePositionMs(Math.round(targetSec * 1000));
    } catch {
      // Ignora seek rifiutato
    }
  }, []);

  const playNewsAudio = useCallback(
    (
      station: WebRadioStation,
      opts?: {
        finite?: boolean;
        episodeTitle?: string | null;
        durationSecs?: number | null;
      }
    ) => {
      if (!enableAudio) return;
      const streamUrl = station.streamUrl.trim();
      if (!streamUrl) return;
      const finiteMode = Boolean(opts?.finite);
      const isSameStationUrl =
        activeStationIdRef.current === station.id &&
        currentAttemptUrlRef.current === streamUrl;
      if (isSameStationUrl && (isPlaying || isBuffering)) {
        pauseRadio();
        return;
      }
      if (isSameStationUrl && finiteMode && !errorMsg && resumeFiniteElement()) {
        return;
      }

      const token = ++attemptTokenRef.current;
      clearConnectTimer();
      clearRecoveryTimers();
      hasConfirmedPlayingRef.current = false;
      autoReconnectCountRef.current = 0;
      pendingUrlsRef.current = [];
      triedUrlsRef.current = new Set();
      triedProxyForUrlRef.current = new Set();
      triedDirectForUrlRef.current = new Set();
      triedStreamEnginesForUrlRef.current = new Set();
      failureHandledSeqRef.current = 0;
      didAutoLookupRef.current = true;
      bgLookupInFlightRef.current = false;
      waitingForBgLookupRef.current = false;
      lastMediaErrorCodeRef.current = undefined;
      lastFailureDetailRef.current = "";
      failureTrailRef.current = [];

      const hintMs =
        finiteMode &&
        typeof opts?.durationSecs === "number" &&
        Number.isFinite(opts.durationSecs) &&
        opts.durationSecs > 0
          ? Math.round(opts.durationSecs * 1000)
          : 0;
      finiteDurationHintMsRef.current = hintMs;
      setFinitePositionMs(0);
      setFiniteDurationMs(hintMs);
      setFiniteCanSeek(false);

      isFinitePlaybackRef.current = finiteMode;
      setIsFiniteActive(finiteMode);
      setTransientStation(station);
      transientStationRef.current = station;
      resetRadioMetadata();
      const epTitle = opts?.episodeTitle?.trim() || null;
      if (epTitle) {
        setNowPlaying({
          stationId: station.id,
          streamUrl,
          rawTitle: `${station.name} - ${epTitle}`,
          title: epTitle,
          artist: station.name,
          supportsIcy: false,
          icyName: station.name,
        });
      }
      setActiveStationId(station.id);
      setIsBuffering(true);
      setIsPlaying(false);
      setErrorMsg(null);

      // Podcast HTTPS diretti consentono seek/durata nativi; HTTP e dirette live passano dal proxy locale
      const startViaProxy = !finiteMode || isPlainHttpStreamUrl(streamUrl);
      startCandidateOnAudio(station.id, streamUrl, token, startViaProxy);
    },
    [
      clearConnectTimer,
      clearRecoveryTimers,
      enableAudio,
      errorMsg,
      isBuffering,
      isPlaying,
      pauseRadio,
      resetRadioMetadata,
      resumeFiniteElement,
      startCandidateOnAudio,
    ]
  );

  const togglePlayPauseRadio = useCallback(() => {
    if (!enableAudio || !activeStationId) return;
    if (isPlaying || isBuffering) {
      pauseRadio();
      return;
    }
    const transient = transientStationRef.current;
    if (transient && transient.id === activeStationId) {
      if (isFinitePlaybackRef.current && !errorMsg && resumeFiniteElement()) {
        return;
      }
      playNewsAudio(transient, {
        finite: isFinitePlaybackRef.current,
        episodeTitle: nowPlayingTitleRef.current,
        durationSecs:
          finiteDurationHintMsRef.current > 0
            ? finiteDurationHintMsRef.current / 1000
            : null,
      });
      return;
    }
    const station = prefsRef.current.stations.find((s) => s.id === activeStationId);
    if (station) {
      void selectStation(station);
    }
  }, [
    activeStationId,
    enableAudio,
    errorMsg,
    isBuffering,
    isPlaying,
    pauseRadio,
    playNewsAudio,
    resumeFiniteElement,
    selectStation,
  ]);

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
      void selectStation(list[nextIdx]);
    },
    [activeStationId, enableAudio, selectStation]
  );

  const shuffleStation = useCallback(() => {
    if (!enableAudio) return;
    const list = prefsRef.current.stations.filter((s) => s.enabled);
    if (list.length === 0) return;
    if (list.length === 1) {
      void selectStation(list[0]);
      return;
    }
    const candidates = activeStationId
      ? list.filter((s) => s.id !== activeStationId)
      : list;
    const pool = candidates.length > 0 ? candidates : list;
    const nextIdx = Math.floor(Math.random() * pool.length);
    void selectStation(pool[nextIdx]);
  }, [activeStationId, enableAudio, selectStation]);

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
        stationId: stId,
        streamUrl: activeStreamUrl || st?.streamUrl || nowPlaying?.streamUrl || "",
        rawTitle: a ? `${a} - ${t}` : t,
        title: t || null,
        artist: a || null,
        supportsIcy: nowPlaying?.supportsIcy ?? true,
        icyName: nowPlaying?.icyName ?? null,
      });
      void triggerLyricsLookup(
        stId,
        t,
        a,
        true,
        customTitle ? null : (nowPlaying?.album ?? null),
        customTitle ? null : (nowPlaying?.durationSec ?? null)
      );
    },
    [activeStreamUrl, nowPlaying, triggerLyricsLookup]
  );

  const setVolumePercent = useCallback(
    (percent: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(percent)));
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
    void syncIconsFromTvItalia(false);
  }, [iconsCache, syncIconsFromTvItalia]);

  const refreshStreamsFromDirectory = useCallback(
    async (onlyMissing = false, forceRefresh = true) => {
      const targets = prefsRef.current.stations
        .filter((s) => !onlyMissing || !s.streamUrl.trim())
        .map((s) => ({ id: s.id, name: s.name, aliases: s.aliases ?? [] }));
      if (targets.length === 0) {
        setSyncMessage("Tutte le stazioni hanno già un URL stream configurato.");
        return;
      }

      setIsRefreshingStreams(true);
      setSyncMessage(null);
      try {
        const matches = await invoke<RadioStreamMatch[]>(
          "lookup_italian_radio_streams",
          { stations: targets, forceRefresh }
        );
        for (const m of matches) {
          const rankedUrls = prioritizeStreamUrlsHttpsFirst([
            m.urlResolved,
            ...(m.fallbackUrls ?? []),
          ]);
          if (rankedUrls.length > 0) {
            prefetchedFallbacksRef.current.set(m.stationId, rankedUrls);
          }
        }
        const { updated, updatedCount, skippedCustomCount } =
          mergeBackgroundRadioUrls(
            prefsRef.current.stations,
            matches,
            onlyMissing
          );
        if (updatedCount > 0) {
          commitPrefs({ ...prefsRef.current, stations: updated });
        }
        invoke<RadioBrowserCatalogCacheInfo>("get_radiobrowser_catalog_cache")
          .then(setCatalogCache)
          .catch(() => {});

        const customNote =
          skippedCustomCount > 0
            ? ` · ${skippedCustomCount} URL manuali protetti`
            : "";
        setSyncMessage(
          `Aggiornati ${updatedCount} flussi diretti su ${targets.length} stazioni verificate${customNote}.`
        );
      } catch (err) {
        setSyncMessage(String(err));
      } finally {
        setIsRefreshingStreams(false);
      }
    },
    [commitPrefs]
  );

  const searchCatalog = useCallback(
    async (query: string, italyOnly = true, forceRefresh = false) => {
      setIsSearchingCatalog(true);
      setCatalogError(null);
      try {
        const payload = await invoke<RadioBrowserSearchPayload>(
          "search_radio_browser_catalog",
          {
            query: query.trim(),
            italyOnly,
            forceRefresh,
            limit: 24,
          }
        );
        setCatalogCache(payload.cache);
        setCatalogResults(payload.items);
      } catch (err) {
        setCatalogError(String(err));
      } finally {
        setIsSearchingCatalog(false);
      }
    },
    []
  );

  const addStationFromCatalog = useCallback(
    (item: RadioBrowserCatalogItem) => {
      const current = prefsRef.current;
      const created = buildStationFromCatalogItem(
        item,
        current.stations.length,
        iconsCache?.icons ?? []
      );
      commitPrefs({
        ...current,
        stations: [created, ...current.stations],
      });
      setSyncMessage(`Aggiunta "${created.name}" dal catalogo Radio-Browser.`);
    },
    [commitPrefs, iconsCache]
  );

  const applyCatalogUrlToStation = useCallback(
    (stationId: string, item: RadioBrowserCatalogItem) => {
      const current = prefsRef.current;
      const nextStations = current.stations.map((s) =>
        s.id === stationId
          ? {
              ...s,
              streamUrl: item.streamUrl.trim(),
              iconUrl: s.iconUrl || item.favicon || null,
              isCustomStream: false,
            }
          : s
      );
      commitPrefs({ ...current, stations: nextStations });
      setSyncMessage(`Flusso aggiornato per "${item.name}".`);
    },
    [commitPrefs]
  );

  const activeStation = useMemo(
    () =>
      prefs.stations.find((s) => s.id === activeStationId) ??
      (transientStation && transientStation.id === activeStationId
        ? transientStation
        : null),
    [prefs.stations, activeStationId, transientStation]
  );

  const enabledStations = useMemo(
    () => prefs.stations.filter((s) => s.enabled),
    [prefs.stations]
  );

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
    catalogCache,
    catalogResults,
    isSearchingCatalog,
    catalogError,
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
    isFiniteActive,
    finitePositionMs,
    finiteDurationMs,
    finiteCanSeek,
    seekFiniteMs,
    selectStation,
    playNewsAudio,
    togglePlayPauseRadio,
    pauseRadio,
    stopRadio,
    skipStation,
    shuffleStation,
    seekRadioLyricsMs,
    retryRadioLyrics,
    setVolumePercent,
    syncIconsFromTvItalia,
    autoSyncIconsIfNeeded,
    refreshStreamsFromDirectory,
    searchCatalog,
    addStationFromCatalog,
    applyCatalogUrlToStation,
  };
}
