import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  AppearancePreferences,
  CalendarPreferences,
  ClipboardPreferences,
  DrivePreferences,
  RecentFilesPreferences,
  MediaPreferences,
  NetworkPreferences,
  NotesPreferences,
  PluginConfig,
  PluginId,
  PomodoroPreferences,
  ScreenshotPreferences,
  VolumePreferences,
  WeatherPreferences,
} from "../types/plugins";
import {
  APPEARANCE_PREFS_KEY,
  CALENDAR_PREFS_KEY,
  CLIPBOARD_PREFS_KEY,
  DEFAULT_APPEARANCE_PREFS,
  DEFAULT_CALENDAR_PREFS,
  DEFAULT_CLIPBOARD_PREFS,
  DEFAULT_DRIVE_PREFS,
  DEFAULT_RECENT_FILES_PREFS,
  DEFAULT_MEDIA_PREFS,
  DEFAULT_NETWORK_PREFS,
  DEFAULT_NOTES_PREFS,
  DEFAULT_POMODORO_PREFS,
  DEFAULT_SCREENSHOT_PREFS,
  DEFAULT_VOLUME_PREFS,
  DEFAULT_WEATHER_PREFS,
  DRIVE_PREFS_KEY,
  RECENT_FILES_PREFS_KEY,
  MEDIA_PREFS_KEY,
  savePrefJson,
  loadSavedJson,
  loadSavedPlugins,
  NETWORK_PREFS_KEY,
  NOTES_PREFS_KEY,
  POMODORO_PREFS_KEY,
  SCREENSHOT_PREFS_KEY,
  VOLUME_PREFS_KEY,
  WEATHER_PREFS_KEY,
} from "../utils/preferences";
import {
  getContainerTransition,
  getContentMotionProps,
} from "../utils/motionPresets";
import { PluginIcon } from "./PluginIcon";
import { useSmtcMedia } from "../hooks/useSmtcMedia";
import { useSysMon } from "../hooks/useSysMon";
import { useVolume } from "../hooks/useVolume";
import { usePomodoro } from "../hooks/usePomodoro";
import { useWeather } from "../hooks/useWeather";
import { useGoogleWorkspace } from "../hooks/useGoogleWorkspace";
import { useRecentFiles } from "../hooks/useRecentFiles";
import { useScreenshots } from "../hooks/useScreenshots";
import { useClipboard } from "../hooks/useClipboard";
import { useNetwork } from "../hooks/useNetwork";
import { useBattery } from "../hooks/useBattery";
import { useNotes } from "../hooks/useNotes";
import { MediaExpandedCard } from "./plugins/MediaWidget";
import { SysMonExpandedCard } from "./plugins/SysMonWidget";
import { VolumeExpandedCard } from "./plugins/VolumeWidget";
import { PomodoroExpandedCard } from "./plugins/PomodoroWidget";
import { WeatherExpandedCard } from "./plugins/WeatherWidget";
import { CalendarExpandedCard } from "./plugins/CalendarWidget";
import { DriveExpandedCard } from "./plugins/DriveWidget";
import { ScreenshotExpandedCard } from "./plugins/ScreenshotWidget";
import { ClipboardExpandedCard } from "./plugins/ClipboardWidget";
import { NetworkExpandedCard } from "./plugins/NetworkWidget";
import { BatteryExpandedCard } from "./plugins/BatteryWidget";
import { NotesExpandedCard } from "./plugins/NotesWidget";

const COLLAPSED_HEIGHT = 36;
const EAR_RADIUS = 16; // Raccordi concavi superiori da 16px che si fondono nella cornice del monitor
const BOTTOM_RADIUS = 20; // Angoli inferiori arrotondati da 20px (16 + 20 = 36: profilo continuo a S)

