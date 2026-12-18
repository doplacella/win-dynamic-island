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
  ContactsPreferences,
  DrivePreferences,
  DropShelfPreferences,
  FileToolsPreferences,
  LiveActivityPreferences,
  MediaPreferences,
  NetworkPreferences,
  NotesPreferences,
  PluginConfig,
  PluginId,
  PomodoroPreferences,
  PomodoroState,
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
  CONTACTS_PREFS_KEY,
  DEFAULT_COMPACT_INDICATORS_PREFS,
  DEFAULT_CONTACTS_PREFS,
  DEFAULT_DRIVE_PREFS,
  DEFAULT_DROPSHELF_PREFS,
  DEFAULT_FILETOOLS_PREFS,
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
  FILETOOLS_PREFS_KEY,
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
import { getAccentMeta, opacityToTransparencyPercent, resolveScrollbarVars, resolveSurfaceVisuals } from "../utils/themeSkins";
import { PluginIcon } from "./PluginIcon";
import { WeatherConditionGraphic } from "./WeatherConditionGraphic";
import { useSmtcMedia } from "../hooks/useSmtcMedia";
import { useWebRadio } from "../hooks/useWebRadio";
import { useSysMon } from "../hooks/useSysMon";
import { useVolume } from "../hooks/useVolume";
import { usePomodoro } from "../hooks/usePomodoro";
import { useWeather } from "../hooks/useWeather";
import { useMeetings } from "../hooks/useMeetings";
import { useWhatsApp } from "../hooks/useWhatsApp";
import { useGoogleWorkspace } from "../hooks/useGoogleWorkspace";
import { useGoogleContacts } from "../hooks/useGoogleContacts";
import { useRecentFiles } from "../hooks/useRecentFiles";
import { useDropShelf } from "../hooks/useDropShelf";
import { useFileTools } from "../hooks/useFileTools";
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
import { ContactsExpandedCard } from "./plugins/WhatsAppWidget";
import { CalendarExpandedCard } from "./plugins/CalendarWidget";
import { DriveExpandedCard } from "./plugins/DriveWidget";
import { DropShelfExpandedCard } from "./plugins/DropShelfWidget";
import { FileToolsExpandedCard } from "./plugins/FileToolsWidget";
import { ScreenshotExpandedCard } from "./plugins/ScreenshotWidget";
import { ClipboardExpandedCard } from "./plugins/ClipboardWidget";
import { NetworkExpandedCard } from "./plugins/NetworkWidget";
import { BatteryExpandedCard } from "./plugins/BatteryWidget";
import { QuickActionsExpandedCard } from "./plugins/QuickActionsWidget";
import { SpotlightExpandedCard } from "./plugins/SpotlightWidget";
import { NotesExpandedCard } from "./plugins/NotesWidget";

const COLLAPSED_HEIGHT = 36;
const ULTRA_COMPACT_HEIGHT = 26;
const EAR_RADIUS = 16;
const ULTRA_EAR_RADIUS = 12;
const BOTTOM_RADIUS = 20;
const ULTRA_BOTTOM_RADIUS = 13;

interface ActiveWorkspaceProps {
  effectiveTheme: "light" | "dark";
  appearancePrefs: AppearancePreferences;
  mediaPrefs: MediaPreferences;
  onUpdateMediaPrefs: (next: MediaPreferences) => void;
  weatherPrefs: WeatherPreferences;
  pomodoroPrefs: PomodoroPreferences;
  pomodoro: PomodoroState;
  onPomodoroToggleRunning: () => void;
  onPomodoroReset: () => void;
  onPomodoroSwitchPhase: (phase: PomodoroState["phase"]) => void;
  webRadio: ReturnType<typeof useWebRadio>;
  initialOpenPlugin: PluginId | null;
  onConsumedInitialPlugin: () => void;
  onEnterUltraCompact: () => void;
}

