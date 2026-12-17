import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  AppearancePreferences,
  BatteryPreferences,
  CalendarPreferences,
  ClipboardPreferences,
  CompactIndicatorsPreferences,
  DrivePreferences,
  DropShelfPreferences,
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
  DEFAULT_DROPSHELF_PREFS,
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
  DROPSHELF_PREFS_KEY,
  LIVE_ACTIVITY_PREFS_KEY,
  loadSavedJson,
  loadSavedPlugins,
  MEDIA_PREFS_KEY,
  NETWORK_PREFS_KEY,
  NOTES_PREFS_KEY,
  POMODORO_PREFS_KEY,
  RECENT_FILES_PREFS_KEY,
  savePluginsList,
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
import { getAccentMeta, resolveSurfaceVisuals } from "../utils/themeSkins";
import { PluginIcon } from "./PluginIcon";
import { useSmtcMedia } from "../hooks/useSmtcMedia";
import { useSysMon } from "../hooks/useSysMon";
import { useVolume } from "../hooks/useVolume";
import { usePomodoro } from "../hooks/usePomodoro";
import { useWeather } from "../hooks/useWeather";
import { useMeetings } from "../hooks/useMeetings";
import { useWhatsApp } from "../hooks/useWhatsApp";
import { useGoogleWorkspace } from "../hooks/useGoogleWorkspace";
import { useRecentFiles } from "../hooks/useRecentFiles";
import { useDropShelf } from "../hooks/useDropShelf";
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
import { MeetingsExpandedCard } from "./plugins/MeetingsWidget";
import { WhatsAppExpandedCard } from "./plugins/WhatsAppWidget";
import { CalendarExpandedCard } from "./plugins/CalendarWidget";
import { DriveExpandedCard } from "./plugins/DriveWidget";
import { DropShelfExpandedCard } from "./plugins/DropShelfWidget";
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
  const [detachedPluginIds, setDetachedPluginIds] = useState<PluginId[]>([]);
  const [draggingPluginId, setDraggingPluginId] = useState<PluginId | null>(
    null
  );
  const [dragMode, setDragMode] = useState<"none" | "reorder" | "detach">(
    "none"
  );
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [dockDropIndicator, setDockDropIndicator] = useState<{
    pluginId: PluginId;
    insertIndex: number;
  } | null>(null);
  const [recentlyDockedId, setRecentlyDockedId] = useState<PluginId | null>(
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
  const [dropShelfPrefs, setDropShelfPrefs] = useState<DropShelfPreferences>(() =>
    loadSavedJson(DROPSHELF_PREFS_KEY, DEFAULT_DROPSHELF_PREFS)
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
    retryLyrics,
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
    refreshQuickActions,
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
    meetings,
    refreshMeetings,
    toggleMicMute,
    setMicVolume,
    launchPlatform: launchMeetingPlatform,
  } = useMeetings();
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
    createCalendarEvent,
    openUrl,
  } = useGoogleWorkspace();
  const {
    recentFiles,
    isRefreshing: isRefreshingRecentFiles,
    refreshRecentFiles,
    openFile: openRecentLocalFile,
    openFileLocation: openRecentLocalFileLocation,
  } = useRecentFiles();
  const handleDropDragEnterBar = useCallback(() => {
    if (dropShelfPrefs.autoOpenOnDrag) {
      setHoveredPlugin("dropshelf");
    }
  }, [dropShelfPrefs.autoOpenOnDrag]);
  const handleDropFilesDropped = useCallback(() => {
    setPinnedPlugin("dropshelf");
    setHoveredPlugin("dropshelf");
  }, []);
  const {
    shelf: dropShelf,
    isDragOverBar,
    isBusy: isDropShelfBusy,
    feedbackMsg: dropShelfFeedback,
    errorMsg: dropShelfError,
    pickFiles: pickFilesForDropShelf,
    removeItem: removeDropShelfItem,
    clearShelf: clearDropShelf,
    openItem: openDropShelfItem,
    revealItem: revealDropShelfItem,
    copyFilesToClipboard: copyDropShelfToClipboard,
    createZipArchive: createDropShelfZip,
  } = useDropShelf({
    onDragEnterBar: handleDropDragEnterBar,
    onFilesDropped: handleDropFilesDropped,
  });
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
  const [expandedInnerEl, setExpandedInnerEl] = useState<HTMLDivElement | null>(
    null
  );
  const closeTimerRef = useRef<number | null>(null);
  const liveActivityTimerRef = useRef<number | null>(null);
  const isPointerInsideRef = useRef<boolean>(false);
  const iconButtonRefs = useRef<Partial<Record<PluginId, HTMLButtonElement | null>>>({});
  const pluginsRef = useRef<PluginConfig[]>(plugins);
  pluginsRef.current = plugins;
  const dragSessionRef = useRef<{
    id: PluginId;
    startX: number;
    startY: number;
    activated: boolean;
    mode: "none" | "reorder" | "detach";
    didReorder: boolean;
  } | null>(null);
  const dragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const suppressClickRef = useRef<boolean>(false);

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
      setDropShelfPrefs(loadSavedJson(DROPSHELF_PREFS_KEY, DEFAULT_DROPSHELF_PREFS));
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
    if (dragSessionRef.current?.activated) return;
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setHoveredPlugin(null);
      setLiveActivityPlugin(null);
    }, 180);
  };

  const handleIconEnter = (id: PluginId) => {
    if (dragSessionRef.current?.activated) return;
    clearCloseTimer();
    clearLiveActivityTimer();
    setLiveActivityPlugin(null);
    setPinnedPlugin((prev) => (prev && prev !== id ? null : prev));
    setHoveredPlugin(id);
  };

  // Sincronizza stato dei widget staccati sul desktop e il riposizionamento tramite trascinamento sulla barra
  useEffect(() => {
    let unlistenDetached: (() => void) | undefined;
    let unlistenDocked: (() => void) | undefined;
    let unlistenDockHover: (() => void) | undefined;

    invoke<PluginId[]>("get_detached_widgets")
      .then((ids) => setDetachedPluginIds(ids ?? []))
      .catch(() => {});

    listen<string>("widget:detached", (event) => {
      const pid = event.payload as PluginId;
      if (!pid) return;
      setDetachedPluginIds((prev) => (prev.includes(pid) ? prev : [...prev, pid]));
      setHoveredPlugin((prev) => (prev === pid ? null : prev));
      setPinnedPlugin((prev) => (prev === pid ? null : prev));
    }).then((fn) => {
      unlistenDetached = fn;
    });

    listen<{ pluginId: string; relX: number; active: boolean }>(
      "widget:dock-hover",
      (event) => {
        const { pluginId, relX, active } = event.payload;
        if (!active) {
          setDockDropIndicator(null);
          return;
        }
        const pid = pluginId as PluginId;
        const visibleList = pluginsRef.current.filter((p) => p.enabled);
        let insertIdx = visibleList.length;
        for (let i = 0; i < visibleList.length; i++) {
          const el = iconButtonRefs.current[visibleList[i].id];
          if (!el) continue;
          const rect = el.getBoundingClientRect();
          const midX = rect.left + rect.width / 2;
          if (relX < midX) {
            insertIdx = i;
            break;
          }
        }
        setDockDropIndicator({ pluginId: pid, insertIndex: insertIdx });
      }
    ).then((fn) => {
      unlistenDockHover = fn;
    });

    listen<{ pluginId: string; relX: number | null }>(
      "widget:docked",
      (event) => {
        const pid = event.payload.pluginId as PluginId;
        const relX = event.payload.relX;
        if (!pid) return;

        setDockDropIndicator(null);
        setDetachedPluginIds((prev) => prev.filter((id) => id !== pid));

        if (relX !== null && relX !== undefined) {
          const currentAll = pluginsRef.current.map((p) =>
            p.id === pid ? { ...p, enabled: true } : p
          );
          const visibleOthers = currentAll.filter(
            (p) => p.enabled && p.id !== pid
          );
          let targetVisibleIdx = visibleOthers.length;
          for (let i = 0; i < visibleOthers.length; i++) {
            const el = iconButtonRefs.current[visibleOthers[i].id];
            if (!el) continue;
            const rect = el.getBoundingClientRect();
            const midX = rect.left + rect.width / 2;
            if (relX < midX) {
              targetVisibleIdx = i;
              break;
            }
          }

          const withoutDragged = currentAll.filter((p) => p.id !== pid);
          const draggedItem = currentAll.find((p) => p.id === pid);
          if (draggedItem) {
            let finalFullIdx = withoutDragged.length;
            if (targetVisibleIdx < visibleOthers.length) {
              const anchorId = visibleOthers[targetVisibleIdx].id;
              const anchorFullIdx = withoutDragged.findIndex(
                (p) => p.id === anchorId
              );
              if (anchorFullIdx !== -1) {
                finalFullIdx = anchorFullIdx;
              }
            }
            withoutDragged.splice(finalFullIdx, 0, draggedItem);
            pluginsRef.current = withoutDragged;
            setPlugins(withoutDragged);
            savePluginsList(withoutDragged);
          }
        } else {
          const ensured = pluginsRef.current.map((p) =>
            p.id === pid ? { ...p, enabled: true } : p
          );
          pluginsRef.current = ensured;
          setPlugins(ensured);
          savePluginsList(ensured);
        }

        setRecentlyDockedId(pid);
        window.setTimeout(() => {
          setRecentlyDockedId((prev) => (prev === pid ? null : prev));
        }, 900);
      }
    ).then((fn) => {
      unlistenDocked = fn;
    });

    return () => {
      if (unlistenDetached) unlistenDetached();
      if (unlistenDocked) unlistenDocked();
      if (unlistenDockHover) unlistenDockHover();
    };
  }, []);

  const detachPluginToDesktop = useCallback((id: PluginId) => {
    clearCloseTimer();
    clearLiveActivityTimer();
    setLiveActivityPlugin(null);
    setHoveredPlugin(null);
    setPinnedPlugin(null);
    setDetachedPluginIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    invoke<PluginId[]>("detach_widget_to_desktop", { pluginId: id })
      .then((ids) => {
        if (Array.isArray(ids)) setDetachedPluginIds(ids);
      })
      .catch(console.error);
  }, [clearLiveActivityTimer]);

  // Trascinamento orizzontale per riordinare nella barra + trascinamento verso il basso per staccare sul desktop
  useEffect(() => {
    const handleWindowPointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;

      if (e.buttons === 0) {
        dragSessionRef.current = null;
        dragOffsetRef.current = { x: 0, y: 0 };
        setDraggingPluginId(null);
        setDragMode("none");
        setDragOffset({ x: 0, y: 0 });
        return;
      }

      const deltaX = e.clientX - session.startX;
      const deltaY = e.clientY - session.startY;

      if (!session.activated) {
        if (Math.hypot(deltaX, deltaY) < 6) return;
        session.activated = true;
        session.mode =
          deltaY > 16 && deltaY > Math.abs(deltaX) ? "detach" : "reorder";
        clearCloseTimer();
        clearLiveActivityTimer();
        setLiveActivityPlugin(null);
        setHoveredPlugin(null);
        setDraggingPluginId(session.id);
        setDragMode(session.mode);
      }

      // Passaggio dinamico a modalità distacco se l'utente trascina verso il basso fuori dalla barra
      if (session.mode === "reorder" && deltaY > 38) {
        session.mode = "detach";
        setDragMode("detach");
      } else if (session.mode === "detach" && deltaY <= 20) {
        session.mode = "reorder";
        setDragMode("reorder");
      }

      if (session.mode === "detach") {
        const nextOff = {
          x: Math.max(-180, Math.min(180, deltaX)),
          y: Math.max(0, Math.min(130, deltaY)),
        };
        dragOffsetRef.current = nextOff;
        setDragOffset(nextOff);
        return;
      }

      const currentPlugins = pluginsRef.current;
      const enabledList = currentPlugins.filter(
        (p) => p.enabled && !detachedPluginIds.includes(p.id)
      );
      const fromEnabledIdx = enabledList.findIndex((p) => p.id === session.id);
      if (fromEnabledIdx === -1) return;

      const draggedEl = iconButtonRefs.current[session.id];
      const baseCenterX = draggedEl
        ? draggedEl.getBoundingClientRect().left +
          draggedEl.getBoundingClientRect().width / 2 -
          dragOffsetRef.current.x
        : session.startX;

      let targetEnabledIdx = fromEnabledIdx;
      for (let i = 0; i < enabledList.length; i++) {
        if (i === fromEnabledIdx) continue;
        const candidate = enabledList[i];
        const el = iconButtonRefs.current[candidate.id];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const midX = rect.left + rect.width / 2;
        if (i < fromEnabledIdx && e.clientX < midX) {
          targetEnabledIdx = i;
          break;
        }
        if (i > fromEnabledIdx && e.clientX > midX) {
          targetEnabledIdx = i;
        }
      }

      if (targetEnabledIdx !== fromEnabledIdx) {
        const targetPluginId = enabledList[targetEnabledIdx].id;
        const fullFromIdx = currentPlugins.findIndex((p) => p.id === session.id);
        const fullToIdx = currentPlugins.findIndex((p) => p.id === targetPluginId);
        if (fullFromIdx !== -1 && fullToIdx !== -1) {
          const next = [...currentPlugins];
          const [moved] = next.splice(fullFromIdx, 1);
          next.splice(fullToIdx, 0, moved);
          pluginsRef.current = next;
          session.didReorder = true;
          setPlugins(next);

          const targetEl = iconButtonRefs.current[targetPluginId];
          if (targetEl) {
            const tRect = targetEl.getBoundingClientRect();
            const newSlotCenter = tRect.left + tRect.width / 2;
            const updatedOff = { x: e.clientX - newSlotCenter, y: 0 };
            dragOffsetRef.current = updatedOff;
            setDragOffset(updatedOff);
            return;
          }
        }
      }

      const clampedOff = {
        x: Math.max(-160, Math.min(160, e.clientX - baseCenterX)),
        y: 0,
      };
      dragOffsetRef.current = clampedOff;
      setDragOffset(clampedOff);
    };

    const handleWindowPointerUp = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;

      const finalDeltaY = e.clientY - session.startY;
      const shouldDetach =
        session.activated &&
        (session.mode === "detach" || finalDeltaY > 38);

      if (session.activated) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 60);

        if (shouldDetach) {
          if (session.didReorder) {
            savePluginsList(pluginsRef.current);
          }
          detachPluginToDesktop(session.id);
        } else if (session.didReorder) {
          savePluginsList(pluginsRef.current);
        }
      }

      dragSessionRef.current = null;
      dragOffsetRef.current = { x: 0, y: 0 };
      setDraggingPluginId(null);
      setDragMode("none");
      setDragOffset({ x: 0, y: 0 });
    };

    const handleWindowBlur = () => {
      if (!dragSessionRef.current) return;
      dragSessionRef.current = null;
      dragOffsetRef.current = { x: 0, y: 0 };
      setDraggingPluginId(null);
      setDragMode("none");
      setDragOffset({ x: 0, y: 0 });
    };

    window.addEventListener("pointermove", handleWindowPointerMove);
    window.addEventListener("pointerup", handleWindowPointerUp);
    window.addEventListener("pointercancel", handleWindowPointerUp);
    window.addEventListener("blur", handleWindowBlur);

    return () => {
      window.removeEventListener("pointermove", handleWindowPointerMove);
      window.removeEventListener("pointerup", handleWindowPointerUp);
      window.removeEventListener("pointercancel", handleWindowPointerUp);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [clearLiveActivityTimer, detachPluginToDesktop, detachedPluginIds]);

  const openSettings = (section = "bar") => {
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
      if (activePlugin && expandedInnerEl) {
        const h = Math.ceil(expandedInnerEl.getBoundingClientRect().height);
        if (h > 0) setContentHeight(h);
      } else if (!activePlugin) {
        setContentHeight(0);
      }
    };

    measureInner();
    const ro = new ResizeObserver(measureInner);
    if (iconsRowRef.current) ro.observe(iconsRowRef.current);
    if (expandedInnerEl) ro.observe(expandedInnerEl);

    return () => ro.disconnect();
  }, [activePlugin, expandedInnerEl, plugins]);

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
    if (activePlugin === "quickactions") {
      refreshQuickActions();
    }
    if (activePlugin === "meetings") {
      refreshMeetings();
    }
  }, [
    activePlugin,
    google.authenticated,
    refreshGoogle,
    refreshMeetings,
    refreshQuickActions,
    refreshRecentFiles,
    refreshWhatsApp,
  ]);

  const enabledPlugins = plugins.filter(
    (p) => p.enabled && !detachedPluginIds.includes(p.id)
  );

  // Calcola una larghezza fissa unica basata sulla linguetta più larga tra i plugin abilitati
  // (e sulla riga icone), così chiusa e aperta hanno sempre la stessa identica larghezza senza artefatti
  const maxEnabledTabWidth = enabledPlugins.reduce((maxW, p) => {
    switch (p.id) {
      case "drive":
        return Math.max(maxW, 488);
      case "dropshelf":
        return Math.max(maxW, 430);
      case "meetings":
        return Math.max(maxW, 436);
      case "calendar":
        return Math.max(maxW, 472);
      case "weather":
        return Math.max(maxW, 468);
      case "media":
        return Math.max(maxW, mediaPrefs.showLyrics ? 482 : 340);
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

  // Attiva cattura spettro audio e telemetria dettagliata solo quando i rispettivi pannelli sono aperti
  useEffect(() => {
    if (activePlugin === "volume") {
      invoke("set_volume_spectrum_active", { active: true }).catch(() => {});
      return () => {
        invoke("set_volume_spectrum_active", { active: false }).catch(() => {});
      };
    }
  }, [activePlugin]);

  useEffect(() => {
    if (activePlugin === "sysmon") {
      invoke("set_sysmon_detailed_active", { active: true }).catch(() => {});
      return () => {
        invoke("set_sysmon_detailed_active", { active: false }).catch(() => {});
      };
    }
  }, [activePlugin]);

  const lastSentBoundsRef = useRef<{
    x: number;
    width: number;
    height: number;
  }>({ x: -1, width: -1, height: -1 });

  useEffect(() => {
    let rafId = 0;
    let cancelled = false;
    let framesAtTarget = 0;

    const syncGeometry = () => {
      if (cancelled) return;
      if (notchRef.current) {
        const rect = notchRef.current.getBoundingClientRect();
        if (rect.height > 0) {
          const roundedH = Math.round(rect.height * 2) / 2;
          setLiveHeight((prev) =>
            Math.abs(prev - roundedH) > 0.25 ? roundedH : prev
          );

          const nextX = Math.round((rect.left - EAR_RADIUS) * 2) / 2;
          const nextW = Math.round((fixedBarWidth + EAR_RADIUS * 2) * 2) / 2;
          const prevB = lastSentBoundsRef.current;

          if (
            Math.abs(prevB.x - nextX) >= 0.5 ||
            Math.abs(prevB.width - nextW) >= 0.5 ||
            Math.abs(prevB.height - roundedH) >= 0.5
          ) {
            lastSentBoundsRef.current = {
              x: nextX,
              width: nextW,
              height: roundedH,
            };
            invoke("update_interactive_bounds", {
              rect: {
                x: nextX,
                y: 0,
                width: nextW,
                height: roundedH,
              },
            }).catch(() => {});
          }

          if (Math.abs(rect.height - targetHeight) < 0.35) {
            framesAtTarget += 1;
          } else {
            framesAtTarget = 0;
          }
        }
      }

      // Ferma il loop rAF una volta raggiunta la quota finale a riposo
      if (framesAtTarget < 3) {
        rafId = window.requestAnimationFrame(syncGeometry);
      }
    };

    rafId = window.requestAnimationFrame(syncGeometry);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [fixedBarWidth, targetHeight]);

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

  const upcomingMeetEvent = google.authenticated
    ? google.events.find(
        (e) =>
          !e.isPast &&
          Boolean(e.meetLink) &&
          e.dateIso >= todayIsoStr
      ) ?? null
    : null;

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

  const innerEar = EAR_RADIUS + 1;
  const innerRightX = rightInnerX - 1;
  const innerBotR = Math.max(4, BOTTOM_RADIUS - 1);
  const innerVertEndY = Math.max(innerEar, svgH - 1.5 - innerBotR);
  const innerRightFlatX = Math.max(
    innerEar + innerBotR,
    innerRightX - innerBotR
  );
  const innerLeftFlatX = Math.min(innerRightFlatX, innerEar + innerBotR);

  const innerNotchRimPath = [
    `M ${svgW - 1} 1`,
    `A ${innerEar} ${innerEar} 0 0 0 ${innerRightX} ${innerEar}`,
    `L ${innerRightX} ${innerVertEndY}`,
    `A ${innerBotR} ${innerBotR} 0 0 1 ${innerRightFlatX} ${svgH - 1.5}`,
    `L ${innerLeftFlatX} ${svgH - 1.5}`,
    `A ${innerBotR} ${innerBotR} 0 0 1 ${innerEar} ${innerVertEndY}`,
    `L ${innerEar} ${innerEar}`,
    `A ${innerEar} ${innerEar} 0 0 0 1 1`,
  ].join(" ");

  const isDocDark =
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark");
  const surfaceVisuals = resolveSurfaceVisuals(
    appearancePrefs.surfaceTheme,
    isDocDark ? "dark" : "light",
    appearancePrefs.barOpacity
  );
  const accentMeta = getAccentMeta(appearancePrefs.accentColor);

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
          openSettings(activePlugin ?? "bar");
        }}
        onClick={(e) => e.stopPropagation()}
        className={`relative z-30 flex flex-col items-center overflow-visible ${
          surfaceVisuals.isDarkSurface
            ? "dark text-zinc-50"
            : "text-zinc-900"
        }`}
      >
        <svg
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${svgW} ${svgH}`}
          style={{ left: -EAR_RADIUS, top: 0 }}
          className="pointer-events-none absolute -z-10 overflow-visible drop-shadow-[0_12px_26px_rgba(0,0,0,0.34)]"
        >
          <defs>
            <linearGradient
              id="wdi-notch-rim-grad"
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor={surfaceVisuals.innerRimTopColor} />
              <stop
                offset="100%"
                stopColor={surfaceVisuals.innerRimBottomColor}
              />
            </linearGradient>
          </defs>
          <path
            d={notchFillPath}
            fill={surfaceVisuals.fillColor}
            fillOpacity={surfaceVisuals.fillOpacity}
            className="transition-colors duration-200"
          />
          {surfaceVisuals.specularColor && (
            <line
              x1={EAR_RADIUS + 4}
              y1="0.75"
              x2={rightInnerX - 4}
              y2="0.75"
              stroke={surfaceVisuals.specularColor}
              strokeWidth="1"
            />
          )}
          <path
            d={innerNotchRimPath}
            fill="none"
            strokeWidth="0.9"
            stroke="url(#wdi-notch-rim-grad)"
          />
          <path
            d={notchStrokePath}
            fill="none"
            strokeWidth="1.25"
            stroke={
              dockDropIndicator ? accentMeta.hex : surfaceVisuals.strokeColor
            }
            strokeOpacity={
              dockDropIndicator ? 1 : surfaceVisuals.strokeOpacity
            }
            className="transition-colors duration-200"
          />
        </svg>

        {/* RIGA SUPERIORE DELLE ICONE */}
        <div
          ref={iconsRowRef}
          style={{ height: COLLAPSED_HEIGHT }}
          className="flex shrink-0 items-center justify-center gap-1 px-4"
        >
          {enabledPlugins.length === 0 ? (
            <div className="flex items-center gap-1.5 px-1.5">
              {dockDropIndicator && (
                <span
                  style={{
                    backgroundColor: accentMeta.hex,
                    boxShadow: `0 0 8px ${accentMeta.hex}`,
                  }}
                  className="h-4 w-1 animate-pulse rounded-full"
                />
              )}
              <span className="text-[11px] font-semibold opacity-70">
                {dockDropIndicator ? "Rilascia per riagganciare" : "Dynamic Island"}
              </span>
            </div>
          ) : (
            <>
              {enabledPlugins.map((plugin, idx) => {
                const isActive = activePlugin === plugin.id;
                const isPinned = pinnedPlugin === plugin.id;
                const isDraggingThis = draggingPluginId === plugin.id;
                const isDetachingThis =
                  isDraggingThis && dragMode === "detach";
                const showDropBefore =
                  dockDropIndicator !== null &&
                  dockDropIndicator.insertIndex === idx;
                const isRecentlyDocked = recentlyDockedId === plugin.id;

                return (
                  <React.Fragment key={plugin.id}>
                    {showDropBefore && (
                      <span
                        style={{
                          backgroundColor: accentMeta.hex,
                          boxShadow: `0 0 10px ${accentMeta.hex}`,
                        }}
                        className="mx-0.5 h-5 w-1 shrink-0 animate-pulse rounded-full"
                      />
                    )}
                    <button
                      ref={(el) => {
                        iconButtonRefs.current[plugin.id] = el;
                      }}
                      type="button"
                      title={
                        plugin.id === "battery" && battery
                          ? battery.hasBattery
                            ? `Batteria: ${battery.percent}%${
                                battery.isCharging ? " (In carica)" : ""
                              } · ${battery.powerProfileLabel} (trascina per riordinare o verso il basso per fissare sul desktop)`
                            : `Alimentazione CA · ${battery.powerProfileLabel} (trascina per riordinare o verso il basso per fissare sul desktop)`
                          : `${plugin.label} (trascina per riordinare o verso il basso per fissare sul desktop)`
                      }
                      aria-label={plugin.label}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        dragSessionRef.current = {
                          id: plugin.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          activated: false,
                          mode: "none",
                          didReorder: false,
                        };
                      }}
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
                        if (suppressClickRef.current) {
                          suppressClickRef.current = false;
                          return;
                        }
                        clearLiveActivityTimer();
                        setLiveActivityPlugin(null);
                        setPinnedPlugin((prev) =>
                          prev === plugin.id ? null : plugin.id
                        );
                      }}
                      style={
                        isDraggingThis
                          ? {
                              transform: `translate(${dragOffset.x}px, ${dragOffset.y}px) scale(${
                                isDetachingThis ? 1.2 : 1.14
                              })`,
                              zIndex: 50,
                              ...(isDetachingThis
                                ? { backgroundColor: accentMeta.hex }
                                : {}),
                            }
                          : !isDraggingThis && isPinned
                          ? {
                              boxShadow: `0 0 0 1.5px ${accentMeta.hex}`,
                            }
                          : undefined
                      }
                      className={`group relative flex h-7 w-7 select-none items-center justify-center rounded-full
                        ${
                          isDetachingThis
                            ? "text-white shadow-lg ring-2 ring-white/60 cursor-grabbing transition-none"
                            : isDraggingThis
                            ? "bg-black/15 shadow-md ring-1 ring-current/40 cursor-grabbing transition-none dark:bg-white/20"
                            : "transition-transform duration-150 cursor-pointer"
                        }
                        ${
                          isRecentlyDocked
                            ? "bg-black/15 ring-2 ring-current/50 scale-110 dark:bg-white/20"
                            : ""
                        }
                        ${
                          !isDraggingThis && isActive
                            ? "scale-105"
                            : !isDraggingThis
                            ? "hover:bg-black/[0.06] dark:hover:bg-white/10"
                            : ""
                        }`}
                    >
                      {!isDraggingThis && isActive && (
                        <motion.span
                          layoutId="wdi-active-icon-pill"
                          transition={{
                            type: "spring",
                            stiffness: 520,
                            damping: 36,
                          }}
                          className="pointer-events-none absolute inset-0 rounded-full bg-black/10 dark:bg-white/15"
                        />
                      )}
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
                    dropshelfCount={dropShelf.items.length}
                    isDropTargetOver={isDragOverBar}
                    micInUse={meetings.micInUse}
                    cameraInUse={meetings.cameraInUse}
                    micMuted={meetings.micMuted}
                    weatherIconStyle={appearancePrefs.weatherIconStyle}
                  />
                      {isDetachingThis && (
                        <span className="pointer-events-none absolute top-8 whitespace-nowrap rounded-full bg-zinc-900/95 px-2 py-0.5 text-[9px] font-bold text-white shadow-md dark:bg-white dark:text-zinc-950">
                          ↓ Rilascia sul desktop
                        </span>
                      )}
                    </button>
                  </React.Fragment>
                );
              })}
              {dockDropIndicator !== null &&
                dockDropIndicator.insertIndex >= enabledPlugins.length && (
                  <span
                    style={{
                      backgroundColor: accentMeta.hex,
                      boxShadow: `0 0 10px ${accentMeta.hex}`,
                    }}
                    className="mx-0.5 h-5 w-1 shrink-0 animate-pulse rounded-full"
                  />
                )}
            </>
          )}

          {/* INDICATORI COMPATTI NELLA BARRA A RIPOSO (Copertina/Brano, Countdown Pomodoro, Meteo) */}
          {compactPrefs.enabled && (
            <>
              <div className="mx-0.5 h-4 w-px bg-black/15 dark:bg-white/15" />
              <div className="flex items-center gap-1.5 px-1 text-[10.5px]">
                {/* 0. Indicatori Privacy Live (Microfono / Fotocamera attivi) */}
                {compactPrefs.showPrivacyLeds &&
                  (meetings.micInUse || meetings.cameraInUse) && (
                    <button
                      type="button"
                      onMouseEnter={() => handleIconEnter("meetings")}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleMicMute();
                      }}
                      title={`${
                        meetings.cameraInUse
                          ? `Fotocamera attiva (${meetings.cameraApps.join(", ")}) · `
                          : ""
                      }${
                        meetings.micInUse
                          ? `Microfono ${
                              meetings.micMuted ? "muto" : "attivo"
                            } (${meetings.micApps.join(", ")})`
                          : ""
                      } · Clicca per silenziare/riattivare il microfono`}
                      className="flex h-6 items-center gap-1.5 rounded-full bg-black/[0.06] px-2 transition hover:bg-black/12 dark:bg-white/[0.08] dark:hover:bg-white/15 cursor-pointer"
                    >
                      {meetings.micInUse && (
                        <span
                          className={`h-2 w-2 rounded-full ${
                            meetings.micMuted
                              ? "bg-rose-500"
                              : "animate-pulse bg-amber-500"
                          }`}
                        />
                      )}
                      {meetings.cameraInUse && (
                        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                      )}
                    </button>
                  )}

                {/* 1. Piccola copertina, titolo brano / verso Karaoke live ed equalizzatore a 3 barre */}
                {compactPrefs.showMedia && (() => {
                  let activeCompactLyric: string | null = null;
                  if (
                    media?.isPlaying &&
                    mediaPrefs.showCompactLyricLine &&
                    lyrics.status === "synced" &&
                    !lyrics.instrumental &&
                    lyrics.lines.length > 0
                  ) {
                    const effPos = Math.max(
                      0,
                      livePositionMs + (mediaPrefs.lyricsOffsetMs ?? 0)
                    );
                    if (effPos + 140 >= lyrics.lines[0].timeMs) {
                      let found = lyrics.lines[0].text;
                      for (let i = 0; i < lyrics.lines.length; i++) {
                        if (effPos + 140 >= lyrics.lines[i].timeMs) {
                          found = lyrics.lines[i].text;
                        } else {
                          break;
                        }
                      }
                      activeCompactLyric = found;
                    }
                  }

                  const displayCompactText = activeCompactLyric
                    ? activeCompactLyric
                    : media
                    ? media.title
                    : "In pausa";

                  return (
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
                        ? `${media.title}${
                            media.artist ? ` · ${media.artist}` : ""
                          }${activeCompactLyric ? `\n♪ ${activeCompactLyric}` : ""}`
                        : "Nessun brano in riproduzione"
                    }
                    className={`flex h-6 ${
                      activeCompactLyric ? "w-[138px]" : "w-[114px]"
                    } items-center gap-1.5 rounded-full bg-black/[0.045] px-1.5 text-left transition-all hover:bg-black/10 dark:bg-white/[0.06] dark:hover:bg-white/12 cursor-pointer`}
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
                            ? "bg-emerald-400"
                            : "bg-zinc-400/60"
                        }`}
                      />
                    )}
                    <span
                      style={
                        activeCompactLyric
                          ? { color: "var(--wdi-accent)" }
                          : undefined
                      }
                      className="min-w-0 flex-1 truncate font-semibold leading-none"
                    >
                      {displayCompactText}
                    </span>
                    <span
                      aria-hidden="true"
                      className="flex h-2.5 shrink-0 items-end gap-[1.5px] pr-0.5"
                    >
                      {[0, 0.22, 0.44].map((delay, idx) => (
                        <span
                          key={idx}
                          style={
                            media?.isPlaying
                              ? {
                                  animationDelay: `${delay}s`,
                                  backgroundColor: "#10b981",
                                }
                              : { transform: "scaleY(0.32)" }
                          }
                          className={`h-2.5 w-[2px] rounded-full ${
                            media?.isPlaying
                              ? "wdi-eq-active"
                              : "bg-zinc-400/50"
                          }`}
                        />
                      ))}
                    </span>
                  </button>
                  );
                })()}

                {/* 2. Countdown Pomodoro attivo con anello circolare di avanzamento */}
                {compactPrefs.showPomodoro && pomodoro.isRunning && (() => {
                  const ratio =
                    pomodoro.totalSeconds > 0
                      ? Math.max(
                          0,
                          Math.min(
                            1,
                            pomodoro.secondsLeft / pomodoro.totalSeconds
                          )
                        )
                      : 0;
                  const ringR = 5;
                  const ringC = 2 * Math.PI * ringR;
                  const ringOffset = ringC * (1 - ratio);
                  return (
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
                      className="flex h-6 items-center gap-1.5 rounded-full bg-rose-500/15 px-2 font-bold tabular-nums text-rose-600 transition hover:bg-rose-500/25 dark:text-rose-300 cursor-pointer"
                    >
                      <svg
                        className="h-3.5 w-3.5 -rotate-90 shrink-0"
                        viewBox="0 0 14 14"
                      >
                        <circle
                          cx="7"
                          cy="7"
                          r={ringR}
                          fill="none"
                          stroke="currentColor"
                          strokeOpacity="0.25"
                          strokeWidth="2"
                        />
                        <circle
                          cx="7"
                          cy="7"
                          r={ringR}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeDasharray={ringC}
                          strokeDashoffset={ringOffset}
                        />
                      </svg>
                      <span>
                        {String(
                          Math.floor(pomodoro.secondsLeft / 60)
                        ).padStart(2, "0")}
                        :{String(pomodoro.secondsLeft % 60).padStart(2, "0")}
                      </span>
                    </button>
                  );
                })()}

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
                      weatherIconStyle={appearancePrefs.weatherIconStyle}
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
              openSettings("bar");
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
          {activePlugin && (
            <motion.div
              key={activePlugin}
              ref={setExpandedInnerEl}
              initial={contentMotion.initial}
              animate={contentMotion.animate}
              transition={contentMotion.transition}
              className="w-full px-3.5 pb-3.5 pt-0.5"
            >
                <div className="mb-2 flex items-center justify-between gap-2 border-b border-black/10 pb-1.5 dark:border-white/10">
                  <span className="text-[9.5px] font-semibold opacity-55">
                    {plugins.find((p) => p.id === activePlugin)?.label ?? ""}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (activePlugin) {
                        detachPluginToDesktop(activePlugin);
                      }
                    }}
                    title="Stacca e fissa questo widget sul desktop (oppure trascina l'icona verso il basso)"
                    className="flex items-center gap-1 rounded-md bg-black/[0.045] px-1.5 py-0.5 text-[9px] font-semibold opacity-75 transition hover:bg-sky-500/15 hover:text-sky-700 hover:opacity-100 dark:bg-white/[0.06] dark:hover:text-sky-300 cursor-pointer"
                  >
                    <svg
                      className="h-2.5 w-2.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M7 17L17 7M17 7H9M17 7v8"
                      />
                    </svg>
                    <span>Stacca sul desktop</span>
                  </button>
                </div>

                {activePlugin === "media" && (
                  <MediaExpandedCard
                    media={media}
                    lyrics={lyrics}
                    livePositionMs={livePositionMs}
                    showLyrics={mediaPrefs.showLyrics}
                    karaokeHighlightMode={mediaPrefs.karaokeHighlightMode}
                    karaokeFontSize={mediaPrefs.karaokeFontSize}
                    lyricsOffsetMs={mediaPrefs.lyricsOffsetMs}
                    onToggleLyrics={() => {
                      const next = {
                        ...mediaPrefs,
                        showLyrics: !mediaPrefs.showLyrics,
                      };
                      setMediaPrefs(next);
                      savePrefJson(MEDIA_PREFS_KEY, next);
                    }}
                    onTogglePlayPause={togglePlayPause}
                    onNext={nextTrack}
                    onPrev={prevTrack}
                    onSeekMs={seekToMs}
                    onChangeOffsetMs={(nextOffset) => {
                      const next = { ...mediaPrefs, lyricsOffsetMs: nextOffset };
                      setMediaPrefs(next);
                      savePrefJson(MEDIA_PREFS_KEY, next);
                    }}
                    onRetryLyrics={retryLyrics}
                  />
                )}

                {activePlugin === "spotlight" && (
                  <SpotlightExpandedCard
                    clipboard={clipboard}
                    notes={notes}
                    recentFiles={recentFiles}
                    dropShelf={dropShelf}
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
                    onToggleMicMute={toggleMicMute}
                    onLaunchMeetingPlatform={launchMeetingPlatform}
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

                {activePlugin === "meetings" && (
                  <MeetingsExpandedCard
                    meetings={meetings}
                    upcomingMeetEvent={upcomingMeetEvent}
                    onToggleMicMute={toggleMicMute}
                    onSetMicVolume={setMicVolume}
                    onLaunchPlatform={launchMeetingPlatform}
                    onRefresh={refreshMeetings}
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
                    onCreateEvent={createCalendarEvent}
                    onOpenUrl={openUrl}
                  />
                )}

                {activePlugin === "dropshelf" && (
                  <DropShelfExpandedCard
                    shelf={dropShelf}
                    isDragOverBar={isDragOverBar}
                    isBusy={isDropShelfBusy}
                    feedbackMsg={dropShelfFeedback}
                    errorMsg={dropShelfError}
                    onPickFiles={pickFilesForDropShelf}
                    onRemoveItem={removeDropShelfItem}
                    onClearShelf={clearDropShelf}
                    onOpenItem={openDropShelfItem}
                    onRevealItem={revealDropShelfItem}
                    onCopyFilesToClipboard={copyDropShelfToClipboard}
                    onCreateZipArchive={createDropShelfZip}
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
                    iconStyle={appearancePrefs.weatherIconStyle}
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

                {activePlugin === "whatsapp" && (
                  <WhatsAppExpandedCard
                    whatsapp={whatsapp}
                    prefs={whatsappPrefs}
                    isRefreshing={isRefreshingWhatsApp}
                    onRefresh={refreshWhatsApp}
                    onOpenWhatsApp={(msgId) => {
                      clearCloseTimer();
                      setHoveredPlugin(null);
                      setPinnedPlugin(null);
                      setLiveActivityPlugin(null);
                      openWhatsApp(msgId);
                    }}
                    onMarkAsRead={markWhatsAppRead}
                    onMarkAllAsRead={markAllWhatsAppRead}
                    onClearAll={clearAllWhatsApp}
                  />
                )}

                {activePlugin === "quickactions" && (
                  <QuickActionsExpandedCard
                    quickActions={quickActions}
                    actionError={quickActionError}
                    busyAction={quickBusyAction}
                    onToggleBluetooth={toggleBluetooth}
                    onEmptyRecycleBin={emptyRecycleBin}
                    onRunSystemAction={runSystemAction}
                  />
                )}

                {activePlugin === "sysmon" && (
                  <SysMonExpandedCard
                    sysmon={sysmon}
                    prefs={sysMonPrefs}
                    cpuHistory={cpuHistory}
                    ramHistory={ramHistory}
                    killError={killError}
                    onTerminateProcess={terminateProcess}
                  />
                )}
            </motion.div>
          )}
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

  const isDocDark =
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark");
  const surfaceVisuals = resolveSurfaceVisuals(
    appearancePrefs.surfaceTheme,
    isDocDark ? "dark" : "light",
    appearancePrefs.barOpacity
  );

  return (
    <div className="relative flex h-screen w-screen items-start justify-center pt-0 m-0">
      <div
        ref={pillRef}
        onClick={onExitUltraCompact}
        onContextMenu={(e) => {
          e.preventDefault();
          invoke("open_settings_window", { section: "bar" }).catch(
            console.error
          );
        }}
        title="Modalità Ultra-compatta attiva (widget spenti) · Clicca per riattivare la barra"
        style={{ width: pillW, height: pillH }}
        className={`group relative z-30 flex items-center justify-center gap-2 cursor-pointer ${
          surfaceVisuals.isDarkSurface
            ? "dark text-zinc-50"
            : "text-zinc-900"
        }`}
      >
        <svg
          width={svgW}
          height={pillH}
          viewBox={`0 0 ${svgW} ${pillH}`}
          style={{ left: -ear, top: 0 }}
          className="pointer-events-none absolute -z-10 overflow-visible drop-shadow-[0_8px_18px_rgba(0,0,0,0.3)]"
        >
          <defs>
            <linearGradient
              id="wdi-ultra-rim-grad"
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor={surfaceVisuals.innerRimTopColor} />
              <stop
                offset="100%"
                stopColor={surfaceVisuals.innerRimBottomColor}
              />
            </linearGradient>
          </defs>
          <path
            d={fillD}
            fill={surfaceVisuals.fillColor}
            fillOpacity={surfaceVisuals.fillOpacity}
            className="transition-colors duration-200"
          />
          <path
            d={strokeD}
            fill="none"
            strokeWidth="1.25"
            stroke={surfaceVisuals.strokeColor}
            strokeOpacity={surfaceVisuals.strokeOpacity}
            className="transition-colors duration-200"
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