export const DynamicIsland: React.FC = () => {
  const [plugins, setPlugins] = useState<PluginConfig[]>(loadSavedPlugins);
  const [hoveredPlugin, setHoveredPlugin] = useState<PluginId | null>(null);
  const [pinnedPlugin, setPinnedPlugin] = useState<PluginId | null>(null);

  const [appearancePrefs, setAppearancePrefs] = useState<AppearancePreferences>(
    () => loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS)
  );

  const [iconsRowWidth, setIconsRowWidth] = useState<number>(380);
  const [contentHeight, setContentHeight] = useState<number>(0);
  const [liveBox, setLiveBox] = useState<{ width: number; height: number }>({
    width: 380,
    height: COLLAPSED_HEIGHT,
  });

  const [weatherPrefs, setWeatherPrefs] = useState<WeatherPreferences>(() =>
    loadSavedJson(WEATHER_PREFS_KEY, DEFAULT_WEATHER_PREFS)
  );
  const [calendarPrefs, setCalendarPrefs] = useState<CalendarPreferences>(() =>
    loadSavedJson(CALENDAR_PREFS_KEY, DEFAULT_CALENDAR_PREFS)
  );
  const [mediaPrefs, setMediaPrefs] = useState<MediaPreferences>(() =>
    loadSavedJson(MEDIA_PREFS_KEY, DEFAULT_MEDIA_PREFS)
  );
  const [recentFilesPrefs, setRecentFilesPrefs] = useState<RecentFilesPreferences>(() =>
    loadSavedJson(RECENT_FILES_PREFS_KEY, DEFAULT_RECENT_FILES_PREFS)
  );
  const [drivePrefs, setDrivePrefs] = useState<DrivePreferences>(() =>
    loadSavedJson(DRIVE_PREFS_KEY, DEFAULT_DRIVE_PREFS)
  );
  const [screenshotPrefs, setScreenshotPrefs] = useState<ScreenshotPreferences>(
    () => loadSavedJson(SCREENSHOT_PREFS_KEY, DEFAULT_SCREENSHOT_PREFS)
  );
  const [clipboardPrefs, setClipboardPrefs] = useState<ClipboardPreferences>(
    () => loadSavedJson(CLIPBOARD_PREFS_KEY, DEFAULT_CLIPBOARD_PREFS)
  );
  const [networkPrefs, setNetworkPrefs] = useState<NetworkPreferences>(() =>
    loadSavedJson(NETWORK_PREFS_KEY, DEFAULT_NETWORK_PREFS)
  );
  const [notesPrefs, setNotesPrefs] = useState<NotesPreferences>(() =>
    loadSavedJson(NOTES_PREFS_KEY, DEFAULT_NOTES_PREFS)
  );
  const [volumePrefs, setVolumePrefs] = useState<VolumePreferences>(() =>
    loadSavedJson(VOLUME_PREFS_KEY, DEFAULT_VOLUME_PREFS)
  );
  const [pomodoroPrefs, setPomodoroPrefs] = useState<PomodoroPreferences>(() =>
    loadSavedJson(POMODORO_PREFS_KEY, DEFAULT_POMODORO_PREFS)
  );

  const {
    media,
    lyrics,
    livePositionMs,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekToMs,
  } = useSmtcMedia();
  const { sysmon } = useSysMon();
  const { network, resetSession: resetNetworkSession } = useNetwork(
    networkPrefs.pingHost
  );
  const { battery, profileError, selectPowerProfile } = useBattery();
  const {
    notes,
    addItem: addNoteItem,
    toggleDone: toggleNoteDone,
    togglePin: toggleNotePin,
    deleteItem: deleteNoteItem,
    clearCompleted: clearCompletedNotes,
  } = useNotes();
  const { volume, spectrum, setVolumePercent, toggleMute } = useVolume();
  const { pomodoro, toggleRunning, resetTimer, switchPhase } =
    usePomodoro(pomodoroPrefs);
  const { weather, refresh } = useWeather(weatherPrefs.city);
  const {
    google,
    isSyncing: isGoogleSyncing,
    saveCredentialsAndConnect,
    connectGoogle,
    refreshGoogle,
    openUrl,
  } = useGoogleWorkspace();
  const {
    recentFiles,
    isRefreshing: isRefreshingRecentFiles,
    refreshRecentFiles,
    openFile: openRecentLocalFile,
    openFileLocation: openRecentLocalFileLocation,
  } = useRecentFiles();
  const {
    screenshots,
    copiedId,
    refreshScreenshots,
    captureNow,
    openFile: openScreenshotFile,
    openFolder: openScreenshotsFolder,
    copyToClipboard: copyScreenshotToClipboard,
  } = useScreenshots();
  const {
    clipboard,
    feedbackId: clipboardFeedbackId,
    triggerItem: triggerClipboardItem,
    togglePin: togglePinClipboardItem,
    deleteItem: deleteClipboardItem,
    clearHistory: clearClipboardHistory,
  } = useClipboard();

  useEffect(() => {
    const reloadAllPrefs = () => {
      const nextPlugins = loadSavedPlugins();
      setPlugins(nextPlugins);
      setHoveredPlugin((cur) =>
        cur && !nextPlugins.some((p) => p.id === cur && p.enabled) ? null : cur
      );
      setPinnedPlugin((cur) =>
        cur && !nextPlugins.some((p) => p.id === cur && p.enabled) ? null : cur
      );
      setAppearancePrefs(
        loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS)
      );
      setWeatherPrefs(loadSavedJson(WEATHER_PREFS_KEY, DEFAULT_WEATHER_PREFS));
      setCalendarPrefs(loadSavedJson(CALENDAR_PREFS_KEY, DEFAULT_CALENDAR_PREFS));
      setMediaPrefs(loadSavedJson(MEDIA_PREFS_KEY, DEFAULT_MEDIA_PREFS));
      setRecentFilesPrefs(loadSavedJson(RECENT_FILES_PREFS_KEY, DEFAULT_RECENT_FILES_PREFS));
      setDrivePrefs(loadSavedJson(DRIVE_PREFS_KEY, DEFAULT_DRIVE_PREFS));
      setScreenshotPrefs(
        loadSavedJson(SCREENSHOT_PREFS_KEY, DEFAULT_SCREENSHOT_PREFS)
      );
      setClipboardPrefs(
        loadSavedJson(CLIPBOARD_PREFS_KEY, DEFAULT_CLIPBOARD_PREFS)
      );
      setNetworkPrefs(loadSavedJson(NETWORK_PREFS_KEY, DEFAULT_NETWORK_PREFS));
      setNotesPrefs(loadSavedJson(NOTES_PREFS_KEY, DEFAULT_NOTES_PREFS));
      setVolumePrefs(loadSavedJson(VOLUME_PREFS_KEY, DEFAULT_VOLUME_PREFS));
      setPomodoroPrefs(loadSavedJson(POMODORO_PREFS_KEY, DEFAULT_POMODORO_PREFS));
    };

    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", reloadAllPrefs).then((fn) => {
      unlisten = fn;
    });

    window.addEventListener("storage", reloadAllPrefs);
    return () => {
      if (unlisten) unlisten();
      window.removeEventListener("storage", reloadAllPrefs);
    };
  }, []);

  const notchRef = useRef<HTMLDivElement>(null);
  const iconsRowRef = useRef<HTMLDivElement>(null);
  const expandedInnerRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  const activePlugin: PluginId | null = hoveredPlugin ?? pinnedPlugin;

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleCloseExpanded = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setHoveredPlugin(null);
    }, 180);
  };

  const handleIconEnter = (id: PluginId) => {
    clearCloseTimer();
    setHoveredPlugin(id);
  };

  const openSettings = (section = "general") => {
    clearCloseTimer();
    setHoveredPlugin(null);
    setPinnedPlugin(null);
    invoke("open_settings_window", { section }).catch(console.error);
  };

  const handleTriggerCapture = () => {
    clearCloseTimer();
    setHoveredPlugin(null);
    setPinnedPlugin(null);
    window.setTimeout(() => {
      captureNow();
    }, 140);
  };

  const handleTriggerClipboard = (id: string, autoPaste: boolean) => {
    triggerClipboardItem(id, autoPaste);
    if (autoPaste) {
      clearCloseTimer();
      setHoveredPlugin(null);
      setPinnedPlugin(null);
    }
  };

  // Misura larghezza della barra principale e altezza del contenuto espanso
  useEffect(() => {
    const measureInner = () => {
      if (iconsRowRef.current) {
        const w = Math.ceil(iconsRowRef.current.getBoundingClientRect().width);
        if (w > 0) setIconsRowWidth(w);
      }
      if (activePlugin && expandedInnerRef.current) {
        const h = Math.ceil(
          expandedInnerRef.current.getBoundingClientRect().height
        );
        if (h > 0) setContentHeight(h);
      } else if (!activePlugin) {
        setContentHeight(0);
      }
    };

    measureInner();
    const ro = new ResizeObserver(measureInner);
    if (iconsRowRef.current) ro.observe(iconsRowRef.current);
    if (expandedInnerRef.current) ro.observe(expandedInnerRef.current);

    return () => ro.disconnect();
  }, [activePlugin, plugins]);

  // Aggiornamento rapido immediato all'apertura delle linguette Calendario o File Recenti & Drive
  useEffect(() => {
    if (activePlugin === "calendar" && google.authenticated) {
      refreshGoogle();
    }
    if (activePlugin === "drive") {
      refreshRecentFiles();
      if (google.authenticated) {
        refreshGoogle();
      }
    }
  }, [activePlugin, google.authenticated, refreshGoogle, refreshRecentFiles]);

  // La larghezza resta pari alla barra principale; si adatta alle schede doppie Media (Karaoke), Calendar, Weather e File Recenti & Drive
  const barWidth = Math.max(
    96,
    iconsRowWidth,
    activePlugin === "media" && mediaPrefs.showLyrics ? 444 : 96,
    activePlugin === "calendar" ? 472 : 96,
    activePlugin === "weather" ? 468 : 96,
    activePlugin === "drive" ? 488 : 96
  );
  const targetHeight =
    activePlugin && contentHeight > 0
      ? COLLAPSED_HEIGHT + contentHeight
      : COLLAPSED_HEIGHT;

  // Sincronizzazione continua ad alta frequenza tra geometria animata,
  // silhouette vettoriale SVG e hit-box Win32 esteso ai raccordi laterali da 16px
  useEffect(() => {
    let rafId = 0;

    const syncGeometry = () => {
      if (notchRef.current) {
        const rect = notchRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setLiveBox((prev) =>
            Math.abs(prev.width - rect.width) > 0.25 ||
            Math.abs(prev.height - rect.height) > 0.25
              ? { width: rect.width, height: rect.height }
              : prev
          );

          invoke("update_interactive_bounds", {
            rect: {
              x: rect.left - EAR_RADIUS,
              y: 0,
              width: rect.width + EAR_RADIUS * 2,
              height: rect.height,
            },
          }).catch(() => {});
        }
      }
      rafId = window.requestAnimationFrame(syncGeometry);
    };

    rafId = window.requestAnimationFrame(syncGeometry);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const enabledPlugins = plugins.filter((p) => p.enabled);

  const todayIsoStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
  })();

  const calendarHasUpcoming =
    google.authenticated &&
    google.events.some((e) => {
      const start = e.dateIso;
      const end = e.endDateIso || e.dateIso;
      return Boolean(
        start && todayIsoStr >= start && todayIsoStr <= end && !e.isPast
      );
    });

  const pendingNotesCount = notes.items.filter(
    (i) => i.isTodo && !i.done
  ).length;

  const containerTransition = getContainerTransition(
    appearancePrefs.animationsEnabled,
    appearancePrefs.motionPreset
  );

  const contentMotion = getContentMotionProps(
    appearancePrefs.animationsEnabled,
    appearancePrefs.motionPreset
  );

  // Calcolo silhouette vettoriale dinamica:
  // - Raccordi concavi superiori da 16px (EAR_RADIUS) a y = 0..16
  // - Discesa lineare verticale da y = 16 a y = svgH - BOTTOM_RADIUS (0px a riposo = profilo continuo a S)
  // - Angoli inferiori arrotondati da 20px (BOTTOM_RADIUS)
  const safeW = Math.max(80, liveBox.width);
  const safeH = Math.max(COLLAPSED_HEIGHT, liveBox.height);
  const svgW = safeW + EAR_RADIUS * 2;
  const svgH = safeH;
  const rightInnerX = safeW + EAR_RADIUS;
  const verticalEndY = Math.max(EAR_RADIUS, svgH - BOTTOM_RADIUS);
  const rightBottomFlatX = Math.max(
    EAR_RADIUS + BOTTOM_RADIUS,
    rightInnerX - BOTTOM_RADIUS
  );
  const leftBottomFlatX = Math.min(
    rightBottomFlatX,
    EAR_RADIUS + BOTTOM_RADIUS
  );

  const notchFillPath = [
    `M 0 0`,
    `L ${svgW} 0`,
    `A ${EAR_RADIUS} ${EAR_RADIUS} 0 0 0 ${rightInnerX} ${EAR_RADIUS}`,
    `L ${rightInnerX} ${verticalEndY}`,
    `A ${BOTTOM_RADIUS} ${BOTTOM_RADIUS} 0 0 1 ${rightBottomFlatX} ${svgH}`,
    `L ${leftBottomFlatX} ${svgH}`,
    `A ${BOTTOM_RADIUS} ${BOTTOM_RADIUS} 0 0 1 ${EAR_RADIUS} ${verticalEndY}`,
    `L ${EAR_RADIUS} ${EAR_RADIUS}`,
    `A ${EAR_RADIUS} ${EAR_RADIUS} 0 0 0 0 0`,
    `Z`,
  ].join(" ");

  // Contorno esterno aperto sul lato alto (nessun bordo a y = 0)
  const notchStrokePath = [
    `M ${svgW} 0`,
    `A ${EAR_RADIUS} ${EAR_RADIUS} 0 0 0 ${rightInnerX} ${EAR_RADIUS}`,
    `L ${rightInnerX} ${verticalEndY}`,
    `A ${BOTTOM_RADIUS} ${BOTTOM_RADIUS} 0 0 1 ${rightBottomFlatX} ${svgH - 0.5}`,
    `L ${leftBottomFlatX} ${svgH - 0.5}`,
    `A ${BOTTOM_RADIUS} ${BOTTOM_RADIUS} 0 0 1 ${EAR_RADIUS} ${verticalEndY}`,
    `L ${EAR_RADIUS} ${EAR_RADIUS}`,
    `A ${EAR_RADIUS} ${EAR_RADIUS} 0 0 0 0 0`,
  ].join(" ");

  return (
    <div
      className="relative flex h-screen w-screen items-start justify-center pt-0 m-0"
      onClick={() => {
        if (pinnedPlugin) setPinnedPlugin(null);
      }}
    >
      {/* LINGUETTA FLUIDA ANCORATA AL BORDO SUPERIORE CON PROFILO CONTINUO A S */}
      <motion.div
        ref={notchRef}
        initial={false}
        animate={{
          width: barWidth,
          height: targetHeight,
        }}
        transition={containerTransition}
        onMouseEnter={clearCloseTimer}
        onMouseLeave={scheduleCloseExpanded}
        onWheel={(e) => {
          if (activePlugin === "volume" && volume) {
            e.stopPropagation();
            const delta =
              e.deltaY < 0 ? volumePrefs.wheelStep : -volumePrefs.wheelStep;
            setVolumePercent(volume.volumePercent + delta);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          openSettings(activePlugin ?? "general");
        }}
        onClick={(e) => e.stopPropagation()}
        className="relative z-30 flex flex-col items-center overflow-visible text-zinc-900 dark:text-zinc-50"
      >
        {/* Silhouette SVG dinamica senza bordo sul lato alto */}
        <svg
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${svgW} ${svgH}`}
          style={{ left: -EAR_RADIUS, top: 0 }}
          className="pointer-events-none absolute -z-10 overflow-visible drop-shadow-[0_12px_26px_rgba(0,0,0,0.34)]"
        >
          <path
            d={notchFillPath}
            fillOpacity={Math.min(1, Math.max(0.25, appearancePrefs.barOpacity / 100))}
            className="fill-white transition-colors duration-200 dark:fill-zinc-950"
          />
          <path
            d={notchStrokePath}
            fill="none"
            strokeWidth="1.25"
            strokeOpacity={Math.min(1, Math.max(0.35, appearancePrefs.barOpacity / 100))}
            className="stroke-zinc-300/90 transition-colors duration-200 dark:stroke-white/15"
          />
        </svg>

        {/* RIGA SUPERIORE DELLE ICONE */}
        <div
          ref={iconsRowRef}
          style={{ height: COLLAPSED_HEIGHT }}
          className="flex shrink-0 items-center justify-center gap-1 px-4"
        >
          {enabledPlugins.length === 0 ? (
            <span className="px-1.5 text-[11px] font-semibold opacity-70">
              Dynamic Island
            </span>
          ) : (
            enabledPlugins.map((plugin) => {
              const isActive = activePlugin === plugin.id;
              const isPinned = pinnedPlugin === plugin.id;
              return (
                <button
                  key={plugin.id}
                  type="button"
                  title={
                    plugin.id === "battery" && battery
                      ? battery.hasBattery
                        ? `Batteria: ${battery.percent}%${
                            battery.isCharging ? " (In carica)" : ""
                          } · ${battery.powerProfileLabel}`
                        : `Alimentazione CA · ${battery.powerProfileLabel}`
                      : plugin.label
                  }
                  aria-label={plugin.label}
                  onMouseEnter={() => handleIconEnter(plugin.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openSettings(plugin.id);
                  }}
                  onWheel={(e) => {
                    if (plugin.id === "volume" && volume) {
                      e.stopPropagation();
                      const delta =
                        e.deltaY < 0
                          ? volumePrefs.wheelStep
                          : -volumePrefs.wheelStep;
                      setVolumePercent(volume.volumePercent + delta);
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPinnedPlugin((prev) =>
                      prev === plugin.id ? null : plugin.id
                    );
                  }}
                  className={`group relative flex h-7 w-7 items-center justify-center rounded-full transition-all cursor-pointer
                    ${
                      isActive
                        ? "bg-black/10 scale-105 dark:bg-white/15"
                        : "hover:bg-black/[0.06] dark:hover:bg-white/10"
                    }
                    ${
                      isPinned
                        ? "ring-1 ring-zinc-400/70 dark:ring-white/35"
                        : ""
                    }`}
                >
                  <PluginIcon
                    id={plugin.id}
                    media={media}
                    volume={volume}
                    pomodoro={pomodoro}
                    weather={weather}
                    sysmon={sysmon}
                    network={network}
                    battery={battery}
                    calendarHasUpcoming={calendarHasUpcoming}
                    isHighlighted={isActive}
                    screenshotCount={screenshots.items.length}
                    clipboardCount={clipboard.items.length}
                    pendingNotesCount={pendingNotesCount}
                  />
                </button>
              );
            })
          )}

          {/* Separatore verticale */}
          <div className="mx-0.5 h-4 w-px bg-black/15 dark:bg-white/15" />

          {/* Icona ingranaggio monocromatica che si colora al passaggio del mouse */}
          <button
            type="button"
            title="Impostazioni"
            aria-label="Impostazioni"
            onMouseEnter={() => {
              clearCloseTimer();
              setHoveredPlugin(null);
            }}
            onClick={(e) => {
              e.stopPropagation();
              openSettings("general");
            }}
            className="group flex h-7 w-7 items-center justify-center rounded-full text-zinc-900 transition-all cursor-pointer hover:bg-black/10 dark:text-white dark:hover:bg-white/15"
          >
            <svg
              className="h-4 w-4 transition-all duration-300 group-hover:rotate-45 group-hover:text-sky-500 dark:group-hover:text-sky-400"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <circle cx="12" cy="12" r="3" />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
              />
            </svg>
          </button>
        </div>

        {/* CONTENUTO DEL PLUGIN ESPANSO SINCRONIZZATO ALL'APERTURA DELLA LINGUETTA */}
        <div
          style={{
            maxHeight: Math.max(0, liveBox.height - COLLAPSED_HEIGHT),
          }}
          className="w-full overflow-hidden rounded-b-[20px]"
        >
          <AnimatePresence mode="wait">
            {activePlugin && (
              <motion.div
                key={activePlugin}
                ref={expandedInnerRef}
                initial={contentMotion.initial}
                animate={contentMotion.animate}
                exit={contentMotion.exit}
                transition={contentMotion.transition}
                className="w-full px-3.5 pb-3.5 pt-0.5"
              >
              <div className="mb-2 h-px w-full bg-black/10 dark:bg-white/10" />

              {activePlugin === "media" && (
                <MediaExpandedCard
                  media={media}
                  lyrics={lyrics}
                  livePositionMs={livePositionMs}
                  showLyrics={mediaPrefs.showLyrics}
                  onToggleLyrics={() => {
                    const next = { showLyrics: !mediaPrefs.showLyrics };
                    setMediaPrefs(next);
                    savePrefJson(MEDIA_PREFS_KEY, next);
                  }}
                  onTogglePlayPause={togglePlayPause}
                  onNext={nextTrack}
                  onPrev={prevTrack}
                  onSeekMs={seekToMs}
                />
              )}

              {activePlugin === "volume" && (
                <VolumeExpandedCard
                  volume={volume}
                  spectrum={spectrum}
                  wheelStep={volumePrefs.wheelStep}
                  onSetVolumePercent={setVolumePercent}
                  onToggleMute={toggleMute}
                />
              )}

              {activePlugin === "calendar" && (
                <CalendarExpandedCard
                  google={google}
                  prefs={calendarPrefs}
                  isSyncing={isGoogleSyncing}
                  onConnect={connectGoogle}
                  onRefresh={refreshGoogle}
                  onSaveCredentialsAndConnect={saveCredentialsAndConnect}
                  onOpenUrl={openUrl}
                />
              )}

              {activePlugin === "drive" && (
                <DriveExpandedCard
                  recentFiles={recentFiles}
                  recentPrefs={recentFilesPrefs}
                  isRefreshingRecent={isRefreshingRecentFiles}
                  onRefreshRecent={refreshRecentFiles}
                  onOpenRecentFile={openRecentLocalFile}
                  onOpenRecentLocation={openRecentLocalFileLocation}
                  google={google}
                  drivePrefs={drivePrefs}
                  isSyncingGoogle={isGoogleSyncing}
                  onConnectGoogle={connectGoogle}
                  onRefreshGoogle={refreshGoogle}
                  onOpenUrl={openUrl}
                  onOpenDriveSettings={() => openSettings("drive:google")}
                />
              )}

              {activePlugin === "screenshot" && (
                <ScreenshotExpandedCard
                  screenshots={screenshots}
                  prefs={screenshotPrefs}
                  copiedId={copiedId}
                  onCaptureNow={handleTriggerCapture}
                  onRefresh={refreshScreenshots}
                  onOpenFolder={openScreenshotsFolder}
                  onOpenFile={openScreenshotFile}
                  onCopyToClipboard={copyScreenshotToClipboard}
                />
              )}

              {activePlugin === "clipboard" && (
                <ClipboardExpandedCard
                  clipboard={clipboard}
                  prefs={clipboardPrefs}
                  feedbackId={clipboardFeedbackId}
                  onTriggerItem={handleTriggerClipboard}
                  onTogglePin={togglePinClipboardItem}
                  onDeleteItem={deleteClipboardItem}
                  onClearHistory={() => clearClipboardHistory(false)}
                />
              )}

              {activePlugin === "notes" && (
                <NotesExpandedCard
                  notes={notes}
                  prefs={notesPrefs}
                  onAddItem={addNoteItem}
                  onToggleDone={toggleNoteDone}
                  onTogglePin={toggleNotePin}
                  onDeleteItem={deleteNoteItem}
                  onClearCompleted={clearCompletedNotes}
                />
              )}

              {activePlugin === "weather" && (
                <WeatherExpandedCard
                  weather={weather}
                  prefs={weatherPrefs}
                  onRefresh={refresh}
                />
              )}

              {activePlugin === "pomodoro" && (
                <PomodoroExpandedCard
                  pomodoro={pomodoro}
                  prefs={pomodoroPrefs}
                  onToggleRunning={toggleRunning}
                  onReset={resetTimer}
                  onSwitchPhase={switchPhase}
                />
              )}

              {activePlugin === "network" && (
                <NetworkExpandedCard
                  network={network}
                  prefs={networkPrefs}
                  onResetSession={resetNetworkSession}
                />
              )}

              {activePlugin === "battery" && (
                <BatteryExpandedCard
                  battery={battery}
                  profileError={profileError}
                  onSelectProfile={selectPowerProfile}
                />
              )}

              {activePlugin === "sysmon" && (
                <SysMonExpandedCard sysmon={sysmon} />
              )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
};