const DynamicIslandActiveWorkspace: React.FC<ActiveWorkspaceProps> = ({
  effectiveTheme,
  appearancePrefs,
  mediaPrefs,
  onUpdateMediaPrefs,
  weatherPrefs,
  pomodoroPrefs,
  pomodoro,
  onPomodoroToggleRunning,
  onPomodoroReset,
  onPomodoroSwitchPhase,
  webRadio,
  initialOpenPlugin,
  onConsumedInitialPlugin,
  onEnterUltraCompact,
}) => {
  const [plugins, setPlugins] = useState<PluginConfig[]>(loadSavedPlugins);
  const [hoveredPlugin, setHoveredPlugin] = useState<PluginId | null>(null);
  const [pinnedPlugin, setPinnedPlugin] = useState<PluginId | null>(
    initialOpenPlugin
  );
  const [liveActivityPlugin, setLiveActivityPlugin] = useState<PluginId | null>(
    null
  );
  const [draggingPluginId, setDraggingPluginId] = useState<PluginId | null>(
    null
  );
  const [dragOffsetX, setDragOffsetX] = useState<number>(0);

  const [iconsRowWidth, setIconsRowWidth] = useState<number>(460);
  const [contentHeight, setContentHeight] = useState<number>(0);
  const [liveHeight, setLiveHeight] = useState<number>(COLLAPSED_HEIGHT);

  const [liveActivityPrefs, setLiveActivityPrefs] =
    useState<LiveActivityPreferences>(() =>
      loadSavedJson(LIVE_ACTIVITY_PREFS_KEY, DEFAULT_LIVE_ACTIVITY_PREFS)
    );
  const [calendarPrefs, setCalendarPrefs] = useState<CalendarPreferences>(() =>
    loadSavedJson(CALENDAR_PREFS_KEY, DEFAULT_CALENDAR_PREFS)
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
  const [fileToolsPrefs, setFileToolsPrefs] = useState<FileToolsPreferences>(() =>
    loadSavedJson(FILETOOLS_PREFS_KEY, DEFAULT_FILETOOLS_PREFS)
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
  const [sysMonPrefs, setSysMonPrefs] = useState<SysMonPreferences>(() =>
    loadSavedJson(SYSMON_PREFS_KEY, DEFAULT_SYSMON_PREFS)
  );
  const [whatsappPrefs, setWhatsappPrefs] = useState<WhatsAppPreferences>(() =>
    loadSavedJson(WHATSAPP_PREFS_KEY, DEFAULT_WHATSAPP_PREFS)
  );
  const [contactsPrefs, setContactsPrefs] = useState<ContactsPreferences>(() =>
    loadSavedJson(CONTACTS_PREFS_KEY, DEFAULT_CONTACTS_PREFS)
  );

  const activePlugin: PluginId | null =
    hoveredPlugin ?? pinnedPlugin ?? liveActivityPlugin;

  const {
    media,
    lyrics,
    livePositionMs,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekToMs,
    retryLyrics,
  } = useSmtcMedia({
    positionTickMs: activePlugin === "media" ? 100 : 0,
    skipApps: true,
  });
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
    contacts: googleContacts,
    isRefreshingContacts,
    refreshContacts,
    openContactAction,
  } = useGoogleContacts();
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
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (dropShelfPrefs.autoOpenOnDrag) {
      setHoveredPlugin("dropshelf");
    }
  }, [dropShelfPrefs.autoOpenOnDrag]);
  const handleDropFilesDropped = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setPinnedPlugin("dropshelf");
    setHoveredPlugin("dropshelf");
  }, []);
  const handleFileToolsDropped = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setPinnedPlugin("filetools");
    setHoveredPlugin("filetools");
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
  const fileTools = useFileTools({
    onFilesDroppedOnTool: handleFileToolsDropped,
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
    activated: boolean;
    didReorder: boolean;
  } | null>(null);
  const dragOffsetXRef = useRef<number>(0);
  const suppressClickRef = useRef<boolean>(false);
  const lastContactsRetryRef = useRef<number>(0);
  const suppressHoverUntilRef = useRef<number>(
    initialOpenPlugin ? Date.now() + 750 : 0
  );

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

  // Apertura automatica se invocata da pillola Ultra-compatta o scorciatoia globale
  useEffect(() => {
    if (initialOpenPlugin) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      clearLiveActivityTimer();
      setLiveActivityPlugin(null);
      setHoveredPlugin(null);
      setPinnedPlugin(initialOpenPlugin);
      // Evita che l'hover immediato sulla nuova riga icone sovrascriva il pannello della pillola selezionata
      suppressHoverUntilRef.current = Date.now() + 750;
      onConsumedInitialPlugin();
    }
  }, [initialOpenPlugin, onConsumedInitialPlugin, clearLiveActivityTimer]);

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
      setCalendarPrefs(loadSavedJson(CALENDAR_PREFS_KEY, DEFAULT_CALENDAR_PREFS));
      setRecentFilesPrefs(
        loadSavedJson(RECENT_FILES_PREFS_KEY, DEFAULT_RECENT_FILES_PREFS)
      );
      setDrivePrefs(loadSavedJson(DRIVE_PREFS_KEY, DEFAULT_DRIVE_PREFS));
      setDropShelfPrefs(loadSavedJson(DROPSHELF_PREFS_KEY, DEFAULT_DROPSHELF_PREFS));
      setFileToolsPrefs(loadSavedJson(FILETOOLS_PREFS_KEY, DEFAULT_FILETOOLS_PREFS));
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
      setSysMonPrefs(loadSavedJson(SYSMON_PREFS_KEY, DEFAULT_SYSMON_PREFS));
      setWhatsappPrefs(loadSavedJson(WHATSAPP_PREFS_KEY, DEFAULT_WHATSAPP_PREFS));
      setContactsPrefs(loadSavedJson(CONTACTS_PREFS_KEY, DEFAULT_CONTACTS_PREFS));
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
    if (Date.now() < suppressHoverUntilRef.current) return;
    clearCloseTimer();
    clearLiveActivityTimer();
    setLiveActivityPlugin(null);
    setPinnedPlugin((prev) => (prev && prev !== id ? null : prev));
    setHoveredPlugin(id);
  };

  // Trascinamento orizzontale delle icone sulla barra principale per riordinarle
  useEffect(() => {
    const resetDrag = () => {
      dragSessionRef.current = null;
      dragOffsetXRef.current = 0;
      setDraggingPluginId(null);
      setDragOffsetX(0);
    };

    const handleWindowPointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;

      if (e.buttons === 0) {
        resetDrag();
        return;
      }

      const deltaX = e.clientX - session.startX;
      if (!session.activated) {
        if (Math.abs(deltaX) < 5) return;
        session.activated = true;
        clearCloseTimer();
        clearLiveActivityTimer();
        setLiveActivityPlugin(null);
        setHoveredPlugin(null);
        setDraggingPluginId(session.id);
      }

      const currentPlugins = pluginsRef.current;
      const enabledList = currentPlugins.filter((p) => p.enabled);
      const fromEnabledIdx = enabledList.findIndex((p) => p.id === session.id);
      if (fromEnabledIdx === -1) return;

      const draggedEl = iconButtonRefs.current[session.id];
      const baseCenterX = draggedEl
        ? draggedEl.getBoundingClientRect().left +
          draggedEl.getBoundingClientRect().width / 2 -
          dragOffsetXRef.current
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
            const updatedOff = e.clientX - newSlotCenter;
            dragOffsetXRef.current = updatedOff;
            setDragOffsetX(updatedOff);
            return;
          }
        }
      }

      const clampedOff = Math.max(-160, Math.min(160, e.clientX - baseCenterX));
      dragOffsetXRef.current = clampedOff;
      setDragOffsetX(clampedOff);
    };

    const handleWindowPointerUp = () => {
      const session = dragSessionRef.current;
      if (!session) return;

      if (session.activated) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 60);
        if (session.didReorder) {
          savePluginsList(pluginsRef.current);
        }
      }

      resetDrag();
    };

    window.addEventListener("pointermove", handleWindowPointerMove);
    window.addEventListener("pointerup", handleWindowPointerUp);
    window.addEventListener("pointercancel", handleWindowPointerUp);
    window.addEventListener("blur", resetDrag);

    return () => {
      window.removeEventListener("pointermove", handleWindowPointerMove);
      window.removeEventListener("pointerup", handleWindowPointerUp);
      window.removeEventListener("pointercancel", handleWindowPointerUp);
      window.removeEventListener("blur", resetDrag);
    };
  }, [clearLiveActivityTimer]);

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
      if (google.authenticated && googleContacts.hasContactsAccess) {
        const needsInitial = googleContacts.lastSyncUnix === 0;
        const canRetryError =
          Boolean(googleContacts.contactsError) &&
          Date.now() - lastContactsRetryRef.current >= 20_000;
        if (needsInitial && (!googleContacts.contactsError || canRetryError)) {
          lastContactsRetryRef.current = Date.now();
          refreshContacts();
        }
      }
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
    refreshContacts,
    googleContacts.hasContactsAccess,
    googleContacts.lastSyncUnix,
    googleContacts.contactsError,
  ]);

  const enabledPlugins = plugins.filter((p) => p.enabled);

  // Calcola una larghezza fissa unica basata sulla linguetta più larga tra i plugin abilitati
  // (e sulla riga icone), così chiusa e aperta hanno sempre la stessa identica larghezza senza artefatti
  const maxEnabledTabWidth = enabledPlugins.reduce((maxW, p) => {
    switch (p.id) {
      case "drive":
        return Math.max(maxW, 496);
      case "dropshelf":
        return Math.max(maxW, 430);
      case "filetools":
        return Math.max(maxW, 504);
      case "meetings":
        return Math.max(maxW, 436);
      case "calendar":
        return Math.max(maxW, 496);
      case "weather":
        return Math.max(maxW, 480);
      case "screenshot":
        return Math.max(maxW, 496);
      case "media": {
        const showR = mediaPrefs.showRadio ?? true;
        const showL = mediaPrefs.showLyrics;
        if (showL && showR) return Math.max(maxW, 708);
        if (showL || showR) return Math.max(maxW, 496);
        return Math.max(maxW, 340);
      }
      case "whatsapp":
        return Math.max(maxW, 520);
      case "spotlight":
        return Math.max(maxW, 476);
      default:
        return Math.max(maxW, 340);
    }
  }, 340);

  const fixedBarWidth = Math.max(96, iconsRowWidth, maxEnabledTabWidth);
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
    invoke("set_active_drop_target", {
      target: activePlugin === "filetools" ? "filetools" : "dropshelf",
    }).catch(() => {});
  }, [activePlugin]);

  useEffect(() => {
    if (activePlugin === "sysmon") {
      invoke("set_sysmon_detailed_active", { active: true }).catch(() => {});
      return () => {
        invoke("set_sysmon_detailed_active", { active: false }).catch(() => {});
      };
    }
  }, [activePlugin]);

  useEffect(() => {
    if (activePlugin === "battery") {
      invoke("set_battery_detailed_active", { active: true }).catch(() => {});
      return () => {
        invoke("set_battery_detailed_active", { active: false }).catch(() => {});
      };
    }
  }, [activePlugin]);

  useEffect(() => {
    if (activePlugin === "meetings") {
      invoke("set_meetings_detailed_active", { active: true }).catch(() => {});
      return () => {
        invoke("set_meetings_detailed_active", { active: false }).catch(() => {});
      };
    }
  }, [activePlugin]);

  const { autoSyncIconsIfNeeded, setMetadataPanelActive } = webRadio;
  useEffect(() => {
    const isMediaOpen = activePlugin === "media";
    setMetadataPanelActive(isMediaOpen);
    if (isMediaOpen && (mediaPrefs.showRadio ?? true)) {
      autoSyncIconsIfNeeded();
    }
  }, [activePlugin, mediaPrefs.showRadio, autoSyncIconsIfNeeded, setMetadataPanelActive]);

  // Se un lettore SMTC riparte mentre la radio è in pausa, restituisce il Player sinistro al brano SMTC
  const prevMediaPlayingRef = useRef<boolean>(Boolean(media?.isPlaying));
  useEffect(() => {
    const isNowPlaying = Boolean(media?.isPlaying);
    const wasPlaying = prevMediaPlayingRef.current;
    prevMediaPlayingRef.current = isNowPlaying;
    if (
      !wasPlaying &&
      isNowPlaying &&
      webRadio.activeStationId &&
      !webRadio.isPlaying &&
      !webRadio.isBuffering
    ) {
      webRadio.stopRadio();
    }
  }, [
    media?.isPlaying,
    webRadio.activeStationId,
    webRadio.isPlaying,
    webRadio.isBuffering,
    webRadio.stopRadio,
  ]);

  useEffect(() => {
    if (activePlugin === "network") {
      invoke("set_network_detailed_active", { active: true }).catch(() => {});
      return () => {
        invoke("set_network_detailed_active", { active: false }).catch(() => {});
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

    const handleResize = () => {
      framesAtTarget = 0;
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(syncGeometry);
    };

    rafId = window.requestAnimationFrame(syncGeometry);
    window.addEventListener("resize", handleResize);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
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

  const surfaceVisuals = resolveSurfaceVisuals(
    appearancePrefs.surfaceTheme,
    effectiveTheme,
    appearancePrefs.barOpacity
  );
  const isHighTransparency =
    opacityToTransparencyPercent(appearancePrefs.barOpacity) >= 50;
  const accentMeta = getAccentMeta(appearancePrefs.accentColor);
  const notchScrollVars = resolveScrollbarVars(
    appearancePrefs.surfaceTheme,
    effectiveTheme,
    appearancePrefs.accentColor,
    "surface"
  );

  return (
    <div
      className="relative flex h-screen w-screen items-start justify-center pt-0 m-0"
      onClick={() => {
        suppressHoverUntilRef.current = 0;
        if (pinnedPlugin) setPinnedPlugin(null);
        if (liveActivityPlugin) setLiveActivityPlugin(null);
      }}
    >
      <motion.div
        ref={notchRef}
        initial={false}
        style={
          {
            width: fixedBarWidth,
            "--wdi-scroll-track": notchScrollVars.track,
            "--wdi-scroll-track-border": notchScrollVars.trackBorder,
            "--wdi-scroll-thumb": notchScrollVars.thumb,
            "--wdi-scroll-thumb-hover": notchScrollVars.thumbHover,
            "--wdi-scroll-thumb-active": notchScrollVars.thumbActive,
          } as React.CSSProperties
        }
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
            ? "dark wdi-surface-dark text-zinc-50"
            : "wdi-surface-light text-zinc-900"
        } ${isHighTransparency ? "wdi-surface-high-transparency" : ""}`}
      >
        <svg
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${svgW} ${svgH}`}
          style={{ left: -EAR_RADIUS, top: 0 }}
          className={`pointer-events-none absolute -z-10 overflow-visible ${
            surfaceVisuals.fillOpacity >= 0.1
              ? "drop-shadow-[0_4px_10px_rgba(0,0,0,0.22)]"
              : ""
          }`}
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
            strokeOpacity={surfaceVisuals.fillOpacity}
          />
          <path
            d={notchStrokePath}
            fill="none"
            strokeWidth="1.25"
            stroke={surfaceVisuals.strokeColor}
            strokeOpacity={surfaceVisuals.strokeOpacity}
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
            <span className="px-1.5 text-[11px] font-semibold opacity-70">
              Dynamic Island
            </span>
          ) : (
            enabledPlugins.map((plugin) => {
              const isActive = activePlugin === plugin.id;
              const isPinned = pinnedPlugin === plugin.id;
              const isDraggingThis = draggingPluginId === plugin.id;

              return (
                <button
                  key={plugin.id}
                  ref={(el) => {
                    iconButtonRefs.current[plugin.id] = el;
                  }}
                  type="button"
                  title={
                    plugin.id === "battery" && battery
                      ? battery.hasBattery
                        ? `Batteria: ${battery.percent}%${
                            battery.isCharging ? " (In carica)" : ""
                          } · ${battery.powerProfileLabel} (trascina per riordinare)`
                        : `Alimentazione CA · ${battery.powerProfileLabel} (trascina per riordinare)`
                      : `${plugin.label} (trascina per riordinare)`
                  }
                  aria-label={plugin.label}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    dragSessionRef.current = {
                      id: plugin.id,
                      startX: e.clientX,
                      activated: false,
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
                    suppressHoverUntilRef.current = 0;
                    clearLiveActivityTimer();
                    setLiveActivityPlugin(null);
                    setPinnedPlugin((prev) =>
                      prev === plugin.id ? null : plugin.id
                    );
                  }}
                  style={
                    isDraggingThis
                      ? {
                          transform: `translateX(${dragOffsetX}px) scale(1.14)`,
                          zIndex: 50,
                        }
                      : isPinned
                      ? {
                          boxShadow: `0 0 0 1.5px ${accentMeta.hex}`,
                        }
                      : undefined
                  }
                  className={`group relative flex h-7 w-7 select-none items-center justify-center rounded-full
                    ${
                      isDraggingThis
                        ? "bg-black/15 shadow-md ring-1 ring-current/40 cursor-grabbing transition-none dark:bg-white/20"
                        : "transition-transform duration-150 cursor-pointer"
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
                </button>
              );
            })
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
                <div className="mb-2 h-px w-full bg-black/10 dark:bg-white/10" />

                {activePlugin === "media" && (
                  <MediaExpandedCard
                    media={media}
                    lyrics={lyrics}
                    livePositionMs={livePositionMs}
                    showLyrics={mediaPrefs.showLyrics}
                    showRadio={mediaPrefs.showRadio ?? true}
                    karaokeHighlightMode={mediaPrefs.karaokeHighlightMode}
                    karaokeFontSize={mediaPrefs.karaokeFontSize}
                    lyricsOffsetMs={mediaPrefs.lyricsOffsetMs}
                    onToggleLyrics={() => {
                      onUpdateMediaPrefs({
                        ...mediaPrefs,
                        showLyrics: !mediaPrefs.showLyrics,
                      });
                    }}
                    onToggleRadio={() => {
                      onUpdateMediaPrefs({
                        ...mediaPrefs,
                        showRadio: !(mediaPrefs.showRadio ?? true),
                      });
                    }}
                    onTogglePlayPause={togglePlayPause}
                    onNext={nextTrack}
                    onPrev={prevTrack}
                    onSeekMs={seekToMs}
                    onChangeOffsetMs={(nextOffset) => {
                      onUpdateMediaPrefs({
                        ...mediaPrefs,
                        lyricsOffsetMs: nextOffset,
                      });
                    }}
                    onRetryLyrics={retryLyrics}
                    radioStations={webRadio.enabledStations}
                    radioActiveStation={webRadio.activeStation}
                    radioIsPlaying={webRadio.isPlaying}
                    radioIsBuffering={webRadio.isBuffering}
                    radioError={webRadio.errorMsg}
                    radioVolumePercent={webRadio.prefs.volumePercent}
                    isSyncingRadioIcons={webRadio.isSyncingIcons}
                    onSelectRadioStation={(station) => {
                      if (media?.isPlaying) {
                        togglePlayPause();
                      }
                      webRadio.selectStation(station);
                    }}
                    onToggleRadioPlayPause={() => {
                      if (!webRadio.isPlaying && !webRadio.isBuffering && media?.isPlaying) {
                        togglePlayPause();
                      }
                      webRadio.togglePlayPauseRadio();
                    }}
                    onStopRadio={webRadio.stopRadio}
                    onSkipRadioStation={(delta) => {
                      if (media?.isPlaying) {
                        togglePlayPause();
                      }
                      webRadio.skipStation(delta);
                    }}
                    onChangeRadioVolume={webRadio.setVolumePercent}
                    onSyncRadioIcons={() => webRadio.syncIconsFromTvItalia(false)}
                    onOpenRadioSettings={() => openSettings("media")}
                    radioNowPlaying={webRadio.nowPlaying}
                    radioLyrics={webRadio.radioLyrics}
                    radioLivePositionMs={webRadio.radioLivePositionMs}
                    onSeekRadioLyricsMs={webRadio.seekRadioLyricsMs}
                    onRetryRadioLyrics={webRadio.retryRadioLyrics}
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
                    onSendToFileTools={(paths) => {
                      if (paths.length > 0) {
                        fileTools.loadFilesFromExternal(paths);
                        setPinnedPlugin("filetools");
                        setHoveredPlugin("filetools");
                      }
                    }}
                  />
                )}

                {activePlugin === "filetools" && (
                  <FileToolsExpandedCard
                    prefs={fileToolsPrefs}
                    activeTool={fileTools.activeTool}
                    filePaths={fileTools.filePaths}
                    isDragOver={fileTools.isDragOver}
                    isBusy={fileTools.isBusy}
                    result={fileTools.result}
                    errorMsg={fileTools.errorMsg}
                    pdfPageCount={fileTools.pdfPageCount}
                    onSelectTool={fileTools.selectTool}
                    onPickFiles={fileTools.pickFiles}
                    onRemoveFileAt={fileTools.removeFileAt}
                    onMoveFile={fileTools.moveFile}
                    onClearFiles={fileTools.clearFiles}
                    onOpenFolder={fileTools.openFolder}
                    onRunResizeCompress={fileTools.runResizeCompress}
                    onRunConvertFormat={fileTools.runConvertFormat}
                    onRunImagesToPdf={fileTools.runImagesToPdf}
                    onRunBatchRename={fileTools.runBatchRename}
                    onRunMergePdfs={fileTools.runMergePdfs}
                    onRunExtractPdfPages={fileTools.runExtractPdfPages}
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
                    onToggleRunning={onPomodoroToggleRunning}
                    onReset={onPomodoroReset}
                    onSwitchPhase={onPomodoroSwitchPhase}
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
                  <ContactsExpandedCard
                    contacts={googleContacts}
                    contactsPrefs={contactsPrefs}
                    googleAuthenticated={google.authenticated}
                    hasGoogleCredentials={google.hasClientCredentials}
                    isRefreshingContacts={isRefreshingContacts}
                    onRefreshContacts={refreshContacts}
                    onConnectGoogle={connectGoogle}
                    onOpenGoogleSettings={() => openSettings("whatsapp")}
                    onUpdateContactsPrefs={(patch) => {
                      setContactsPrefs((prev) => {
                        const next = { ...prev, ...patch };
                        savePrefJson(CONTACTS_PREFS_KEY, next);
                        return next;
                      });
                    }}
                    onContactAction={(scheme, value) => {
                      openContactAction(scheme, value);
                    }}
                    whatsapp={whatsapp}
                    whatsappPrefs={whatsappPrefs}
                    isRefreshingWhatsApp={isRefreshingWhatsApp}
                    onRefreshWhatsApp={refreshWhatsApp}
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

// Sotto-pillole modulari in modalità Ultra-compatta: ogni hook si attiva SOLO se la relativa pillola è abilitata
const UltraPrivacyPill: React.FC<{
  onWakeToMeetings: () => void;
}> = ({ onWakeToMeetings }) => {
  const { meetings, toggleMicMute } = useMeetings();
  if (!meetings.micInUse && !meetings.cameraInUse) return null;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (e.shiftKey) {
          toggleMicMute();
          return;
        }
        onWakeToMeetings();
      }}
      title={`${
        meetings.cameraInUse
          ? `Fotocamera attiva (${meetings.cameraApps.join(", ")}) · `
          : ""
      }${
        meetings.micInUse
          ? `Microfono ${meetings.micMuted ? "muto" : "attivo"} (${meetings.micApps.join(", ")})`
          : ""
      } · Clicca per aprire Riunioni & Privacy (Shift+Clic per mute)`}
      className="flex h-[18px] shrink-0 items-center gap-1 rounded-full bg-black/[0.08] px-1.5 transition hover:bg-black/15 dark:bg-white/[0.1] dark:hover:bg-white/20 cursor-pointer"
    >
      {meetings.micInUse && (
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            meetings.micMuted ? "bg-rose-500" : "animate-pulse bg-amber-500"
          }`}
        />
      )}
      {meetings.cameraInUse && (
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
      )}
    </button>
  );
};

const UltraMediaPill: React.FC<{
  mediaPrefs: MediaPreferences;
  radioName: string | null;
  radioPlaying: boolean;
  onWakeToMedia: () => void;
}> = ({ mediaPrefs, radioName, radioPlaying, onWakeToMedia }) => {
  const { media, lyrics, livePositionMs } = useSmtcMedia({
    positionTickMs: !radioPlaying && mediaPrefs.showCompactLyricLine ? 200 : 0,
    skipApps: true,
  });

  if (radioPlaying && radioName) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onWakeToMedia();
        }}
        title={`${radioName} · In diretta · Clicca per aprire Media Control`}
        className="flex h-[18px] max-w-[140px] shrink-0 items-center gap-1 rounded-full bg-rose-500/15 px-1.5 text-[9.5px] text-rose-700 transition hover:bg-rose-500/25 dark:text-rose-300 cursor-pointer"
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
        <span className="min-w-0 truncate font-semibold leading-none">
          {radioName}
        </span>
        <span
          aria-hidden="true"
          className="flex h-2 shrink-0 items-end gap-[1.5px]"
        >
          {[0, 0.22, 0.44].map((delay, idx) => (
            <span
              key={idx}
              style={{
                animationDelay: `${delay}s`,
                backgroundColor: "#f43f5e",
              }}
              className="wdi-eq-active h-2 w-[1.5px] rounded-full"
            />
          ))}
        </span>
      </button>
    );
  }

  if (!media || !media.isPlaying) return null;
  if (
    media.title.trim().toLowerCase() === "dynamic island" &&
    (!media.artist.trim() ||
      media.artist.toLowerCase().includes("win dynamic island"))
  ) {
    return null;
  }

  let activeCompactLyric: string | null = null;
  if (
    mediaPrefs.showCompactLyricLine &&
    lyrics.status === "synced" &&
    !lyrics.instrumental &&
    lyrics.lines.length > 0
  ) {
    const effPos = Math.max(0, livePositionMs + (mediaPrefs.lyricsOffsetMs ?? 0));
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

  const displayText = activeCompactLyric || media.title;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onWakeToMedia();
      }}
      title={`${media.title}${media.artist ? ` · ${media.artist}` : ""}${
        activeCompactLyric ? `\n♪ ${activeCompactLyric}` : ""
      } · Clicca per aprire Media Control`}
      className={`flex h-[18px] ${
        activeCompactLyric ? "max-w-[168px]" : "max-w-[130px]"
      } shrink-0 items-center gap-1 rounded-full bg-black/[0.06] px-1.5 text-[9.5px] transition hover:bg-black/12 dark:bg-white/[0.09] dark:hover:bg-white/15 cursor-pointer`}
    >
      {media.thumbnail ? (
        <img
          src={media.thumbnail}
          alt=""
          className="h-3 w-3 shrink-0 rounded-[4px] object-cover ring-1 ring-black/10 dark:ring-white/15"
        />
      ) : (
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
      )}
      <span
        style={activeCompactLyric ? { color: "var(--wdi-accent)" } : undefined}
        className="min-w-0 truncate font-semibold leading-none"
      >
        {displayText}
      </span>
      <span
        aria-hidden="true"
        className="flex h-2 shrink-0 items-end gap-[1.5px]"
      >
        {[0, 0.22, 0.44].map((delay, idx) => (
          <span
            key={idx}
            style={{
              animationDelay: `${delay}s`,
              backgroundColor: "#10b981",
            }}
            className="wdi-eq-active h-2 w-[1.5px] rounded-full"
          />
        ))}
      </span>
    </button>
  );
};

