import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  AppearancePreferences,
  BatteryPreferences,
  CalendarPreferences,
  ClipboardPreferences,
  CompactIndicatorsPreferences,
  DrivePreferences,
  LiveActivityPreferences,
  MediaPreferences,
  NetworkPreferences,
  NotesPreferences,
  PluginConfig,
  PluginId,
  PomodoroPreferences,
  RecentFilesPreferences,
  ScreenshotPreferences,
  SysMonPreferences,
  VolumePreferences,
  WeatherPreferences,
  WhatsAppPreferences,
} from "../types/plugins";
import {
  APPEARANCE_PREFS_KEY,
  BATTERY_PREFS_KEY,
  CALENDAR_PREFS_KEY,
  CLIPBOARD_PREFS_KEY,
  COMPACT_INDICATORS_PREFS_KEY,
  DEFAULT_APPEARANCE_PREFS,
  DEFAULT_BATTERY_PREFS,
  DEFAULT_CALENDAR_PREFS,
  DEFAULT_CLIPBOARD_PREFS,
  DEFAULT_COMPACT_INDICATORS_PREFS,
  DEFAULT_DRIVE_PREFS,
  DEFAULT_LIVE_ACTIVITY_PREFS,
  DEFAULT_MEDIA_PREFS,
  DEFAULT_NETWORK_PREFS,
  DEFAULT_NOTES_PREFS,
  DEFAULT_POMODORO_PREFS,
  DEFAULT_RECENT_FILES_PREFS,
  DEFAULT_SCREENSHOT_PREFS,
  DEFAULT_SYSMON_PREFS,
  DEFAULT_VOLUME_PREFS,
  DEFAULT_WEATHER_PREFS,
  DRIVE_PREFS_KEY,
  LIVE_ACTIVITY_PREFS_KEY,
  loadSavedJson,
  loadSavedPlugins,
  MEDIA_PREFS_KEY,
  NETWORK_PREFS_KEY,
  NOTES_PREFS_KEY,
  POMODORO_PREFS_KEY,
  RECENT_FILES_PREFS_KEY,
  savePrefJson,
  SCREENSHOT_PREFS_KEY,
  SYSMON_PREFS_KEY,
  VOLUME_PREFS_KEY,
  WEATHER_PREFS_KEY,
  WHATSAPP_PREFS_KEY,
  DEFAULT_WHATSAPP_PREFS,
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
import { useWhatsApp } from "../hooks/useWhatsApp";
import { useGoogleWorkspace } from "../hooks/useGoogleWorkspace";
import { useRecentFiles } from "../hooks/useRecentFiles";
import { useScreenshots } from "../hooks/useScreenshots";
import { useClipboard } from "../hooks/useClipboard";
import { useNetwork } from "../hooks/useNetwork";
import { useBattery } from "../hooks/useBattery";
import { useQuickActions } from "../hooks/useQuickActions";
import { useNotes } from "../hooks/useNotes";
import { SystemSettingsPayload } from "../hooks/useSystemSettings";
import { MediaExpandedCard } from "./plugins/MediaWidget";
import { SysMonExpandedCard } from "./plugins/SysMonWidget";
import { VolumeExpandedCard } from "./plugins/VolumeWidget";
import { PomodoroExpandedCard } from "./plugins/PomodoroWidget";
import { WeatherExpandedCard } from "./plugins/WeatherWidget";
import { WhatsAppExpandedCard } from "./plugins/WhatsAppWidget";
import { CalendarExpandedCard } from "./plugins/CalendarWidget";
import { DriveExpandedCard } from "./plugins/DriveWidget";
import { ScreenshotExpandedCard } from "./plugins/ScreenshotWidget";
import { ClipboardExpandedCard } from "./plugins/ClipboardWidget";
import { NetworkExpandedCard } from "./plugins/NetworkWidget";
import { BatteryExpandedCard } from "./plugins/BatteryWidget";
import { QuickActionsExpandedCard } from "./plugins/QuickActionsWidget";
import { SpotlightExpandedCard } from "./plugins/SpotlightWidget";
import { NotesExpandedCard } from "./plugins/NotesWidget";

const COLLAPSED_HEIGHT = 36;
const ULTRA_COMPACT_HEIGHT = 24;
const EAR_RADIUS = 16;
const ULTRA_EAR_RADIUS = 12;
const BOTTOM_RADIUS = 20;
const ULTRA_BOTTOM_RADIUS = 12;

interface ActiveWorkspaceProps {
  appearancePrefs: AppearancePreferences;
  initialOpenPlugin: PluginId | null;
  onConsumedInitialPlugin: () => void;
  onEnterUltraCompact: () => void;
}

const DynamicIslandActiveWorkspace: React.FC<ActiveWorkspaceProps> = ({
  appearancePrefs,
  initialOpenPlugin,
  onConsumedInitialPlugin,
  onEnterUltraCompact,
}) => {
  const [plugins, setPlugins] = useState<PluginConfig[]>(loadSavedPlugins);
  const [hoveredPlugin, setHoveredPlugin] = useState<PluginId | null>(null);
  const [pinnedPlugin, setPinnedPlugin] = useState<PluginId | null>(null);
  const [liveActivityPlugin, setLiveActivityPlugin] = useState<PluginId | null>(
    null
  );

  const [iconsRowWidth, setIconsRowWidth] = useState<number>(460);
  const [contentHeight, setContentHeight] = useState<number>(0);
  const [liveHeight, setLiveHeight] = useState<number>(COLLAPSED_HEIGHT);

  const [liveActivityPrefs, setLiveActivityPrefs] =
    useState<LiveActivityPreferences>(() =>
      loadSavedJson(LIVE_ACTIVITY_PREFS_KEY, DEFAULT_LIVE_ACTIVITY_PREFS)
    );
  const [weatherPrefs, setWeatherPrefs] = useState<WeatherPreferences>(() =>
    loadSavedJson(WEATHER_PREFS_KEY, DEFAULT_WEATHER_PREFS)
  );
  const [calendarPrefs, setCalendarPrefs] = useState<CalendarPreferences>(() =>
    loadSavedJson(CALENDAR_PREFS_KEY, DEFAULT_CALENDAR_PREFS)
  );
  const [mediaPrefs, setMediaPrefs] = useState<MediaPreferences>(() =>
    loadSavedJson(MEDIA_PREFS_KEY, DEFAULT_MEDIA_PREFS)
  );
  const [recentFilesPrefs, setRecentFilesPrefs] =
    useState<RecentFilesPreferences>(() =>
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
  const [batteryPrefs, setBatteryPrefs] = useState<BatteryPreferences>(() =>
    loadSavedJson(BATTERY_PREFS_KEY, DEFAULT_BATTERY_PREFS)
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
  const [sysMonPrefs, setSysMonPrefs] = useState<SysMonPreferences>(() =>
    loadSavedJson(SYSMON_PREFS_KEY, DEFAULT_SYSMON_PREFS)
  );
  const [whatsappPrefs, setWhatsappPrefs] = useState<WhatsAppPreferences>(() =>
    loadSavedJson(WHATSAPP_PREFS_KEY, DEFAULT_WHATSAPP_PREFS)
  );
  const [compactPrefs, setCompactPrefs] = useState<CompactIndicatorsPreferences>(() =>
    loadSavedJson(COMPACT_INDICATORS_PREFS_KEY, DEFAULT_COMPACT_INDICATORS_PREFS)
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
  const { sysmon, cpuHistory, ramHistory, killError, terminateProcess } = useSysMon();
  const { network, dlHistory, ulHistory, resetSession: resetNetworkSession } =
    useNetwork(networkPrefs.pingHost);
  const {
    battery,
    profileError,
    brightnessError,
    selectPowerProfile,
    setBrightnessPercent,
  } = useBattery();
  const {
    quickActions,
    actionError: quickActionError,
    busyAction: quickBusyAction,
    toggleBluetooth,
    emptyRecycleBin,
    runSystemAction,
  } = useQuickActions();
  const {
    notes,
    addItem: addNoteItem,
    toggleDone: toggleNoteDone,
    togglePin: toggleNotePin,
    deleteItem: deleteNoteItem,
    clearCompleted: clearCompletedNotes,
  } = useNotes();
  const {
    volume,
    spectrum,
    setVolumePercent,
    toggleMute,
    selectOutputDevice,
    setAppVolumePercent,
    toggleAppMute,
  } = useVolume();
  const { pomodoro, toggleRunning, resetTimer, switchPhase } =
    usePomodoro(pomodoroPrefs);
  const { weather, refresh } = useWeather(weatherPrefs.city);
  const {
    whatsapp,
    isRefreshing: isRefreshingWhatsApp,
    refreshWhatsApp,
    markAsRead: markWhatsAppRead,
    markAllAsRead: markAllWhatsAppRead,
    clearAll: clearAllWhatsApp,
    openWhatsApp,
  } = useWhatsApp();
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

  const notchRef = useRef<HTMLDivElement>(null);
  const iconsRowRef = useRef<HTMLDivElement>(null);
  const expandedInnerRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const liveActivityTimerRef = useRef<number | null>(null);
  const isPointerInsideRef = useRef<boolean>(false);

  const activePlugin: PluginId | null =
    hoveredPlugin ?? pinnedPlugin ?? liveActivityPlugin;

  const clearLiveActivityTimer = useCallback(() => {
    if (liveActivityTimerRef.current !== null) {
      window.clearTimeout(liveActivityTimerRef.current);
      liveActivityTimerRef.current = null;
    }
  }, []);

  const triggerLiveActivity = useCallback(
    (pluginId: PluginId) => {
      if (!liveActivityPrefs.enabled) return;
      if (!plugins.some((p) => p.id === pluginId && p.enabled)) return;

      clearLiveActivityTimer();
      setLiveActivityPlugin(pluginId);

      const durationMs = Math.max(3, liveActivityPrefs.autoCloseSeconds) * 1000;
      liveActivityTimerRef.current = window.setTimeout(() => {
        if (!isPointerInsideRef.current) {
          setLiveActivityPlugin(null);
        }
      }, durationMs);
    },
    [
      liveActivityPrefs.enabled,
      liveActivityPrefs.autoCloseSeconds,
      plugins,
      clearLiveActivityTimer,
    ]
  );

  // Apertura automatica se invocata da scorciatoia globale mentre si usciva da Ultra-compatta
  useEffect(() => {
    if (initialOpenPlugin) {
      setPinnedPlugin(initialOpenPlugin);
      onConsumedInitialPlugin();
    }
  }, [initialOpenPlugin, onConsumedInitialPlugin]);

  // Ascolta scorciatoie da tastiera globali Win32 (Alt+V Appunti, Alt+N Note)
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen<string>("hotkey:open-plugin", (event) => {
      const target = event.payload as PluginId;
      if (target) {
        clearLiveActivityTimer();
        setLiveActivityPlugin(null);
        setPinnedPlugin((prev) => (prev === target ? null : target));
      }
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [clearLiveActivityTimer]);

  // Ricarica preferenze quando cambiano nella finestra Impostazioni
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
      setLiveActivityPrefs(
        loadSavedJson(LIVE_ACTIVITY_PREFS_KEY, DEFAULT_LIVE_ACTIVITY_PREFS)
      );
      setWeatherPrefs(loadSavedJson(WEATHER_PREFS_KEY, DEFAULT_WEATHER_PREFS));
      setCalendarPrefs(loadSavedJson(CALENDAR_PREFS_KEY, DEFAULT_CALENDAR_PREFS));
      setMediaPrefs(loadSavedJson(MEDIA_PREFS_KEY, DEFAULT_MEDIA_PREFS));
      setRecentFilesPrefs(
        loadSavedJson(RECENT_FILES_PREFS_KEY, DEFAULT_RECENT_FILES_PREFS)
      );
      setDrivePrefs(loadSavedJson(DRIVE_PREFS_KEY, DEFAULT_DRIVE_PREFS));
      setScreenshotPrefs(
        loadSavedJson(SCREENSHOT_PREFS_KEY, DEFAULT_SCREENSHOT_PREFS)
      );
      setClipboardPrefs(
        loadSavedJson(CLIPBOARD_PREFS_KEY, DEFAULT_CLIPBOARD_PREFS)
      );
      setNetworkPrefs(loadSavedJson(NETWORK_PREFS_KEY, DEFAULT_NETWORK_PREFS));
      setBatteryPrefs(loadSavedJson(BATTERY_PREFS_KEY, DEFAULT_BATTERY_PREFS));
      setNotesPrefs(loadSavedJson(NOTES_PREFS_KEY, DEFAULT_NOTES_PREFS));
      setVolumePrefs(loadSavedJson(VOLUME_PREFS_KEY, DEFAULT_VOLUME_PREFS));
      setPomodoroPrefs(loadSavedJson(POMODORO_PREFS_KEY, DEFAULT_POMODORO_PREFS));
      setSysMonPrefs(loadSavedJson(SYSMON_PREFS_KEY, DEFAULT_SYSMON_PREFS));
      setWhatsappPrefs(loadSavedJson(WHATSAPP_PREFS_KEY, DEFAULT_WHATSAPP_PREFS));
      setCompactPrefs(loadSavedJson(COMPACT_INDICATORS_PREFS_KEY, DEFAULT_COMPACT_INDICATORS_PREFS));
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

  // --- LIVE ACTIVITIES TRIGGERS ---
  // 1. Cambio brano su Media Control
  const lastTrackRef = useRef<string | null>(null);
  useEffect(() => {
    if (!media || !media.isPlaying || !media.title) return;
    const key = `${media.appId}::${media.title}::${media.artist}`;
    if (lastTrackRef.current === null) {
      lastTrackRef.current = key;
      return;
    }
    if (lastTrackRef.current !== key) {
      lastTrackRef.current = key;
      if (liveActivityPrefs.mediaTrackChange) {
        triggerLiveActivity("media");
      }
    }
  }, [
    media,
    liveActivityPrefs.mediaTrackChange,
    triggerLiveActivity,
  ]);

  // 2. Completamento ciclo Timer Pomodoro
  const prevPomodoroSessionsRef = useRef<number>(pomodoro.completedSessions);
  const prevPomodoroRunningRef = useRef<boolean>(pomodoro.isRunning);
  useEffect(() => {
    const justFinished =
      prevPomodoroRunningRef.current &&
      !pomodoro.isRunning &&
      pomodoro.secondsLeft === pomodoro.totalSeconds;
    const sessionsIncreased =
      pomodoro.completedSessions > prevPomodoroSessionsRef.current;

    prevPomodoroRunningRef.current = pomodoro.isRunning;
    prevPomodoroSessionsRef.current = pomodoro.completedSessions;

    if ((justFinished || sessionsIncreased) && liveActivityPrefs.pomodoroComplete) {
      triggerLiveActivity("pomodoro");
    }
  }, [
    pomodoro.isRunning,
    pomodoro.secondsLeft,
    pomodoro.totalSeconds,
    pomodoro.completedSessions,
    liveActivityPrefs.pomodoroComplete,
    triggerLiveActivity,
  ]);

  // 3. Riunione/Evento Google Calendar imminente (entro 2 minuti)
  const alertedEventsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!google.authenticated || !liveActivityPrefs.calendarAlert) return;
    for (const ev of google.events) {
      if (
        !ev.isPast &&
        !ev.isAllDay &&
        ev.startsInMinutes !== null &&
        ev.startsInMinutes >= 0 &&
        ev.startsInMinutes <= 2 &&
        !alertedEventsRef.current.has(ev.id)
      ) {
        alertedEventsRef.current.add(ev.id);
        triggerLiveActivity("calendar");
        break;
      }
    }
  }, [
    google.authenticated,
    google.events,
    liveActivityPrefs.calendarAlert,
    triggerLiveActivity,
  ]);

  // 4. Nuovi messaggi WhatsApp in arrivo
  const prevWhatsAppUnreadRef = useRef<number | null>(null);
  useEffect(() => {
    if (prevWhatsAppUnreadRef.current === null) {
      prevWhatsAppUnreadRef.current = whatsapp.unreadCount;
      return;
    }
    const increased = whatsapp.unreadCount > prevWhatsAppUnreadRef.current;
    prevWhatsAppUnreadRef.current = whatsapp.unreadCount;
    if (increased && liveActivityPrefs.whatsappAlert) {
      triggerLiveActivity("whatsapp");
    }
  }, [whatsapp.unreadCount, liveActivityPrefs.whatsappAlert, triggerLiveActivity]);

  // 5. Batteria scarica sotto la soglia configurata
  const lowBatteryAlertedRef = useRef<boolean>(false);
  useEffect(() => {
    if (!battery || !battery.hasBattery) return;
    if (battery.isCharging || battery.isPluggedIn) {
      lowBatteryAlertedRef.current = false;
      return;
    }
    if (
      battery.percent <= batteryPrefs.lowBatteryThreshold &&
      !lowBatteryAlertedRef.current &&
      liveActivityPrefs.batteryLow
    ) {
      lowBatteryAlertedRef.current = true;
      triggerLiveActivity("battery");
    }
  }, [
    battery,
    batteryPrefs.lowBatteryThreshold,
    liveActivityPrefs.batteryLow,
    triggerLiveActivity,
  ]);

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
      setLiveActivityPlugin(null);
    }, 180);
  };

  const handleIconEnter = (id: PluginId) => {
    clearCloseTimer();
    clearLiveActivityTimer();
    setLiveActivityPlugin(null);
    setHoveredPlugin(id);
  };

  const openSettings = (section = "general") => {
    clearCloseTimer();
    clearLiveActivityTimer();
    setHoveredPlugin(null);
    setPinnedPlugin(null);
    setLiveActivityPlugin(null);
    invoke("open_settings_window", { section }).catch(console.error);
  };

  const handleTriggerCapture = () => {
    clearCloseTimer();
    setHoveredPlugin(null);
    setPinnedPlugin(null);
    setLiveActivityPlugin(null);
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
      setLiveActivityPlugin(null);
    }
  };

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
    if (activePlugin === "whatsapp") {
      refreshWhatsApp();
    }
  }, [
    activePlugin,
    google.authenticated,
    refreshGoogle,
    refreshRecentFiles,
    refreshWhatsApp,
  ]);

  const enabledPlugins = plugins.filter((p) => p.enabled);

  // Calcola una larghezza fissa unica basata sulla linguetta più larga tra i plugin abilitati
  // (e sulla riga icone), così chiusa e aperta hanno sempre la stessa identica larghezza senza artefatti
  const maxEnabledTabWidth = enabledPlugins.reduce((maxW, p) => {
    switch (p.id) {
      case "drive":
        return Math.max(maxW, 488);
      case "calendar":
        return Math.max(maxW, 472);
      case "weather":
        return Math.max(maxW, 468);
      case "media":
        return Math.max(maxW, mediaPrefs.showLyrics ? 444 : 340);
      case "whatsapp":
        return Math.max(maxW, 436);
      case "spotlight":
        return Math.max(maxW, 476);
      default:
        return Math.max(maxW, 340);
    }
  }, 340);

  const compactStripReserve = compactPrefs.enabled ? 225 : 0;
  const fixedBarWidth = Math.max(
    96,
    iconsRowWidth,
    maxEnabledTabWidth,
    380 + compactStripReserve
  );
  const targetHeight =
    activePlugin && contentHeight > 0
      ? COLLAPSED_HEIGHT + contentHeight
      : COLLAPSED_HEIGHT;

  useEffect(() => {
    let rafId = 0;

    const syncGeometry = () => {
      if (notchRef.current) {
        const rect = notchRef.current.getBoundingClientRect();
        if (rect.height > 0) {
          setLiveHeight((prev) =>
            Math.abs(prev - rect.height) > 0.25 ? rect.height : prev
          );

          invoke("update_interactive_bounds", {
            rect: {
              x: rect.left - EAR_RADIUS,
              y: 0,
              width: fixedBarWidth + EAR_RADIUS * 2,
              height: rect.height,
            },
          }).catch(() => {});
        }
      }
      rafId = window.requestAnimationFrame(syncGeometry);
    };

    rafId = window.requestAnimationFrame(syncGeometry);
    return () => window.cancelAnimationFrame(rafId);
  }, [fixedBarWidth]);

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

  const safeW = Math.max(80, fixedBarWidth);
  const safeH = Math.max(COLLAPSED_HEIGHT, liveHeight);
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
        if (liveActivityPlugin) setLiveActivityPlugin(null);
      }}
    >
      <motion.div
        ref={notchRef}
        initial={false}
        style={{ width: fixedBarWidth }}
        animate={{
          height: targetHeight,
        }}
        transition={containerTransition}
        onMouseEnter={() => {
          isPointerInsideRef.current = true;
          clearCloseTimer();
        }}
        onMouseLeave={() => {
          isPointerInsideRef.current = false;
          scheduleCloseExpanded();
        }}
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
        <svg
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${svgW} ${svgH}`}
          style={{ left: -EAR_RADIUS, top: 0 }}
          className="pointer-events-none absolute -z-10 overflow-visible drop-shadow-[0_12px_26px_rgba(0,0,0,0.34)]"
        >
          <path
            d={notchFillPath}
            fillOpacity={Math.min(
              1,
              Math.max(0.25, appearancePrefs.barOpacity / 100)
            )}
            className="fill-white transition-colors duration-200 dark:fill-zinc-950"
          />
          <path
            d={notchStrokePath}
            fill="none"
            strokeWidth="1.25"
            strokeOpacity={Math.min(
              1,
              Math.max(0.35, appearancePrefs.barOpacity / 100)
            )}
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
                    clearLiveActivityTimer();
                    setLiveActivityPlugin(null);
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
                    whatsappUnreadCount={whatsapp.unreadCount}
                  />
                </button>
              );
            })
          )}

          {/* INDICATORI COMPATTI NELLA BARRA A RIPOSO (Copertina/Brano, Countdown Pomodoro, Meteo) */}
          {compactPrefs.enabled && (
            <>
              <div className="mx-0.5 h-4 w-px bg-black/15 dark:bg-white/15" />
              <div className="flex items-center gap-1.5 px-1 text-[10.5px]">
                {/* 1. Piccola copertina e titolo brano in riproduzione */}
                {compactPrefs.showMedia && (
                  <button
                    type="button"
                    onMouseEnter={() => handleIconEnter("media")}
                    onClick={(e) => {
                      e.stopPropagation();
                      setPinnedPlugin((prev) =>
                        prev === "media" ? null : "media"
                      );
                    }}
                    title={
                      media
                        ? `${media.title}${media.artist ? ` · ${media.artist}` : ""}`
                        : "Nessun brano in riproduzione"
                    }
                    className="flex h-6 w-[108px] items-center gap-1.5 rounded-full bg-black/[0.045] px-1.5 text-left transition hover:bg-black/10 dark:bg-white/[0.06] dark:hover:bg-white/12 cursor-pointer"
                  >
                    {media?.thumbnail ? (
                      <img
                        src={media.thumbnail}
                        alt=""
                        className="h-4 w-4 shrink-0 rounded-[5px] object-cover ring-1 ring-black/10 dark:ring-white/15"
                      />
                    ) : (
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          media?.isPlaying
                            ? "animate-pulse bg-emerald-400"
                            : "bg-zinc-400/60"
                        }`}
                      />
                    )}
                    <span className="truncate font-semibold leading-none">
                      {media ? media.title : "In pausa"}
                    </span>
                  </button>
                )}

                {/* 2. Countdown Pomodoro attivo */}
                {compactPrefs.showPomodoro && pomodoro.isRunning && (
                  <button
                    type="button"
                    onMouseEnter={() => handleIconEnter("pomodoro")}
                    onClick={(e) => {
                      e.stopPropagation();
                      setPinnedPlugin((prev) =>
                        prev === "pomodoro" ? null : "pomodoro"
                      );
                    }}
                    title="Timer Pomodoro attivo"
                    className="flex h-6 items-center gap-1 rounded-full bg-rose-500/15 px-2 font-bold tabular-nums text-rose-600 transition hover:bg-rose-500/25 dark:text-rose-300 cursor-pointer"
                  >
                    <span className="h-1.5 w-1.5 animate-ping rounded-full bg-rose-500" />
                    <span>
                      {String(Math.floor(pomodoro.secondsLeft / 60)).padStart(
                        2,
                        "0"
                      )}
                      :{String(pomodoro.secondsLeft % 60).padStart(2, "0")}
                    </span>
                  </button>
                )}

                {/* 3. Piccola icona meteo e temperatura */}
                {compactPrefs.showWeather && (
                  <button
                    type="button"
                    onMouseEnter={() => handleIconEnter("weather")}
                    onClick={(e) => {
                      e.stopPropagation();
                      setPinnedPlugin((prev) =>
                        prev === "weather" ? null : "weather"
                      );
                    }}
                    title={
                      weather
                        ? `${weather.city}: ${weather.conditionLabel}`
                        : "Meteo locale"
                    }
                    className="flex h-6 items-center gap-1 rounded-full bg-black/[0.045] px-2 font-bold tabular-nums transition hover:bg-black/10 dark:bg-white/[0.06] dark:hover:bg-white/12 cursor-pointer"
                  >
                    <PluginIcon
                      id="weather"
                      media={media}
                      volume={volume}
                      pomodoro={pomodoro}
                      weather={weather}
                      sysmon={sysmon}
                      network={network}
                      battery={battery}
                      calendarHasUpcoming={calendarHasUpcoming}
                    />
                    <span>
                      {weather
                        ? `${Math.round(
                            weatherPrefs.unit === "F"
                              ? (weather.tempC * 9) / 5 + 32
                              : weather.tempC
                          )}°`
                        : "--°"}
                    </span>
                  </button>
                )}
              </div>
            </>
          )}

          {/* Separatore verticale */}
          <div className="mx-0.5 h-4 w-px bg-black/15 dark:bg-white/15" />

          {/* Icona Modalità riposo Ultra-compatta (spegne i widget per risparmiare memoria) */}
          <button
            type="button"
            title="Modalità riposo Ultra-compatta (spegne i widget)"
            aria-label="Modalità Ultra-compatta"
            onMouseEnter={() => {
              clearCloseTimer();
              setHoveredPlugin(null);
            }}
            onClick={(e) => {
              e.stopPropagation();
              clearCloseTimer();
              clearLiveActivityTimer();
              setHoveredPlugin(null);
              setPinnedPlugin(null);
              setLiveActivityPlugin(null);
              onEnterUltraCompact();
            }}
            className="group flex h-7 w-7 items-center justify-center rounded-full text-zinc-900 transition-all cursor-pointer hover:bg-black/10 dark:text-white dark:hover:bg-white/15"
          >
            <svg
              className="h-4 w-4 transition-colors duration-200 group-hover:text-indigo-500 dark:group-hover:text-indigo-400"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"
              />
            </svg>
          </button>

          {/* Icona ingranaggio Impostazioni */}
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
            maxHeight: Math.max(0, liveHeight - COLLAPSED_HEIGHT),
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

                {activePlugin === "spotlight" && (
                  <SpotlightExpandedCard
                    clipboard={clipboard}
                    notes={notes}
                    recentFiles={recentFiles}
                    google={google}
                    drivePrefs={drivePrefs}
                    whatsapp={whatsapp}
                    onTriggerClipboard={handleTriggerClipboard}
                    onToggleNoteDone={toggleNoteDone}
                    onOpenRecentFile={openRecentLocalFile}
                    onOpenUrl={openUrl}
                    onOpenWhatsApp={(msgId) => {
                      clearCloseTimer();
                      setHoveredPlugin(null);
                      setPinnedPlugin(null);
                      setLiveActivityPlugin(null);
                      openWhatsApp(msgId);
                    }}
                    onRunSystemAction={runSystemAction}
                    onCaptureScreenshot={handleTriggerCapture}
                    onOpenSettings={openSettings}
                    onCloseSpotlight={() => {
                      clearCloseTimer();
                      setHoveredPlugin(null);
                      setPinnedPlugin(null);
                      setLiveActivityPlugin(null);
                    }}
                  />
                )}

                {activePlugin === "volume" && (
                  <VolumeExpandedCard
                    volume={volume}
                    spectrum={spectrum}
                    wheelStep={volumePrefs.wheelStep}
                    onSetVolumePercent={setVolumePercent}
                    onToggleMute={toggleMute}
                    onSelectOutputDevice={selectOutputDevice}
                    onSetAppVolumePercent={setAppVolumePercent}
                    onToggleAppMute={toggleAppMute}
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
                    dlHistory={dlHistory}
                    ulHistory={ulHistory}
                    prefs={networkPrefs}
                    onResetSession={resetNetworkSession}
                  />
                )}

                {activePlugin === "battery" && (
                  <BatteryExpandedCard
                    battery={battery}
                    profileError={profileError}
                    brightnessError={brightnessError}
                    onSelectProfile={selectPowerProfile}
                    onSetBrightness={setBrightnessPercent}
                  />
                )}

                {activePlugin === "sysmon" && (
                  <SysMonExpandedCard
                    sysmon={sysmon}
                    cpuHistory={cpuHistory}
                    ramHistory={ramHistory}
                  />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
};

// Pillola minimale quando la Modalità riposo "Ultra-compatta" è attiva (tutti i widget spenti)
const UltraCompactPill: React.FC<{
  appearancePrefs: AppearancePreferences;
  onExitUltraCompact: () => void;
}> = ({ appearancePrefs, onExitUltraCompact }) => {
  const pillRef = useRef<HTMLDivElement>(null);
  const pillW = 74;
  const pillH = ULTRA_COMPACT_HEIGHT;
  const ear = ULTRA_EAR_RADIUS;
  const bot = ULTRA_BOTTOM_RADIUS;
  const svgW = pillW + ear * 2;
  const rightIn = pillW + ear;
  const vEnd = Math.max(ear, pillH - bot);
  const rBot = rightIn - bot;
  const lBot = ear + bot;

  const fillD = `M 0 0 L ${svgW} 0 A ${ear} ${ear} 0 0 0 ${rightIn} ${ear} L ${rightIn} ${vEnd} A ${bot} ${bot} 0 0 1 ${rBot} ${pillH} L ${lBot} ${pillH} A ${bot} ${bot} 0 0 1 ${ear} ${vEnd} L ${ear} ${ear} A ${ear} ${ear} 0 0 0 0 0 Z`;
  const strokeD = `M ${svgW} 0 A ${ear} ${ear} 0 0 0 ${rightIn} ${ear} L ${rightIn} ${vEnd} A ${bot} ${bot} 0 0 1 ${rBot} ${pillH - 0.5} L ${lBot} ${pillH - 0.5} A ${bot} ${bot} 0 0 1 ${ear} ${vEnd} L ${ear} ${ear} A ${ear} ${ear} 0 0 0 0 0`;

  useEffect(() => {
    const syncBounds = () => {
      if (!pillRef.current) return;
      const rect = pillRef.current.getBoundingClientRect();
      if (rect.width > 0) {
        invoke("update_interactive_bounds", {
          rect: {
            x: rect.left - ear,
            y: 0,
            width: rect.width + ear * 2,
            height: rect.height,
          },
        }).catch(() => {});
      }
    };
    syncBounds();
    const timer = window.setInterval(syncBounds, 250);
    return () => window.clearInterval(timer);
  }, [ear]);

  return (
    <div className="relative flex h-screen w-screen items-start justify-center pt-0 m-0">
      <div
        ref={pillRef}
        onClick={onExitUltraCompact}
        onContextMenu={(e) => {
          e.preventDefault();
          invoke("open_settings_window", { section: "general" }).catch(
            console.error
          );
        }}
        title="Modalità Ultra-compatta attiva (widget spenti) · Clicca per riattivare la barra"
        style={{ width: pillW, height: pillH }}
        className="group relative z-30 flex items-center justify-center gap-2 text-zinc-900 cursor-pointer dark:text-zinc-50"
      >
        <svg
          width={svgW}
          height={pillH}
          viewBox={`0 0 ${svgW} ${pillH}`}
          style={{ left: -ear, top: 0 }}
          className="pointer-events-none absolute -z-10 overflow-visible drop-shadow-[0_8px_18px_rgba(0,0,0,0.3)]"
        >
          <path
            d={fillD}
            fillOpacity={Math.min(
              1,
              Math.max(0.25, appearancePrefs.barOpacity / 100)
            )}
            className="fill-white transition-colors duration-200 dark:fill-zinc-950"
          />
          <path
            d={strokeD}
            fill="none"
            strokeWidth="1.25"
            strokeOpacity={Math.min(
              1,
              Math.max(0.35, appearancePrefs.barOpacity / 100)
            )}
            className="stroke-zinc-300/90 transition-colors duration-200 dark:stroke-white/15"
          />
        </svg>

        <span className="h-1.5 w-1.5 rounded-full bg-zinc-400 transition-colors group-hover:bg-sky-500 dark:bg-zinc-500 dark:group-hover:bg-sky-400" />
        <svg
          className="h-3.5 w-3.5 text-zinc-700 transition-transform duration-200 group-hover:scale-110 group-hover:text-sky-500 dark:text-zinc-300 dark:group-hover:text-sky-400"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"
          />
        </svg>
      </div>
    </div>
  );
};

export const DynamicIsland: React.FC = () => {
  const [ultraCompact, setUltraCompact] = useState<boolean>(false);
  const [pendingPluginAfterWake, setPendingPluginAfterWake] =
    useState<PluginId | null>(null);
  const [appearancePrefs, setAppearancePrefs] = useState<AppearancePreferences>(
    () => loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS)
  );

  // Sincronizza stato Ultra-compatta con backend Rust (avvio in Ultra-compatta e toggle dal menu)
  useEffect(() => {
    let unlistenUltra: (() => void) | undefined;
    let unlistenHotkeyToggle: (() => void) | undefined;
    let unlistenHotkeyPlugin: (() => void) | undefined;

    invoke<SystemSettingsPayload>("get_system_settings")
      .then((sys) => {
        setUltraCompact(sys.ultraCompactActive);
      })
      .catch(console.error);

    listen<boolean>("system:ultra-compact", (event) => {
      setUltraCompact(Boolean(event.payload));
    }).then((fn) => {
      unlistenUltra = fn;
    });

    listen("hotkey:toggle-ultra-compact", () => {
      setUltraCompact((prev) => {
        const next = !prev;
        invoke("set_ultra_compact_mode", { enabled: next }).catch(console.error);
        return next;
      });
    }).then((fn) => {
      unlistenHotkeyToggle = fn;
    });

    listen<string>("hotkey:open-plugin", (event) => {
      const target = event.payload as PluginId;
      if (!target) return;
      setUltraCompact((wasUltra) => {
        if (wasUltra) {
          setPendingPluginAfterWake(target);
          invoke("set_ultra_compact_mode", { enabled: false }).catch(
            console.error
          );
          return false;
        }
        return false;
      });
    }).then((fn) => {
      unlistenHotkeyPlugin = fn;
    });

    return () => {
      if (unlistenUltra) unlistenUltra();
      if (unlistenHotkeyToggle) unlistenHotkeyToggle();
      if (unlistenHotkeyPlugin) unlistenHotkeyPlugin();
    };
  }, []);

  useEffect(() => {
    const reloadAppearance = () => {
      setAppearancePrefs(
        loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS)
      );
    };
    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", reloadAppearance).then((fn) => {
      unlisten = fn;
    });
    window.addEventListener("storage", reloadAppearance);
    return () => {
      if (unlisten) unlisten();
      window.removeEventListener("storage", reloadAppearance);
    };
  }, []);

  const handleEnterUltraCompact = useCallback(() => {
    setUltraCompact(true);
    invoke("set_ultra_compact_mode", { enabled: true }).catch(console.error);
  }, []);

  const handleExitUltraCompact = useCallback(() => {
    setUltraCompact(false);
    invoke("set_ultra_compact_mode", { enabled: false }).catch(console.error);
  }, []);

  const handleConsumedInitialPlugin = useCallback(() => {
    setPendingPluginAfterWake(null);
  }, []);

  if (ultraCompact) {
    return (
      <UltraCompactPill
        appearancePrefs={appearancePrefs}
        onExitUltraCompact={handleExitUltraCompact}
      />
    );
  }

  return (
    <DynamicIslandActiveWorkspace
      appearancePrefs={appearancePrefs}
      initialOpenPlugin={pendingPluginAfterWake}
      onConsumedInitialPlugin={handleConsumedInitialPlugin}
      onEnterUltraCompact={handleEnterUltraCompact}
    />
  );
};