const UltraPomodoroPill: React.FC<{
  pomodoro: PomodoroState;
  onWakeToPomodoro: () => void;
}> = ({ pomodoro, onWakeToPomodoro }) => {
  if (!pomodoro.isRunning) return null;

  const ratio =
    pomodoro.totalSeconds > 0
      ? Math.max(0, Math.min(1, pomodoro.secondsLeft / pomodoro.totalSeconds))
      : 0;
  const ringR = 4.5;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - ratio);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onWakeToPomodoro();
      }}
      title="Timer Pomodoro attivo · Clicca per aprire"
      className="flex h-[18px] shrink-0 items-center gap-1 rounded-full bg-rose-500/15 px-1.5 text-[9.5px] font-bold tabular-nums text-rose-600 transition hover:bg-rose-500/25 dark:text-rose-300 cursor-pointer"
    >
      <svg className="h-3 w-3 -rotate-90 shrink-0" viewBox="0 0 12 12">
        <circle
          cx="6"
          cy="6"
          r={ringR}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="1.8"
        />
        <circle
          cx="6"
          cy="6"
          r={ringR}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeDasharray={ringC}
          strokeDashoffset={ringOffset}
        />
      </svg>
      <span className="leading-none">
        {String(Math.floor(pomodoro.secondsLeft / 60)).padStart(2, "0")}:
        {String(pomodoro.secondsLeft % 60).padStart(2, "0")}
      </span>
    </button>
  );
};

const UltraWeatherPill: React.FC<{
  weatherPrefs: WeatherPreferences;
  weatherIconStyle: AppearancePreferences["weatherIconStyle"];
  onWakeToWeather: () => void;
}> = ({ weatherPrefs, weatherIconStyle, onWakeToWeather }) => {
  const { weather } = useWeather(weatherPrefs.city);
  if (!weather) return null;

  const tempVal = Math.round(
    weatherPrefs.unit === "F" ? (weather.tempC * 9) / 5 + 32 : weather.tempC
  );

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onWakeToWeather();
      }}
      title={`${weather.city}: ${weather.conditionLabel} · Clicca per aprire Meteo`}
      className="flex h-[18px] shrink-0 items-center gap-1 rounded-full bg-black/[0.06] px-1.5 text-[9.5px] font-bold tabular-nums transition hover:bg-black/12 dark:bg-white/[0.09] dark:hover:bg-white/15 cursor-pointer"
    >
      <WeatherConditionGraphic
        condition={weather.condition}
        isDay={weather.isDay}
        style={weatherIconStyle}
        className="h-3 w-3 shrink-0"
      />
      <span className="leading-none">{tempVal}°</span>
    </button>
  );
};

// Modalità "Ultra-compatta": mostra solo le pillole attive/in uso (se abilitate) e il pulsante per riaprire la barra
const UltraCompactPill: React.FC<{
  effectiveTheme: "light" | "dark";
  appearancePrefs: AppearancePreferences;
  compactPrefs: CompactIndicatorsPreferences;
  mediaPrefs: MediaPreferences;
  weatherPrefs: WeatherPreferences;
  pomodoro: PomodoroState;
  radioName: string | null;
  radioPlaying: boolean;
  onExitUltraCompact: () => void;
  onWakeToPlugin: (pluginId: PluginId) => void;
}> = ({
  effectiveTheme,
  appearancePrefs,
  compactPrefs,
  mediaPrefs,
  weatherPrefs,
  pomodoro,
  radioName,
  radioPlaying,
  onExitUltraCompact,
  onWakeToPlugin,
}) => {
  const pillRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number>(74);
  const lastBoundsRef = useRef<{ x: number; width: number; height: number }>({
    x: -1,
    width: -1,
    height: -1,
  });

  const pillW = Math.max(74, Math.min(720, measuredWidth));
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
      if (contentRef.current) {
        const w = Math.ceil(contentRef.current.getBoundingClientRect().width);
        if (w > 0) {
          setMeasuredWidth((prev) => (Math.abs(prev - w) >= 1 ? w : prev));
        }
      }
      if (!pillRef.current) return;
      const rect = pillRef.current.getBoundingClientRect();
      if (rect.width > 0) {
        const nextX = Math.round((rect.left - ear) * 2) / 2;
        const nextW = Math.round((rect.width + ear * 2) * 2) / 2;
        const nextH = Math.round(rect.height * 2) / 2;
        const prev = lastBoundsRef.current;
        if (
          Math.abs(prev.x - nextX) >= 0.5 ||
          Math.abs(prev.width - nextW) >= 0.5 ||
          Math.abs(prev.height - nextH) >= 0.5
        ) {
          lastBoundsRef.current = { x: nextX, width: nextW, height: nextH };
          invoke("update_interactive_bounds", {
            rect: {
              x: nextX,
              y: 0,
              width: nextW,
              height: nextH,
            },
          }).catch(() => {});
        }
      }
    };

    syncBounds();
    const ro = new ResizeObserver(syncBounds);
    if (contentRef.current) ro.observe(contentRef.current);
    if (pillRef.current) ro.observe(pillRef.current);
    window.addEventListener("resize", syncBounds);

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", syncBounds);
    };
  }, [ear, pillW]);

  const surfaceVisuals = resolveSurfaceVisuals(
    appearancePrefs.surfaceTheme,
    effectiveTheme,
    appearancePrefs.barOpacity
  );
  const isHighTransparency =
    opacityToTransparencyPercent(appearancePrefs.barOpacity) >= 50;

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
        title="Modalità Ultra-compatta attiva · Clicca per riaprire la barra completa"
        style={{ width: pillW, height: pillH }}
        className={`group relative z-30 flex items-center justify-center cursor-pointer ${
          surfaceVisuals.isDarkSurface
            ? "dark wdi-surface-dark text-zinc-50"
            : "wdi-surface-light text-zinc-900"
        } ${isHighTransparency ? "wdi-surface-high-transparency" : ""}`}
      >
        <svg
          width={svgW}
          height={pillH}
          viewBox={`0 0 ${svgW} ${pillH}`}
          style={{ left: -ear, top: 0 }}
          className={`pointer-events-none absolute -z-10 overflow-visible ${
            surfaceVisuals.fillOpacity >= 0.1
              ? "drop-shadow-[0_3px_8px_rgba(0,0,0,0.22)]"
              : ""
          }`}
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

        <div
          ref={contentRef}
          className="flex h-full items-center justify-center gap-1.5 px-3 whitespace-nowrap"
        >
          {compactPrefs.enabled && compactPrefs.showPrivacyLeds && (
            <UltraPrivacyPill
              onWakeToMeetings={() => onWakeToPlugin("meetings")}
            />
          )}
          {compactPrefs.enabled && compactPrefs.showMedia && (
            <UltraMediaPill
              mediaPrefs={mediaPrefs}
              radioName={radioName}
              radioPlaying={radioPlaying}
              onWakeToMedia={() => onWakeToPlugin("media")}
            />
          )}
          {compactPrefs.enabled && compactPrefs.showPomodoro && (
            <UltraPomodoroPill
              pomodoro={pomodoro}
              onWakeToPomodoro={() => onWakeToPlugin("pomodoro")}
            />
          )}
          {compactPrefs.enabled && compactPrefs.showWeather && (
            <UltraWeatherPill
              weatherPrefs={weatherPrefs}
              weatherIconStyle={appearancePrefs.weatherIconStyle}
              onWakeToWeather={() => onWakeToPlugin("weather")}
            />
          )}

          <div className="flex items-center gap-1.5 pl-0.5">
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
      </div>
    </div>
  );
};

export const DynamicIsland: React.FC<{
  effectiveTheme?: "light" | "dark";
}> = ({ effectiveTheme }) => {
  const resolvedTheme: "light" | "dark" =
    effectiveTheme ??
    (typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark")
      ? "dark"
      : "light");
  const [ultraCompact, setUltraCompact] = useState<boolean>(false);
  const [pendingPluginAfterWake, setPendingPluginAfterWake] =
    useState<PluginId | null>(null);
  const [appearancePrefs, setAppearancePrefs] = useState<AppearancePreferences>(
    () => loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS)
  );
  const [compactPrefs, setCompactPrefs] = useState<CompactIndicatorsPreferences>(
    () =>
      loadSavedJson(
        COMPACT_INDICATORS_PREFS_KEY,
        DEFAULT_COMPACT_INDICATORS_PREFS
      )
  );
  const [mediaPrefs, setMediaPrefs] = useState<MediaPreferences>(() =>
    loadSavedJson(MEDIA_PREFS_KEY, DEFAULT_MEDIA_PREFS)
  );
  const [weatherPrefs, setWeatherPrefs] = useState<WeatherPreferences>(() =>
    loadSavedJson(WEATHER_PREFS_KEY, DEFAULT_WEATHER_PREFS)
  );
  const [pomodoroPrefs, setPomodoroPrefs] = useState<PomodoroPreferences>(() =>
    loadSavedJson(POMODORO_PREFS_KEY, DEFAULT_POMODORO_PREFS)
  );

  // Timer Pomodoro e Web Radio sollevati qui così restano attivi anche chiudendo la tendina o in modalità Ultra-compatta
  const { pomodoro, toggleRunning, resetTimer, switchPhase } =
    usePomodoro(pomodoroPrefs);
  const webRadio = useWebRadio({ enableAudio: true });

  // Comunica al backend quali listener ultra-leggeri mantenere attivi in modalità Ultra-compatta
  useEffect(() => {
    invoke("set_ultra_compact_live_pills", {
      meetings: Boolean(compactPrefs.enabled && compactPrefs.showPrivacyLeds),
      media: Boolean(compactPrefs.enabled && compactPrefs.showMedia),
      mediaLyrics: Boolean(
        compactPrefs.enabled &&
          compactPrefs.showMedia &&
          mediaPrefs.showCompactLyricLine
      ),
    }).catch(() => {});
  }, [
    compactPrefs.enabled,
    compactPrefs.showPrivacyLeds,
    compactPrefs.showMedia,
    mediaPrefs.showCompactLyricLine,
  ]);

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
    const reloadSharedPrefs = () => {
      setAppearancePrefs(
        loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS)
      );
      setCompactPrefs(
        loadSavedJson(
          COMPACT_INDICATORS_PREFS_KEY,
          DEFAULT_COMPACT_INDICATORS_PREFS
        )
      );
      setMediaPrefs(loadSavedJson(MEDIA_PREFS_KEY, DEFAULT_MEDIA_PREFS));
      setWeatherPrefs(loadSavedJson(WEATHER_PREFS_KEY, DEFAULT_WEATHER_PREFS));
      setPomodoroPrefs(
        loadSavedJson(POMODORO_PREFS_KEY, DEFAULT_POMODORO_PREFS)
      );
    };
    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", reloadSharedPrefs).then((fn) => {
      unlisten = fn;
    });
    window.addEventListener("storage", reloadSharedPrefs);
    return () => {
      if (unlisten) unlisten();
      window.removeEventListener("storage", reloadSharedPrefs);
    };
  }, []);

  const handleUpdateMediaPrefs = useCallback((next: MediaPreferences) => {
    setMediaPrefs(next);
    savePrefJson(MEDIA_PREFS_KEY, next);
  }, []);

  const handleEnterUltraCompact = useCallback(() => {
    setUltraCompact(true);
    invoke("set_ultra_compact_mode", { enabled: true }).catch(console.error);
  }, []);

  const handleExitUltraCompact = useCallback(() => {
    setUltraCompact(false);
    invoke("set_ultra_compact_mode", { enabled: false }).catch(console.error);
  }, []);

  const handleWakeToPlugin = useCallback((pluginId: PluginId) => {
    setPendingPluginAfterWake(pluginId);
    setUltraCompact(false);
    invoke("set_ultra_compact_mode", { enabled: false }).catch(console.error);
  }, []);

  const handleConsumedInitialPlugin = useCallback(() => {
    setPendingPluginAfterWake(null);
  }, []);

  if (ultraCompact) {
    return (
      <UltraCompactPill
        effectiveTheme={resolvedTheme}
        appearancePrefs={appearancePrefs}
        compactPrefs={compactPrefs}
        mediaPrefs={mediaPrefs}
        weatherPrefs={weatherPrefs}
        pomodoro={pomodoro}
        radioName={
          webRadio.nowPlaying?.title
            ? `${webRadio.nowPlaying.title}${
                webRadio.activeStation ? ` · ${webRadio.activeStation.name}` : ""
              }`
            : webRadio.activeStation?.name ?? null
        }
        radioPlaying={webRadio.isPlaying || webRadio.isBuffering}
        onExitUltraCompact={handleExitUltraCompact}
        onWakeToPlugin={handleWakeToPlugin}
      />
    );
  }

  return (
    <DynamicIslandActiveWorkspace
      effectiveTheme={resolvedTheme}
      appearancePrefs={appearancePrefs}
      mediaPrefs={mediaPrefs}
      onUpdateMediaPrefs={handleUpdateMediaPrefs}
      weatherPrefs={weatherPrefs}
      pomodoroPrefs={pomodoroPrefs}
      pomodoro={pomodoro}
      onPomodoroToggleRunning={toggleRunning}
      onPomodoroReset={resetTimer}
      onPomodoroSwitchPhase={switchPhase}
      webRadio={webRadio}
      initialOpenPlugin={pendingPluginAfterWake}
      onConsumedInitialPlugin={handleConsumedInitialPlugin}
      onEnterUltraCompact={handleEnterUltraCompact}
    />
  );
};
