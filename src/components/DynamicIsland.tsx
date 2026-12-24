import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  AppearancePreferences,
  BarBehaviorPreferences,
  BatteryPreferences,
  CalendarPreferences,
  ClipboardPreferences,
  CompactIndicatorsPreferences,
  ContactsPreferences,
  DashboardPreferences,
  DrivePreferences,
  DropShelfPreferences,
  FileToolsPreferences,
  LiveActivityPreferences,
  MediaPreferences,
  NetworkPreferences,
  NotesPreferences,
  PluginConfig,
  PluginId,
  PomodoroFocusTarget,
  PomodoroPreferences,
  PomodoroState,
  QuickActionsPreferences,
  RecentFilesPreferences,
  ScreenshotPreferences,
  SysMonPreferences,
  TranslatorPreferences,
  VolumePreferences,
  WeatherPreferences,
  WhatsAppPreferences,
} from "../types/plugins";
import {
  APPEARANCE_PREFS_KEY,
  BAR_BEHAVIOR_PREFS_KEY,
  DEFAULT_BAR_BEHAVIOR_PREFS,
  BATTERY_PREFS_KEY,
  CALENDAR_PREFS_KEY,
  CLIPBOARD_PREFS_KEY,
  COMPACT_INDICATORS_PREFS_KEY,
  DEFAULT_APPEARANCE_PREFS,
  DEFAULT_BATTERY_PREFS,
  DEFAULT_CALENDAR_PREFS,
  DEFAULT_CLIPBOARD_PREFS,
  CONTACTS_PREFS_KEY,
  DASHBOARD_PREFS_KEY,
  DEFAULT_COMPACT_INDICATORS_PREFS,
  DEFAULT_CONTACTS_PREFS,
  DEFAULT_DASHBOARD_PREFS,
  DEFAULT_DRIVE_PREFS,
  DEFAULT_DROPSHELF_PREFS,
  DEFAULT_FILETOOLS_PREFS,
  DEFAULT_LIVE_ACTIVITY_PREFS,
  DEFAULT_MEDIA_PREFS,
  DEFAULT_NETWORK_PREFS,
  DEFAULT_NOTES_PREFS,
  DEFAULT_POMODORO_PREFS,
  DEFAULT_QUICKACTIONS_PREFS,
  DEFAULT_RECENT_FILES_PREFS,
  DEFAULT_SCREENSHOT_PREFS,
  DEFAULT_SYSMON_PREFS,
  DEFAULT_TRANSLATOR_PREFS,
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
  QUICKACTIONS_PREFS_KEY,
  RECENT_FILES_PREFS_KEY,
  savePluginsList,
  savePrefJson,
  SCREENSHOT_PREFS_KEY,
  SYSMON_PREFS_KEY,
  TRANSLATOR_PREFS_KEY,
  VOLUME_PREFS_KEY,
  WEATHER_PREFS_KEY,
  WHATSAPP_PREFS_KEY,
  DEFAULT_WHATSAPP_PREFS,
} from "../utils/preferences";
import {
  getContainerTransition,
  getContentMotionProps,
  getPanelSwitchMotionProps,
  getUltraMorphTransition,
} from "../utils/motionPresets";
import {
  buildNotchSCurveGeometry,
  interpolateNotchFootInset,
  interpolateNotchWingWidth,
} from "../utils/notchGeometry";
import {
  getAccentMeta,
  hexToRgba,
  isNativeAcrylicOpacityActive,
  opacityToTransparencyPercent,
  resolveBarShadowFilter,
  resolveIconVisibility,
  resolveScrollbarVars,
  resolveSurfaceVisuals,
} from "../utils/themeSkins";
import { PluginIcon } from "./PluginIcon";
import { useSmtcMedia } from "../hooks/useSmtcMedia";
import { useWebRadio } from "../hooks/useWebRadio";
import { useSysMon } from "../hooks/useSysMon";
import { useVolume } from "../hooks/useVolume";
import { usePomodoro } from "../hooks/usePomodoro";
import { pickTodayCalendarEvents } from "../utils/pomodoroCore";
import { useWeather } from "../hooks/useWeather";
import { useMeetings } from "../hooks/useMeetings";
import { useWhatsApp } from "../hooks/useWhatsApp";
import { useGoogleWorkspace } from "../hooks/useGoogleWorkspace";
import { useGoogleContacts } from "../hooks/useGoogleContacts";
import { useRecentFiles } from "../hooks/useRecentFiles";
import { useDropShelf } from "../hooks/useDropShelf";
import { useLanShare } from "../hooks/useLanShare";
import { useFileTools } from "../hooks/useFileTools";
import { useScreenshots } from "../hooks/useScreenshots";
import { useClipboard } from "../hooks/useClipboard";
import { useNetwork } from "../hooks/useNetwork";
import { useBattery } from "../hooks/useBattery";
import { useBluetoothBattery } from "../hooks/useBluetoothBattery";
import {
  detectSensitiveClipboardText,
  findExpiredSensitiveItemIds,
} from "../utils/clipboardCore";
import { useQuickActions } from "../hooks/useQuickActions";
import { useNotes } from "../hooks/useNotes";
import { useTranslator } from "../hooks/useTranslator";
import { SystemSettingsPayload } from "../hooks/useSystemSettings";
import type { TelemetryTab } from "./plugins/SystemTelemetryWidget";
import {
  BOTTOM_RADIUS,
  COLLAPSED_HEIGHT,
  EAR_RADIUS,
  ULTRA_COLLAPSE_COMMIT_MS,
  ULTRA_COMPACT_HEIGHT,
  ULTRA_WHEEL_COOLDOWN_MS,
  ULTRA_WHEEL_THRESHOLD,
  UltraMorphGeometry,
  getPluginTabWidth,
  normalizeWheelDeltaY,
} from "./island/constants";
import {
  NotchBackdropSvg,
  type NotchBackdropDomGeom,
  type NotchBackdropDomHandle,
} from "./island/NotchBackdropSvg";
import { IslandOverflowDrawer } from "./island/IslandOverflowDrawer";
import { IslandExpandedPanel } from "./island/IslandExpandedPanel";
import { SystemHudStrip, type SystemHudEvent } from "./island/SystemHudStrip";
import { UltraCompactPill } from "./island/UltraCompactPill";

interface ActiveWorkspaceProps {
  effectiveTheme: "light" | "dark";
  appearancePrefs: AppearancePreferences;
  mediaPrefs: MediaPreferences;
  onUpdateMediaPrefs: (next: MediaPreferences) => void;
  weatherPrefs: WeatherPreferences;
  onUpdateWeatherPrefs: (next: WeatherPreferences) => void;
  pomodoroPrefs: PomodoroPreferences;
  pomodoro: PomodoroState;
  onPomodoroToggleRunning: () => void;
  onPomodoroReset: () => void;
  onPomodoroSwitchPhase: (phase: PomodoroState["phase"]) => void;
  onPomodoroSetCustomMinutes: (minutes: number) => void;
  pomodoroFocusTarget: PomodoroFocusTarget;
  onPomodoroSelectTarget: (target: PomodoroFocusTarget) => void;
  pomodoroEyeBreakEnabled: boolean;
  onPomodoroToggleEyeBreak: () => void;
  pomodoroEyeBreakDue: boolean;
  pomodoroEyeBreakSecondsLeft: number | null;
  onPomodoroStartEyeBreak: () => void;
  onPomodoroDismissEyeBreak: () => void;
  webRadio: ReturnType<typeof useWebRadio>;
  volumeState: ReturnType<typeof useVolume>;
  systemHud: SystemHudEvent | null;
  triggerSystemHud: (
    payload: Omit<SystemHudEvent, "id">,
    durationMs?: number
  ) => void;
  volumeHudSuppressedRef: React.MutableRefObject<boolean>;
  collapsingHudSuppressedRef: React.MutableRefObject<boolean>;
  initialOpenPlugin: PluginId | null;
  initialTelemetryTab?: TelemetryTab | null;
  onConsumedInitialPlugin: () => void;
  morphFromUltra: UltraMorphGeometry | null;
  collapseTargetWidth: number;
  externalCollapseSeq: number;
  onReportBarWidth: (width: number) => void;
  onFinishCollapseToUltra: (finalWidth: number) => void;
  onNotifyWheelToggleAttempt: () => boolean;
}

const DynamicIslandActiveWorkspace: React.FC<ActiveWorkspaceProps> = ({
  effectiveTheme,
  appearancePrefs,
  mediaPrefs,
  onUpdateMediaPrefs,
  weatherPrefs,
  onUpdateWeatherPrefs,
  pomodoroPrefs,
  pomodoro,
  onPomodoroToggleRunning,
  onPomodoroReset,
  onPomodoroSwitchPhase,
  onPomodoroSetCustomMinutes,
  pomodoroFocusTarget,
  onPomodoroSelectTarget,
  pomodoroEyeBreakEnabled,
  onPomodoroToggleEyeBreak,
  pomodoroEyeBreakDue,
  pomodoroEyeBreakSecondsLeft,
  onPomodoroStartEyeBreak,
  onPomodoroDismissEyeBreak,
  webRadio,
  volumeState,
  systemHud,
  triggerSystemHud,
  volumeHudSuppressedRef,
  collapsingHudSuppressedRef,
  initialOpenPlugin,
  initialTelemetryTab = null,
  onConsumedInitialPlugin,
  morphFromUltra,
  collapseTargetWidth,
  externalCollapseSeq,
  onReportBarWidth,
  onFinishCollapseToUltra,
  onNotifyWheelToggleAttempt,
}) => {
  const [plugins, setPlugins] = useState<PluginConfig[]>(loadSavedPlugins);
  const [hoveredPlugin, setHoveredPlugin] = useState<PluginId | null>(null);
  const [pinnedPlugin, setPinnedPlugin] = useState<PluginId | null>(
    initialOpenPlugin
  );
  const pinnedPluginRef = useRef<PluginId | null>(initialOpenPlugin);
  pinnedPluginRef.current = pinnedPlugin;
  const [liveActivityPlugin, setLiveActivityPlugin] = useState<PluginId | null>(
    null
  );
  const [draggingPluginId, setDraggingPluginId] = useState<PluginId | null>(
    null
  );
  const [dragOffsetX, setDragOffsetX] = useState<number>(0);

  const [iconsRowWidth, setIconsRowWidth] = useState<number>(420);
  const [liveWidth, setLiveWidth] = useState<number>(
    morphFromUltra ? morphFromUltra.width : 420
  );
  const [contentHeight, setContentHeight] = useState<number>(0);
  const [liveHeight, setLiveHeight] = useState<number>(
    morphFromUltra ? morphFromUltra.height : COLLAPSED_HEIGHT
  );
  const [overflowOpen, setOverflowOpen] = useState<boolean>(false);
  const [isCollapsingToUltra, setIsCollapsingToUltra] = useState<boolean>(false);
  const [isEnteringFromUltra, setIsEnteringFromUltra] = useState<boolean>(
    Boolean(morphFromUltra)
  );
  const [telemetryTab, setTelemetryTab] = useState<TelemetryTab>("sysmon");
  const [barBehaviorPrefs, setBarBehaviorPrefs] =
    useState<BarBehaviorPreferences>(() =>
      loadSavedJson(BAR_BEHAVIOR_PREFS_KEY, DEFAULT_BAR_BEHAVIOR_PREFS)
    );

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
  const [dashboardPrefs, setDashboardPrefs] = useState<DashboardPreferences>(
    () => loadSavedJson(DASHBOARD_PREFS_KEY, DEFAULT_DASHBOARD_PREFS)
  );
  const [quickActionsPrefs, setQuickActionsPrefs] =
    useState<QuickActionsPreferences>(() =>
      loadSavedJson(QUICKACTIONS_PREFS_KEY, DEFAULT_QUICKACTIONS_PREFS)
    );
  const [translatorPrefs, setTranslatorPrefs] =
    useState<TranslatorPreferences>(() =>
      loadSavedJson(TRANSLATOR_PREFS_KEY, DEFAULT_TRANSLATOR_PREFS)
    );

  const activePlugin: PluginId | null =
    pinnedPlugin ?? hoveredPlugin ?? liveActivityPlugin;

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
  const { btDevices, btLoaded, isRefreshingBt, refreshBt } = useBluetoothBattery();
  const {
    quickActions,
    actionError: quickActionError,
    busyAction: quickBusyAction,
    refreshQuickActions,
    toggleBluetooth,
    toggleWifi,
    toggleAirplaneMode,
    emptyRecycleBin,
    runSystemAction,
  } = useQuickActions();
  const {
    notes,
    addItem: addNoteItem,
    toggleDone: toggleNoteDone,
    togglePin: toggleNotePin,
    setItemTag: setNoteTag,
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
  } = volumeState;

  const { weather, setCity, refresh } = useWeather(weatherPrefs.city);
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
    updateCalendarEvent,
    deleteCalendarEvent,
    openUrl,
  } = useGoogleWorkspace();
  const {
    recentFiles,
    isRefreshing: isRefreshingRecentFiles,
    refreshRecentFiles,
    openFile: openRecentLocalFile,
    openFileLocation: openRecentLocalFileLocation,
  } = useRecentFiles();
  const isClipboardEnabledRef = useRef<boolean>(true);
  isClipboardEnabledRef.current = plugins.some(
    (p) => p.id === "clipboard" && p.enabled
  );

  const handleDropDragEnterBar = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (dropShelfPrefs.autoOpenOnDrag && isClipboardEnabledRef.current) {
      setHoveredPlugin("clipboard");
    }
  }, [dropShelfPrefs.autoOpenOnDrag]);
  const handleDropFilesDropped = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (isClipboardEnabledRef.current) {
      setHoveredPlugin(null);
      setPinnedPlugin("clipboard");
    }
  }, []);
  const handleFileToolsDropped = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setHoveredPlugin(null);
    setPinnedPlugin("filetools");
  }, []);
  const {
    shelf: dropShelf,
    isDragOverBar,
    isBusy: isDropShelfBusy,
    feedbackMsg: dropShelfFeedback,
    errorMsg: dropShelfError,
    pickFiles: pickFilesForDropShelf,
    addPaths: addPathsToDropShelf,
    removeItem: removeDropShelfItem,
    clearShelf: clearDropShelf,
    openItem: openDropShelfItem,
    revealItem: revealDropShelfItem,
    copyFilesToClipboard: copyDropShelfToClipboard,
    createZipArchive: createDropShelfZip,
    setClearOnExit: setDropShelfClearOnExit,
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
    ocrBusy,
    ocrFeedback,
    refreshScreenshots,
    captureNow,
    openFile: openScreenshotFile,
    deleteFile: deleteScreenshotFile,
    openFolder: openScreenshotsFolder,
    copyToClipboard: copyScreenshotToClipboard,
    extractTextFromScreenshot,
  } = useScreenshots();
  const {
    clipboard,
    feedbackId: clipboardFeedbackId,
    triggerItem: triggerClipboardItem,
    togglePin: togglePinClipboardItem,
    deleteItem: deleteClipboardItem,
    clearHistory: clearClipboardHistory,
  } = useClipboard();
  const handleLanFileReceivedRef = useRef<(fileName: string) => void>(() => {});
  const {
    lanShareStatus,
    lanShareBusy,
    lanShareError,
    lanShareRemainingSec,
    startLanShare,
    stopLanShare,
  } = useLanShare({
    onFileReceived: (fileName) => handleLanFileReceivedRef.current(fileName),
  });
  const handleUpdateTranslatorPrefs = useCallback(
    (patch: Partial<TranslatorPreferences>) => {
      setTranslatorPrefs((prev) => {
        const next = { ...prev, ...patch };
        savePrefJson(TRANSLATOR_PREFS_KEY, next);
        return next;
      });
    },
    []
  );
  const translator = useTranslator(translatorPrefs, handleUpdateTranslatorPrefs);

  const notchRef = useRef<HTMLDivElement>(null);
  const iconsRowRef = useRef<HTMLDivElement>(null);
  const [expandedInnerEl, setExpandedInnerEl] = useState<HTMLDivElement | null>(
    null
  );
  const closeTimerRef = useRef<number | null>(null);
  const liveActivityTimerRef = useRef<number | null>(null);
  const isPointerInsideRef = useRef<boolean>(false);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 960
  );
  const notchSpotlightRef = useRef<SVGCircleElement>(null);
  const notchRimGradRef = useRef<SVGRadialGradientElement>(null);
  const notchRimPathRef = useRef<SVGPathElement>(null);
  const notchSpotlightRafRef = useRef<number | null>(null);
  const activeEarRRef = useRef<number>(EAR_RADIUS);
  const backdropDomRef = useRef<NotchBackdropDomHandle | null>(null);
  const expandedClipRef = useRef<HTMLDivElement>(null);
  const lastLiveGeomRef = useRef<NotchBackdropDomGeom | null>(null);
  const isAnimatingGeomRef = useRef<boolean>(false);
  const didHideBackdropForMotionRef = useRef<boolean>(false);
  const blurSettledFramesRef = useRef<number>(0);
  const syncLiveFrameRef = useRef<((forceCommitState?: boolean) => boolean) | null>(null);
  const prevActivePluginRef = useRef<PluginId | null>(initialOpenPlugin);
  const switchedWhileOpenRef = useRef<boolean>(false);
  const prevCollapsedWidthRef = useRef<number>(420);
  const [isBarWidthResizing, setIsBarWidthResizing] = useState<boolean>(false);
  const barWidthResizeTimerRef = useRef<number | null>(null);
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
  const isCollapsingRef = useRef<boolean>(false);
  const collapseTimerRef = useRef<number | null>(null);
  const enterMorphTimerRef = useRef<number | null>(null);
  const wheelAccumRef = useRef<number>(0);
  const wheelResetTimerRef = useRef<number | null>(null);
  const wheelSqueezeActiveRef = useRef<boolean>(false);
  const wheelTransformResetTimerRef = useRef<number | null>(null);
  const lastExternalCollapseSeqRef = useRef<number>(externalCollapseSeq);
  const finishCollapseRef = useRef(onFinishCollapseToUltra);
  finishCollapseRef.current = onFinishCollapseToUltra;
  const reportBarWidthRef = useRef(onReportBarWidth);
  reportBarWidthRef.current = onReportBarWidth;
  const collapseTargetWidthRef = useRef(collapseTargetWidth);
  collapseTargetWidthRef.current = collapseTargetWidth;
  const animationsEnabledRef = useRef(appearancePrefs.animationsEnabled);
  animationsEnabledRef.current = appearancePrefs.animationsEnabled;

  const clearLiveActivityTimer = useCallback(() => {
    if (liveActivityTimerRef.current !== null) {
      window.clearTimeout(liveActivityTimerRef.current);
      liveActivityTimerRef.current = null;
    }
  }, []);

  const resetWheelSqueeze = useCallback((animated: boolean) => {
    wheelAccumRef.current = 0;
    wheelSqueezeActiveRef.current = false;
    if (wheelResetTimerRef.current !== null) {
      window.clearTimeout(wheelResetTimerRef.current);
      wheelResetTimerRef.current = null;
    }
    if (wheelTransformResetTimerRef.current !== null) {
      window.clearTimeout(wheelTransformResetTimerRef.current);
      wheelTransformResetTimerRef.current = null;
    }
    const el = notchRef.current;
    if (el) {
      el.style.transition = animated
        ? "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)"
        : "";
      el.style.transform = "";
      if (animated) {
        wheelTransformResetTimerRef.current = window.setTimeout(() => {
          wheelTransformResetTimerRef.current = null;
          if (notchRef.current && !wheelSqueezeActiveRef.current) {
            notchRef.current.style.transition = "";
            syncLiveFrameRef.current?.(true);
          }
        }, 230);
      }
    }
  }, []);

  const beginSmoothCollapseToUltra = useCallback(() => {
    if (isCollapsingRef.current) return;
    isCollapsingRef.current = true;
    collapsingHudSuppressedRef.current = true;
    resetWheelSqueeze(false);
    if (enterMorphTimerRef.current !== null) {
      window.clearTimeout(enterMorphTimerRef.current);
      enterMorphTimerRef.current = null;
    }
    setIsEnteringFromUltra(false);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    clearLiveActivityTimer();
    setOverflowOpen(false);
    setHoveredPlugin(null);
    setPinnedPlugin(null);
    setLiveActivityPlugin(null);
    if (notchSpotlightRafRef.current !== null) {
      window.cancelAnimationFrame(notchSpotlightRafRef.current);
      notchSpotlightRafRef.current = null;
    }
    notchSpotlightRef.current?.setAttribute("opacity", "0");
    notchRimPathRef.current?.setAttribute("opacity", "0");

    const finalTargetW = Math.max(74, Math.min(720, collapseTargetWidthRef.current));
    if (!animationsEnabledRef.current) {
      finishCollapseRef.current(finalTargetW);
      return;
    }

    setIsCollapsingToUltra(true);
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current);
    }
    collapseTimerRef.current = window.setTimeout(() => {
      collapseTimerRef.current = null;
      finishCollapseRef.current(finalTargetW);
    }, ULTRA_COLLAPSE_COMMIT_MS);
  }, [clearLiveActivityTimer, resetWheelSqueeze]);

  useEffect(() => {
    if (!morphFromUltra) return;
    if (!appearancePrefs.animationsEnabled) {
      setIsEnteringFromUltra(false);
      return;
    }
    setIsEnteringFromUltra(true);
    enterMorphTimerRef.current = window.setTimeout(() => {
      enterMorphTimerRef.current = null;
      setIsEnteringFromUltra(false);
    }, 430);
    return () => {
      if (enterMorphTimerRef.current !== null) {
        window.clearTimeout(enterMorphTimerRef.current);
        enterMorphTimerRef.current = null;
      }
    };
  }, [morphFromUltra, appearancePrefs.animationsEnabled]);

  useEffect(() => {
    if (externalCollapseSeq !== lastExternalCollapseSeqRef.current) {
      lastExternalCollapseSeqRef.current = externalCollapseSeq;
      beginSmoothCollapseToUltra();
    }
  }, [externalCollapseSeq, beginSmoothCollapseToUltra]);

  useEffect(() => {
    return () => {
      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
      }
      if (enterMorphTimerRef.current !== null) {
        window.clearTimeout(enterMorphTimerRef.current);
      }
      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
      }
      if (wheelTransformResetTimerRef.current !== null) {
        window.clearTimeout(wheelTransformResetTimerRef.current);
      }
    };
  }, []);

  handleLanFileReceivedRef.current = (fileName: string) => {
    triggerSystemHud({ kind: "lanShare", label: `Ricevuto: ${fileName}` }, 2600);
  };

  // Mantiene sincronizzati i flag di soppressione HUD letti dal componente radice
  useEffect(() => {
    return () => {
      volumeHudSuppressedRef.current = false;
      collapsingHudSuppressedRef.current = false;
    };
  }, [volumeHudSuppressedRef, collapsingHudSuppressedRef]);

  // HUD luminosità e collegamento/scollegamento alimentazione elettrica
  const prevBatteryHudRef = useRef<{
    brightness: number | null;
    plugged: boolean;
  } | null>(null);
  useEffect(() => {
    if (!battery) return;
    const plugged = Boolean(battery.isPluggedIn || battery.isCharging);
    const bright =
      typeof battery.brightnessPercent === "number" &&
      Number.isFinite(battery.brightnessPercent)
        ? Math.round(battery.brightnessPercent)
        : null;
    const prev = prevBatteryHudRef.current;
    prevBatteryHudRef.current = { brightness: bright, plugged };
    if (!prev) return;
    if (activePlugin === "sysmon" && telemetryTab === "battery") return;

    if (battery.hasBattery && prev.plugged !== plugged) {
      triggerSystemHud(
        {
          kind: "power",
          label: plugged ? "Rete elettrica" : "Su batteria",
          valuePercent: battery.percent,
          active: plugged,
        },
        2200
      );
    } else if (bright !== null && prev.brightness !== null && prev.brightness !== bright) {
      triggerSystemHud(
        { kind: "brightness", label: "Luminosità", valuePercent: bright },
        1550
      );
    }
  }, [battery, activePlugin, telemetryTab, triggerSystemHud]);

  // HUD batteria periferiche Bluetooth (nuova connessione o soglia <= 20%, solo dopo il primo load)
  const prevBtMapRef = useRef<Map<string, number> | null>(null);
  useEffect(() => {
    if (!btLoaded) return;
    const nextMap = new Map(btDevices.map((d) => [d.id, d.percent]));
    const prevMap = prevBtMapRef.current;
    prevBtMapRef.current = nextMap;
    if (!prevMap) return;
    if (activePlugin === "sysmon" && telemetryTab === "battery") return;

    for (const dev of btDevices) {
      const prevPct = prevMap.get(dev.id);
      if (prevPct === undefined) {
        triggerSystemHud(
          { kind: "btBattery", label: dev.name, valuePercent: dev.percent },
          2200
        );
        break;
      }
      if (prevPct > 20 && dev.percent <= 20) {
        triggerSystemHud(
          { kind: "btBattery", label: `${dev.name} scarico`, valuePercent: dev.percent },
          2600
        );
        break;
      }
    }
  }, [btDevices, btLoaded, activePlugin, telemetryTab, triggerSystemHud]);

  // Auto-rimozione opzionale delle voci sensibili (OTP, chiavi, password) dagli Appunti
  useEffect(() => {
    const ttlMinutes = clipboardPrefs.autoClearSensitiveMinutes ?? 0;
    if (ttlMinutes <= 0 || clipboard.items.length === 0) return;

    const sweep = () => {
      const sensMap = new Map(
        clipboard.items.map((it) => [
          it.id,
          it.itemType === "image" ? null : detectSensitiveClipboardText(it.text),
        ])
      );
      const nowSec = Math.floor(Date.now() / 1000);
      const expired = findExpiredSensitiveItemIds(
        clipboard.items,
        nowSec,
        ttlMinutes,
        sensMap
      );
      for (const id of expired) {
        deleteClipboardItem(id);
      }
    };

    sweep();
    const timer = window.setInterval(sweep, 15_000);
    return () => window.clearInterval(timer);
  }, [clipboardPrefs.autoClearSensitiveMinutes, clipboard.items, deleteClipboardItem]);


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
      if (initialTelemetryTab) {
        setTelemetryTab(initialTelemetryTab);
      }
      setPinnedPlugin(initialOpenPlugin);
      // Evita che l'hover immediato sulla nuova riga icone sovrascriva il pannello della pillola selezionata
      suppressHoverUntilRef.current = Date.now() + 750;
      onConsumedInitialPlugin();
    }
  }, [initialOpenPlugin, initialTelemetryTab, onConsumedInitialPlugin, clearLiveActivityTimer]);

  // Ascolta scorciatoie da tastiera globali Win32 (Alt+V Appunti, Alt+N Note)
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen<string>("hotkey:open-plugin", (event) => {
      const raw = event.payload;
      const target = (
        raw === "dropshelf"
          ? "clipboard"
          : raw === "pomodoro"
          ? "notes"
          : raw === "network" || raw === "battery"
          ? "sysmon"
          : raw
      ) as PluginId;
      if (raw === "network" || raw === "battery") {
        setTelemetryTab(raw);
      }
      if (target) {
        setOverflowOpen(false);
        clearLiveActivityTimer();
        setLiveActivityPlugin(null);
        setHoveredPlugin(null);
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
      setIsBarWidthResizing(true);
      if (barWidthResizeTimerRef.current !== null) {
        window.clearTimeout(barWidthResizeTimerRef.current);
      }
      barWidthResizeTimerRef.current = window.setTimeout(() => {
        barWidthResizeTimerRef.current = null;
        setIsBarWidthResizing(false);
      }, 280);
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
      setBarBehaviorPrefs(
        loadSavedJson(BAR_BEHAVIOR_PREFS_KEY, DEFAULT_BAR_BEHAVIOR_PREFS)
      );
      setDashboardPrefs(
        loadSavedJson(DASHBOARD_PREFS_KEY, DEFAULT_DASHBOARD_PREFS)
      );
      setQuickActionsPrefs(
        loadSavedJson(QUICKACTIONS_PREFS_KEY, DEFAULT_QUICKACTIONS_PREFS)
      );
      setTranslatorPrefs(
        loadSavedJson(TRANSLATOR_PREFS_KEY, DEFAULT_TRANSLATOR_PREFS)
      );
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
  // 1. Cambio brano su Media Player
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
      triggerLiveActivity("notes");
    }
  }, [
    pomodoro.isRunning,
    pomodoro.secondsLeft,
    pomodoro.totalSeconds,
    pomodoro.completedSessions,
    liveActivityPrefs.pomodoroComplete,
    triggerLiveActivity,
  ]);

  // 3. Riunione/Evento Google Calendar imminente (anticipo configurabile 2/5/10/15 min)
  const alertedEventsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!google.authenticated || !liveActivityPrefs.calendarAlert) return;
    const leadMins = calendarPrefs.reminderMinutes ?? 2;
    for (const ev of google.events) {
      if (
        !ev.isPast &&
        !ev.isAllDay &&
        ev.startsInMinutes !== null &&
        ev.startsInMinutes >= 0 &&
        ev.startsInMinutes <= leadMins &&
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
    calendarPrefs.reminderMinutes,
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

  // 4B. Switch automatico profilo energetico al cambio alimentazione CA / Batteria
  const lastPluggedStateRef = useRef<boolean | null>(null);
  useEffect(() => {
    if (!battery || !battery.hasBattery) return;
    const isPlugged = Boolean(battery.isPluggedIn || battery.isCharging);
    if (lastPluggedStateRef.current === null) {
      lastPluggedStateRef.current = isPlugged;
      return;
    }
    if (lastPluggedStateRef.current !== isPlugged) {
      lastPluggedStateRef.current = isPlugged;
      if (batteryPrefs.autoSwitchProfiles) {
        const desired = isPlugged
          ? batteryPrefs.preferredAcProfile
          : batteryPrefs.preferredBatteryProfile;
        if (desired && desired !== battery.powerProfile) {
          selectPowerProfile(desired);
        }
      }
    }
  }, [
    battery,
    batteryPrefs.autoSwitchProfiles,
    batteryPrefs.preferredAcProfile,
    batteryPrefs.preferredBatteryProfile,
    selectPowerProfile,
  ]);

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
      setTelemetryTab("battery");
      triggerLiveActivity("sysmon");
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
      setOverflowOpen(false);
    }, 180);
  };

  const handleIconEnter = (id: PluginId) => {
    if (isCollapsingRef.current) return;
    if (dragSessionRef.current?.activated) return;
    if (Date.now() < suppressHoverUntilRef.current) return;
    clearCloseTimer();
    // Se un pannello è aperto e fissato, il passaggio del mouse sulle altre icone non deve chiuderlo né aprirle
    if (pinnedPluginRef.current) return;
    clearLiveActivityTimer();
    setLiveActivityPlugin(null);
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

  const handleIconContextAction = (pluginId: PluginId) => {
    switch (pluginId) {
      case "volume":
        if (volume) toggleMute();
        break;
      case "media":
        if (webRadio.activeStation) {
          if (!webRadio.isPlaying && !webRadio.isBuffering && media?.isPlaying) {
            togglePlayPause();
          }
          webRadio.togglePlayPauseRadio();
        } else {
          togglePlayPause();
        }
        break;
      case "meetings":
        toggleMicMute();
        break;
      case "notes":
        onPomodoroToggleRunning();
        break;
      case "screenshot":
        handleTriggerCapture();
        break;
      case "clipboard":
        if (clipboard.items.length > 0) {
          handleTriggerClipboard(clipboard.items[0].id, true);
        }
        break;
      case "weather":
        refresh();
        break;
      case "drive":
        refreshRecentFiles();
        if (google.authenticated) refreshGoogle();
        break;
      case "calendar":
        if (google.authenticated) refreshGoogle();
        break;
      case "whatsapp":
        refreshWhatsApp();
        break;
      case "dashboard":
        refresh();
        if (google.authenticated) refreshGoogle();
        refreshWhatsApp();
        refreshQuickActions();
        break;
      case "quickactions":
        refreshQuickActions();
        break;
      default:
        setHoveredPlugin(null);
        setPinnedPlugin((prev) => (prev === pluginId ? null : pluginId));
        break;
    }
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

  const enabledPlugins = plugins.filter((p) => p.enabled);
  const visibleEnabledPlugins = enabledPlugins.filter((p) => {
    if (
      p.id === "meetings" &&
      barBehaviorPrefs.autoHideMeetingsWhenIdle &&
      !meetings.micInUse &&
      !meetings.cameraInUse &&
      activePlugin !== "meetings"
    ) {
      return false;
    }
    return true;
  });

  const maxVisibleIcons = barBehaviorPrefs.maxVisibleBarIcons;
  const hasOverflowIcons =
    maxVisibleIcons > 0 && visibleEnabledPlugins.length > maxVisibleIcons;
  const primaryBarPlugins = hasOverflowIcons
    ? visibleEnabledPlugins.slice(0, maxVisibleIcons)
    : visibleEnabledPlugins;
  const overflowBarPlugins = hasOverflowIcons
    ? visibleEnabledPlugins.slice(maxVisibleIcons)
    : [];
  const isOverflowDrawerVisible =
    hasOverflowIcons && overflowOpen && !activePlugin;
  volumeHudSuppressedRef.current = activePlugin === "volume";
  collapsingHudSuppressedRef.current = isCollapsingToUltra;

  // Misura larghezza della riga icone indipendentemente dal cambio pannello in hover
  useEffect(() => {
    const measureIconsRow = () => {
      if (isCollapsingRef.current || wheelSqueezeActiveRef.current) return;
      if (iconsRowRef.current) {
        const w = Math.ceil(iconsRowRef.current.scrollWidth);
        if (w > 0) {
          // Ignora micro-variazioni da 1px (es. cambio cifre badge/orologio) per mantenere ferma la barra
          setIconsRowWidth((prev) => (Math.abs(prev - w) >= 2 ? w : prev));
          reportBarWidthRef.current(Math.max(96, w));
        }
      }
    };

    measureIconsRow();
    const ro = new ResizeObserver(measureIconsRow);
    if (iconsRowRef.current) ro.observe(iconsRowRef.current);

    return () => ro.disconnect();
  }, [primaryBarPlugins.length, hasOverflowIcons, plugins]);

  // Misura altezza del solo pannello espanso attivo
  useEffect(() => {
    const measureExpanded = () => {
      if (isCollapsingRef.current || wheelSqueezeActiveRef.current) return;
      if ((activePlugin || isOverflowDrawerVisible) && expandedInnerEl) {
        const h = Math.ceil(expandedInnerEl.offsetHeight);
        if (h > 0) {
          setContentHeight((prev) => (prev !== h ? h : prev));
        }
      } else if (!activePlugin && !isOverflowDrawerVisible) {
        setContentHeight((prev) => (prev === 0 ? prev : 0));
      }
    };

    measureExpanded();
    if (!expandedInnerEl || (!activePlugin && !isOverflowDrawerVisible)) {
      return;
    }
    const ro = new ResizeObserver(measureExpanded);
    ro.observe(expandedInnerEl);

    return () => ro.disconnect();
  }, [activePlugin, isOverflowDrawerVisible, expandedInnerEl]);

  useEffect(() => {
    const prev = prevActivePluginRef.current;
    if (!activePlugin) {
      switchedWhileOpenRef.current = false;
    } else if (prev && prev !== activePlugin) {
      switchedWhileOpenRef.current = true;
    } else if (!prev) {
      switchedWhileOpenRef.current = false;
    }
    prevActivePluginRef.current = activePlugin;
  }, [activePlugin]);

  useEffect(() => {
    return () => {
      if (notchSpotlightRafRef.current !== null) {
        window.cancelAnimationFrame(notchSpotlightRafRef.current);
        notchSpotlightRafRef.current = null;
      }
      if (barWidthResizeTimerRef.current !== null) {
        window.clearTimeout(barWidthResizeTimerRef.current);
        barWidthResizeTimerRef.current = null;
      }
    };
  }, []);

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

  const { refreshConfigStatus: refreshTranslatorConfigStatus } = translator;
  useEffect(() => {
    if (activePlugin === "translator") {
      void refreshTranslatorConfigStatus();
    }
  }, [activePlugin, refreshTranslatorConfigStatus]);


  const getTabWidth = (pluginId: PluginId): number =>
    getPluginTabWidth(
      pluginId,
      mediaPrefs,
      Math.max(260, viewportWidth - EAR_RADIUS * 2 - 8)
    );

  // Larghezza adattiva: da chiusa occupa solo la riga icone reale, espandendosi orizzontalmente solo quando serve
  const collapsedWidth = Math.max(96, iconsRowWidth);

  useEffect(() => {
    const prevW = prevCollapsedWidthRef.current;
    prevCollapsedWidthRef.current = collapsedWidth;
    if (prevW === collapsedWidth) return;
    if (isCollapsingToUltra || isEnteringFromUltra) return;
    if (activePlugin) return;
    setIsBarWidthResizing(true);
    if (barWidthResizeTimerRef.current !== null) {
      window.clearTimeout(barWidthResizeTimerRef.current);
    }
    barWidthResizeTimerRef.current = window.setTimeout(() => {
      barWidthResizeTimerRef.current = null;
      setIsBarWidthResizing(false);
    }, 240);
  }, [collapsedWidth, activePlugin, isCollapsingToUltra, isEnteringFromUltra]);
  const safeCollapseW = Math.max(74, Math.min(720, collapseTargetWidth));
  const targetWidth = isCollapsingToUltra
    ? safeCollapseW
    : activePlugin
    ? Math.max(collapsedWidth, getTabWidth(activePlugin))
    : isOverflowDrawerVisible
    ? Math.max(collapsedWidth, 300)
    : collapsedWidth;
  const targetHeight = isCollapsingToUltra
    ? ULTRA_COMPACT_HEIGHT
    : (activePlugin || isOverflowDrawerVisible) && contentHeight > 0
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
    setDropShelfClearOnExit(Boolean(dropShelfPrefs.clearOnExit));
  }, [dropShelfPrefs.clearOnExit, setDropShelfClearOnExit]);

  useEffect(() => {
    if (activePlugin === "sysmon" && telemetryTab === "sysmon") {
      invoke("set_sysmon_detailed_active", { active: true }).catch(() => {});
      return () => {
        invoke("set_sysmon_detailed_active", { active: false }).catch(() => {});
      };
    }
  }, [activePlugin, telemetryTab]);

  useEffect(() => {
    if (activePlugin === "sysmon" && telemetryTab === "battery") {
      invoke("set_battery_detailed_active", { active: true }).catch(() => {});
      return () => {
        invoke("set_battery_detailed_active", { active: false }).catch(() => {});
      };
    }
  }, [activePlugin, telemetryTab]);

  useEffect(() => {
    if (activePlugin === "screenshot") {
      invoke("set_screenshot_detailed_active", { active: true }).catch(() => {});
      return () => {
        invoke("set_screenshot_detailed_active", { active: false }).catch(() => {});
      };
    }
  }, [activePlugin]);

  useEffect(() => {
    if (activePlugin === "drive") {
      invoke("set_recent_files_detailed_active", { active: true }).catch(() => {});
      return () => {
        invoke("set_recent_files_detailed_active", { active: false }).catch(() => {});
      };
    }
  }, [activePlugin]);

  useEffect(() => {
    if (activePlugin === "whatsapp") {
      invoke("set_whatsapp_detailed_active", { active: true }).catch(() => {});
      return () => {
        invoke("set_whatsapp_detailed_active", { active: false }).catch(() => {});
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
    if (isMediaOpen) {
      autoSyncIconsIfNeeded();
    }
  }, [activePlugin, autoSyncIconsIfNeeded, setMetadataPanelActive]);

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
    if (activePlugin === "sysmon" && telemetryTab === "network") {
      invoke("set_network_detailed_active", { active: true }).catch(() => {});
      return () => {
        invoke("set_network_detailed_active", { active: false }).catch(() => {});
      };
    }
  }, [activePlugin, telemetryTab]);

  const lastSentBoundsRef = useRef<{
    x: number;
    width: number;
    height: number;
  }>({ x: -1, width: -1, height: -1 });
  const lastSentBackdropRef = useRef<{
    x: number;
    width: number;
    height: number;
    ear: number;
    bot: number;
    opacity: number;
    visible: boolean;
  }>({ x: -1, width: -1, height: -1, ear: -1, bot: -1, opacity: -1, visible: false });
  const nativeAcrylicVisible = Boolean(
    (appearancePrefs.nativeAcrylic ?? true) &&
      isNativeAcrylicOpacityActive(appearancePrefs.barOpacity)
  );
  const currentFillOpacity = Math.min(
    1,
    Math.max(
      0,
      Number.isFinite(appearancePrefs.barOpacity)
        ? Math.round(appearancePrefs.barOpacity) / 100
        : 1
    )
  );

  syncLiveFrameRef.current = (forceCommitState = false): boolean => {
    const el = notchRef.current;
    if (!el) return true;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0 || rect.width <= 0) return false;

    const minH =
      isCollapsingToUltra || isEnteringFromUltra || rect.height < COLLAPSED_HEIGHT
        ? ULTRA_COMPACT_HEIGHT
        : COLLAPSED_HEIGHT;
    const roundedH = Math.round(rect.height);
    const roundedInnerW = Math.round(rect.width);
    const safeLiveW = Math.max(74, roundedInnerW);
    const safeLiveH = Math.max(minH, roundedH);
    const curEarR = interpolateNotchWingWidth(safeLiveH);
    const curFootInset = interpolateNotchFootInset(safeLiveH);
    const geomNow = buildNotchSCurveGeometry(
      safeLiveW,
      safeLiveH,
      curEarR,
      BOTTOM_RADIUS,
      curFootInset
    );
    const curBotR = safeLiveH > COLLAPSED_HEIGHT ? BOTTOM_RADIUS : 0;

    // Aggiornamento sincrono diretto dei nodi DOM nello stesso frame (0 lag dietro motion.div)
    const domGeom: NotchBackdropDomGeom = {
      svgW: geomNow.svgW,
      svgH: safeLiveH,
      safeW: safeLiveW,
      activeEarR: curEarR,
      activeBotR: geomNow.activeBottomRadius,
      fillPath: geomNow.fillPath,
      strokePath: geomNow.strokePath,
      innerRimPath: geomNow.innerRimPath,
    };
    activeEarRRef.current = curEarR;
    lastLiveGeomRef.current = domGeom;
    backdropDomRef.current?.applyGeometry(domGeom);
    if (expandedClipRef.current) {
      expandedClipRef.current.style.maxHeight = `${Math.max(
        0,
        roundedH - COLLAPSED_HEIGHT
      )}px`;
    }

    const nextW = Math.round(roundedInnerW + curEarR * 2);
    const nextX = Math.round(rect.left + rect.width / 2 - nextW / 2);
    const prevB = lastSentBoundsRef.current;

    if (
      Math.abs(prevB.x - nextX) >= 1 ||
      Math.abs(prevB.width - nextW) >= 1 ||
      Math.abs(prevB.height - roundedH) >= 1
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

    const settled =
      Math.abs(rect.height - targetHeight) < 0.5 &&
      Math.abs(rect.width - targetWidth) < 0.5;
    const nearSettled =
      Math.abs(rect.height - targetHeight) <= 1.5 &&
      Math.abs(rect.width - targetWidth) <= 1.5 &&
      !wheelSqueezeActiveRef.current;
    isAnimatingGeomRef.current = !settled;

    if (nearSettled) {
      blurSettledFramesRef.current = Math.min(12, blurSettledFramesRef.current + 1);
    } else {
      blurSettledFramesRef.current = 0;
    }

    const prevA = lastSentBackdropRef.current;
    if (!nativeAcrylicVisible || !nearSettled) {
      // Sospende la sfocatura nativa durante l'animazione (zero IPC/SetPath per-frame, zero GPU spike)
      if (prevA.visible) {
        if (nativeAcrylicVisible) {
          didHideBackdropForMotionRef.current = true;
        } else {
          didHideBackdropForMotionRef.current = false;
        }
        lastSentBackdropRef.current = {
          ...prevA,
          visible: false,
        };
        invoke("update_notch_backdrop_geometry", {
          geom: {
            x: nextX,
            y: 0,
            width: nextW,
            height: roundedH,
            earRadius: curEarR,
            bottomRadius: curBotR,
            opacity: 0,
            fadeIn: false,
            visible: false,
          },
        }).catch(() => {});
      }
    } else {
      const finalH = Math.max(minH, Math.round(targetHeight));
      const finalInnerW = Math.max(74, Math.round(targetWidth));
      const finalEarR = interpolateNotchWingWidth(finalH);
      const finalBotR = finalH > COLLAPSED_HEIGHT ? BOTTOM_RADIUS : 0;
      const finalW = Math.round(finalInnerW + finalEarR * 2);
      const finalX = Math.round(rect.left + rect.width / 2 - finalW / 2);

      const readyToShow =
        prevA.visible ||
        !appearancePrefs.animationsEnabled ||
        forceCommitState ||
        blurSettledFramesRef.current >= 2;
      const changed =
        !prevA.visible ||
        Math.abs(prevA.x - finalX) >= 1 ||
        Math.abs(prevA.width - finalW) >= 1 ||
        Math.abs(prevA.height - finalH) >= 1 ||
        Math.abs(prevA.ear - finalEarR) >= 0.5 ||
        Math.abs(prevA.bot - finalBotR) >= 0.5 ||
        Math.abs(prevA.opacity - currentFillOpacity) >= 0.01;

      if (readyToShow && changed) {
        const shouldFadeIn =
          !prevA.visible &&
          appearancePrefs.animationsEnabled &&
          didHideBackdropForMotionRef.current;
        didHideBackdropForMotionRef.current = false;
        lastSentBackdropRef.current = {
          x: finalX,
          width: finalW,
          height: finalH,
          ear: finalEarR,
          bot: finalBotR,
          opacity: currentFillOpacity,
          visible: true,
        };
        invoke("update_notch_backdrop_geometry", {
          geom: {
            x: finalX,
            y: 0,
            width: finalW,
            height: finalH,
            earRadius: finalEarR,
            bottomRadius: finalBotR,
            opacity: currentFillOpacity,
            fadeIn: shouldFadeIn,
            visible: true,
          },
        }).catch(() => {});
      }
    }

    if (settled || forceCommitState) {
      setLiveHeight((prev) =>
        Math.abs(prev - roundedH) >= 1 ? roundedH : prev
      );
      setLiveWidth((prev) =>
        Math.abs(prev - roundedInnerW) >= 1 ? roundedInnerW : prev
      );
    }

    return settled;
  };

  // Se React ri-renderizza mentre motion.div sta animando, ripristina subito i path correnti prima del paint
  useLayoutEffect(() => {
    if (!isAnimatingGeomRef.current || !lastLiveGeomRef.current) return;
    backdropDomRef.current?.applyGeometry(lastLiveGeomRef.current);
    if (expandedClipRef.current) {
      expandedClipRef.current.style.maxHeight = `${Math.max(
        0,
        lastLiveGeomRef.current.svgH - COLLAPSED_HEIGHT
      )}px`;
    }
  });

  useEffect(() => {
    let rafId = 0;
    let cancelled = false;
    let framesAtTarget = 0;
    isAnimatingGeomRef.current = true;

    const syncGeometry = () => {
      if (cancelled) return;
      const vwNow = window.innerWidth;
      if (vwNow > 0) {
        setViewportWidth((prev) => (Math.abs(prev - vwNow) > 0.5 ? vwNow : prev));
      }
      const settled = syncLiveFrameRef.current?.(false) ?? false;
      if (settled) {
        framesAtTarget += 1;
      } else {
        framesAtTarget = 0;
      }

      // Ferma il loop rAF una volta raggiunta la quota finale a riposo
      if (framesAtTarget < 12) {
        rafId = window.requestAnimationFrame(syncGeometry);
      } else {
        isAnimatingGeomRef.current = false;
        syncLiveFrameRef.current?.(true);
      }
    };

    const handleResize = () => {
      framesAtTarget = 0;
      isAnimatingGeomRef.current = true;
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
  }, [targetWidth, targetHeight, activePlugin, nativeAcrylicVisible, currentFillOpacity, viewportWidth, appearancePrefs.barZoom, appearancePrefs.barZoomAuto]);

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
        (e) => !e.isPast && Boolean(e.meetLink) && e.dateIso >= todayIsoStr
      ) ??
      google.events.find((e) => !e.isPast && e.dateIso === todayIsoStr) ??
      null
    : null;

  const todayPomodoroEvents = useMemo(
    () =>
      google.authenticated
        ? pickTodayCalendarEvents(google.events, todayIsoStr, 8)
        : [],
    [google.authenticated, google.events, todayIsoStr]
  );

  const pendingNotesCount = notes.items.filter(
    (i) => i.isTodo && !i.done
  ).length;
  const gmailUnreadCount =
    google.authenticated && google.hasGmailAccess
      ? google.unreadMailCount ?? 0
      : 0;
  const gmailBadgeLabel =
    gmailUnreadCount > 99 ? "99+" : gmailUnreadCount > 9 ? "9+" : String(gmailUnreadCount);

  const isSwitchingOpenPanels =
    Boolean(activePlugin && prevActivePluginRef.current && prevActivePluginRef.current !== activePlugin) ||
    Boolean(activePlugin && switchedWhileOpenRef.current);

  const containerTransition = isCollapsingToUltra
    ? getUltraMorphTransition(appearancePrefs.animationsEnabled, "collapse")
    : isEnteringFromUltra
    ? getUltraMorphTransition(appearancePrefs.animationsEnabled, "expand")
    : isBarWidthResizing && !activePlugin
    ? appearancePrefs.animationsEnabled
      ? ({ duration: 0.18, ease: [0.22, 1, 0.36, 1] } as const)
      : ({ duration: 0 } as const)
    : isSwitchingOpenPanels
    ? appearancePrefs.animationsEnabled
      ? ({ type: "spring", stiffness: 520, damping: 44, mass: 0.7 } as const)
      : ({ duration: 0 } as const)
    : getContainerTransition(
        appearancePrefs.animationsEnabled,
        appearancePrefs.motionPreset
      );

  const contentMotion = getContentMotionProps(
    appearancePrefs.animationsEnabled,
    appearancePrefs.motionPreset
  );
  const panelSwitchMotion = getPanelSwitchMotionProps(
    appearancePrefs.animationsEnabled
  );

  const minNotchH =
    isCollapsingToUltra || isEnteringFromUltra || liveHeight < COLLAPSED_HEIGHT
      ? ULTRA_COMPACT_HEIGHT
      : COLLAPSED_HEIGHT;
  const safeW = Math.max(74, liveWidth);
  const safeH = Math.max(minNotchH, liveHeight);
  const activeEarR = interpolateNotchWingWidth(safeH);
  activeEarRRef.current = activeEarR;
  const activeFootInset = interpolateNotchFootInset(safeH);
  const svgH = safeH;
  const notchGeom = buildNotchSCurveGeometry(
    safeW,
    svgH,
    activeEarR,
    BOTTOM_RADIUS,
    activeFootInset
  );
  const svgW = notchGeom.svgW;
  const activeBotR = notchGeom.activeBottomRadius;
  const notchFillPath = notchGeom.fillPath;
  const notchStrokePath = notchGeom.strokePath;
  const innerNotchRimPath = notchGeom.innerRimPath;

  const accentMeta = getAccentMeta(appearancePrefs.accentColor);
  const surfaceVisuals = resolveSurfaceVisuals(
    appearancePrefs.surfaceTheme,
    effectiveTheme,
    appearancePrefs.barOpacity
  );
  const baseNotchShadowFilter = resolveBarShadowFilter(
    appearancePrefs.barShadowIntensity,
    appearancePrefs.barShadowBlur,
    surfaceVisuals.fillOpacity,
    "main"
  );
  const notchShadowFilter = isDragOverBar
    ? `${baseNotchShadowFilter ? `${baseNotchShadowFilter} ` : ""}drop-shadow(0 6px 18px ${hexToRgba(
        accentMeta.hex,
        0.52
      )})`
    : baseNotchShadowFilter;
  const barTransparencyPct = opacityToTransparencyPercent(
    appearancePrefs.barOpacity
  );
  const isMidTransparency = barTransparencyPct >= 20 && barTransparencyPct < 50;
  const isHighTransparency = barTransparencyPct >= 50;
  const iconVisibility = useMemo(
    () =>
      resolveIconVisibility(
        appearancePrefs.barOpacity,
        surfaceVisuals.isDarkSurface,
        appearancePrefs.adaptiveIconVisibility ?? true
      ),
    [
      appearancePrefs.barOpacity,
      surfaceVisuals.isDarkSurface,
      appearancePrefs.adaptiveIconVisibility,
    ]
  );
  const iconVisibilityStyle = useMemo(
    () =>
      ({
        height: COLLAPSED_HEIGHT,
        "--wdi-bar-icon-stroke": String(iconVisibility.strokeWidth),
        "--wdi-bar-icon-stroke-bold": String(iconVisibility.strokeWidthBold),
        "--wdi-bar-icon-stroke-heavy": String(iconVisibility.strokeWidthHeavy),
        "--wdi-bar-icon-fill-opacity": String(iconVisibility.duotoneFillOpacity ?? 0.18),
        "--wdi-bar-icon-filter": iconVisibility.dropShadow ?? "none",
        "--wdi-bar-chip-bg": iconVisibility.chipBg ?? "transparent",
        "--wdi-bar-chip-border": iconVisibility.chipBorder ?? "transparent",
        "--wdi-bar-divider-color":
          iconVisibility.dividerColor ??
          (surfaceVisuals.isDarkSurface ? "rgba(255, 255, 255, 0.15)" : "rgba(0, 0, 0, 0.15)"),
      }) as React.CSSProperties,
    [iconVisibility, surfaceVisuals.isDarkSurface]
  );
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
        if (hoveredPlugin) setHoveredPlugin(null);
        if (pinnedPlugin) setPinnedPlugin(null);
        if (liveActivityPlugin) setLiveActivityPlugin(null);
        if (overflowOpen) setOverflowOpen(false);
      }}
    >
      <motion.div
        ref={notchRef}
        initial={
          morphFromUltra && appearancePrefs.animationsEnabled
            ? { width: morphFromUltra.width, height: morphFromUltra.height }
            : false
        }
        style={
          {
            "--wdi-bar-fill-opacity": String(surfaceVisuals.fillOpacity),
            "--wdi-scroll-track": notchScrollVars.track,
            "--wdi-scroll-track-border": notchScrollVars.trackBorder,
            "--wdi-scroll-thumb": notchScrollVars.thumb,
            "--wdi-scroll-thumb-hover": notchScrollVars.thumbHover,
            "--wdi-scroll-thumb-active": notchScrollVars.thumbActive,
            transformOrigin: "top center",
          } as React.CSSProperties
        }
        animate={{
          width: targetWidth,
          height: targetHeight,
        }}
        transition={containerTransition}
        onUpdate={() => {
          syncLiveFrameRef.current?.(false);
        }}
        onMouseEnter={() => {
          isPointerInsideRef.current = true;
          clearCloseTimer();
        }}
        onPointerMove={(e) => {
          if (!(appearancePrefs.glassEffects ?? true)) return;
          const el = notchRef.current;
          const circle = notchSpotlightRef.current;
          if (!el || !circle) return;
          const clientX = e.clientX;
          const clientY = e.clientY;
          if (notchSpotlightRafRef.current !== null) return;
          notchSpotlightRafRef.current = window.requestAnimationFrame(() => {
            notchSpotlightRafRef.current = null;
            const rect = el.getBoundingClientRect();
            const cx = clientX - rect.left + activeEarRRef.current;
            const cy = clientY - rect.top;
            circle.setAttribute("cx", cx.toFixed(1));
            circle.setAttribute("cy", cy.toFixed(1));
            circle.setAttribute("opacity", "0.42");
            if (notchRimGradRef.current && notchRimPathRef.current) {
              notchRimGradRef.current.setAttribute("cx", cx.toFixed(1));
              notchRimGradRef.current.setAttribute("cy", cy.toFixed(1));
              notchRimPathRef.current.setAttribute("opacity", "0.35");
            }
          });
        }}
        onMouseLeave={() => {
          isPointerInsideRef.current = false;
          if (notchSpotlightRafRef.current !== null) {
            window.cancelAnimationFrame(notchSpotlightRafRef.current);
            notchSpotlightRafRef.current = null;
          }
          notchSpotlightRef.current?.setAttribute("opacity", "0");
          notchRimPathRef.current?.setAttribute("opacity", "0");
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
          beginSmoothCollapseToUltra();
        }}
        onClick={(e) => e.stopPropagation()}
        className={`relative z-30 flex flex-col items-center overflow-visible ${
          surfaceVisuals.isDarkSurface
            ? "dark wdi-surface-dark text-zinc-50"
            : "wdi-surface-light text-zinc-900"
        } ${isMidTransparency ? "wdi-surface-mid-transparency" : ""} ${
          isHighTransparency ? "wdi-surface-high-transparency" : ""
        } ${surfaceVisuals.isLiquidGlass ? "wdi-surface-liquid" : ""}`}
      >
        <NotchBackdropSvg
          svgW={svgW}
          svgH={svgH}
          safeW={safeW}
          activeEarR={activeEarR}
          activeBotR={activeBotR}
          notchShadowFilter={notchShadowFilter}
          notchFillPath={notchFillPath}
          notchStrokePath={notchStrokePath}
          innerNotchRimPath={innerNotchRimPath}
          surfaceVisuals={surfaceVisuals}
          appearancePrefs={appearancePrefs}
          isCollapsingToUltra={isCollapsingToUltra}
          isEnteringFromUltra={isEnteringFromUltra}
          activePlugin={activePlugin}
          isOverflowDrawerVisible={isOverflowDrawerVisible}
          suppressCaustic={isBarWidthResizing}
          domHandleRef={backdropDomRef}
          notchSpotlightRef={notchSpotlightRef}
          notchRimGradRef={notchRimGradRef}
          notchRimPathRef={notchRimPathRef}
        />


        {/* RIGA SUPERIORE DELLE ICONE */}
        <div
          className={`relative flex w-full shrink-0 items-center justify-center ${
            isCollapsingToUltra || isEnteringFromUltra ? "overflow-hidden" : ""
          }`}
          style={{ height: safeH < COLLAPSED_HEIGHT ? safeH : COLLAPSED_HEIGHT }}
        >
          <motion.div
            ref={iconsRowRef}
            initial={
              morphFromUltra && appearancePrefs.animationsEnabled
                ? { opacity: 0, scale: 0.92, y: -2, filter: "blur(1.5px)" }
                : false
            }
            animate={
              isCollapsingToUltra
                ? { opacity: 0, scale: 0.88, y: -3, filter: "blur(2px)" }
                : {
                    opacity: 1,
                    scale: 1,
                    y: 0,
                    filter: "blur(0px)",
                    transitionEnd: { filter: "none", transform: "none" },
                  }
            }
            transition={
              !appearancePrefs.animationsEnabled
                ? { duration: 0 }
                : isCollapsingToUltra
                ? { duration: 0.16, ease: [0.4, 0, 1, 1] }
                : { duration: 0.24, delay: isEnteringFromUltra ? 0.05 : 0, ease: [0.22, 1, 0.36, 1] }
            }
            onWheel={(e) => {
              if (!(barBehaviorPrefs.wheelToggleUltraCompact ?? true)) return;
              if (isCollapsingRef.current) return;
              const dy = normalizeWheelDeltaY(e);
              if (dy >= 0) {
                if (wheelAccumRef.current < 0) {
                  resetWheelSqueeze(true);
                }
                return;
              }
              e.stopPropagation();
              wheelAccumRef.current = Math.min(0, wheelAccumRef.current + dy);
              const progress = Math.min(1, Math.abs(wheelAccumRef.current) / ULTRA_WHEEL_THRESHOLD);

              if (progress >= 1) {
                if (onNotifyWheelToggleAttempt()) {
                  beginSmoothCollapseToUltra();
                } else {
                  resetWheelSqueeze(true);
                }
                return;
              }

              if (appearancePrefs.animationsEnabled && notchRef.current) {
                wheelSqueezeActiveRef.current = true;
                const scaleY = 1 - progress * 0.12;
                const scaleX = 1 - progress * 0.035;
                const shiftY = -progress * 1.5;
                notchRef.current.style.transition = "transform 70ms linear";
                notchRef.current.style.transform = `translateY(${shiftY.toFixed(2)}px) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;
                if (nativeAcrylicVisible && lastSentBackdropRef.current.visible) {
                  didHideBackdropForMotionRef.current = true;
                  lastSentBackdropRef.current = {
                    ...lastSentBackdropRef.current,
                    visible: false,
                  };
                  invoke("update_notch_backdrop_geometry", {
                    geom: {
                      x: lastSentBackdropRef.current.x,
                      y: 0,
                      width: lastSentBackdropRef.current.width,
                      height: lastSentBackdropRef.current.height,
                      earRadius: activeEarR,
                      bottomRadius: activeBotR,
                      opacity: 0,
                      fadeIn: false,
                      visible: false,
                    },
                  }).catch(() => {});
                }
              }

              if (wheelResetTimerRef.current !== null) {
                window.clearTimeout(wheelResetTimerRef.current);
              }
              wheelResetTimerRef.current = window.setTimeout(() => {
                resetWheelSqueeze(true);
              }, 160);
            }}
            style={iconVisibilityStyle}
            className={`wdi-bar-icons flex shrink-0 items-center justify-center gap-2 px-4 ${
              iconVisibility.duotoneFillOpacity !== undefined ? "wdi-duotone-boosted" : ""
            }`}
          >
          {primaryBarPlugins.length === 0 ? (
            <span className="wdi-icon-glyph px-1.5 text-[11px] font-semibold opacity-80">
              Dynamic Island
            </span>
          ) : (
            primaryBarPlugins.map((plugin) => {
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
                    plugin.id === "sysmon" && battery
                      ? battery.hasBattery
                        ? `${plugin.label} · Bat ${battery.percent}%${
                            battery.isCharging ? "⚡" : ""
                          } (trascina per riordinare)`
                        : `${plugin.label} · CA (trascina per riordinare)`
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
                    handleIconContextAction(plugin.id);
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
                    setHoveredPlugin(null);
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
                  className={`wdi-icon-chip group relative flex h-7 w-7 select-none items-center justify-center rounded-full
                    ${
                      isDraggingThis
                        ? "wdi-chip-active bg-black/15 shadow-md ring-1 ring-current/40 cursor-grabbing transition-none dark:bg-white/20"
                        : isActive
                        ? "wdi-chip-active transition-colors duration-150 cursor-pointer"
                        : "transition-colors duration-150 cursor-pointer hover:bg-black/6 dark:hover:bg-white/10"
                    }`}
                >
                  {!isDraggingThis && isActive && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full bg-black/10 transition-opacity duration-150 dark:bg-white/15"
                    />
                  )}
                  <span className="wdi-icon-glyph relative flex items-center justify-center">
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
                      radioIsPlaying={webRadio.isPlaying}
                      radioIsBuffering={webRadio.isBuffering}
                    />
                  </span>
                </button>
              );
            })
          )}

          {/* Pulsante Overflow `⋯` per icone secondarie */}
          {hasOverflowIcons && (
            <button
              type="button"
              title={`Altri ${overflowBarPlugins.length} widget`}
              aria-label="Altri widget"
              onMouseEnter={() => {
                clearCloseTimer();
                setHoveredPlugin(null);
              }}
              onClick={(e) => {
                e.stopPropagation();
                clearLiveActivityTimer();
                setLiveActivityPlugin(null);
                setHoveredPlugin(null);
                setPinnedPlugin(null);
                setOverflowOpen((v) => !v);
              }}
              className={`wdi-icon-chip flex h-7 w-7 items-center justify-center rounded-full text-sm font-extrabold transition cursor-pointer ${
                isOverflowDrawerVisible
                  ? "wdi-chip-active bg-black/12 dark:bg-white/18"
                  : "text-zinc-900 hover:bg-black/10 dark:text-white dark:hover:bg-white/15"
              }`}
            >
              <span className="wdi-icon-glyph leading-none">⋯</span>
            </button>
          )}

          {/* Separatore verticale */}
          <div className="wdi-bar-divider mx-1.5 h-4.5 w-px" />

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
              beginSmoothCollapseToUltra();
            }}
            className="wdi-icon-chip group flex h-7 w-7 items-center justify-center rounded-full text-zinc-900 transition-all cursor-pointer hover:bg-black/10 dark:text-white dark:hover:bg-white/15"
          >
            <span className="wdi-icon-glyph flex items-center justify-center">
              <svg
                className="wdi-group-hover-accent h-5 w-5 transition-colors duration-200"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"
                />
              </svg>
            </span>
          </button>

          {/* Icona busta Gmail / notifiche email non lette */}
          <button
            type="button"
            title={
              !google.authenticated
                ? "Collega Google per leggere Gmail"
                : !google.hasGmailAccess
                ? "Permesso Gmail non attivo · Apri Impostazioni"
                : gmailUnreadCount > 0
                ? `${gmailUnreadCount} email non lette in Gmail · Clicca per aprire la posta`
                : "Apri Gmail"
            }
            aria-label={
              gmailUnreadCount > 0
                ? `Gmail (${gmailUnreadCount} non lette)`
                : "Apri Gmail"
            }
            onMouseEnter={() => {
              clearCloseTimer();
              setHoveredPlugin(null);
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (!google.authenticated || !google.hasGmailAccess) {
                openSettings("pills");
                return;
              }
              openUrl("https://mail.google.com");
            }}
            className="wdi-icon-chip group relative flex h-7 w-7 items-center justify-center rounded-full text-zinc-900 transition-all cursor-pointer hover:bg-black/10 dark:text-white dark:hover:bg-white/15"
          >
            <span className="wdi-icon-glyph relative flex items-center justify-center">
              <svg
                className="wdi-group-hover-accent h-5 w-5 transition-colors duration-200"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                viewBox="0 0 24 24"
              >
                <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m21.5 7.5-9.5 6-9.5-6"
                />
              </svg>
              {gmailUnreadCount > 0 && (
                <span className="absolute -top-1 -right-1.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-1 ring-white/85 dark:ring-zinc-900">
                  {gmailBadgeLabel}
                </span>
              )}
            </span>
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
            className="wdi-icon-chip group flex h-7 w-7 items-center justify-center rounded-full text-zinc-900 transition-all cursor-pointer hover:bg-black/10 dark:text-white dark:hover:bg-white/15"
          >
            <span className="wdi-icon-glyph flex items-center justify-center">
              <svg
                className="wdi-group-hover-accent h-5 w-5 transition-all duration-300 group-hover:rotate-45"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                viewBox="0 0 24 24"
              >
                <circle cx="12" cy="12" r="3" />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
                />
              </svg>
            </span>
          </button>
          </motion.div>
          {isCollapsingToUltra && (
            <motion.span
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 0.85, scale: 1 }}
              transition={
                appearancePrefs.animationsEnabled
                  ? { duration: 0.22, delay: 0.12, ease: [0.22, 1, 0.36, 1] }
                  : { duration: 0 }
              }
              className="pointer-events-none absolute h-1.5 w-1.5 rounded-full bg-zinc-400 dark:bg-zinc-500"
            />
          )}
        </div>

        {isDragOverBar && !isCollapsingToUltra && !isEnteringFromUltra && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={
              appearancePrefs.animationsEnabled
                ? { opacity: 0, y: -6, scale: 0.94 }
                : false
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={
              appearancePrefs.animationsEnabled
                ? { duration: 0.16, ease: [0.22, 1, 0.36, 1] }
                : { duration: 0 }
            }
            style={{
              top: "calc(100% + 8px)",
              borderColor: hexToRgba(accentMeta.hex, 0.85),
            }}
            className="pointer-events-none absolute left-1/2 z-40 flex w-max max-w-68 -translate-x-1/2 items-center gap-1.5 rounded-full border border-dashed bg-white/95 px-3 py-1 text-[10px] font-bold text-zinc-900 shadow-lg dark:bg-zinc-900/95 dark:text-zinc-100"
          >
            <svg
              aria-hidden="true"
              className="wdi-accent-icon h-3.5 w-3.5 shrink-0 animate-bounce"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              viewBox="0 0 24 24"
            >
              <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
            </svg>
            <span className="truncate">
              {activePlugin === "filetools"
                ? "Rilascia in Strumenti File"
                : "Rilascia nell'Area di Appoggio"}
            </span>
          </motion.div>
        )}

        {systemHud &&
          !isDragOverBar &&
          activePlugin !== "volume" &&
          !isCollapsingToUltra &&
          !isEnteringFromUltra && (
            <SystemHudStrip
              hud={systemHud}
              variant="overlay"
              animationsEnabled={appearancePrefs.animationsEnabled}
            />
          )}

        {/* CONTENUTO DEL PLUGIN ESPANSO SINCRONIZZATO ALL'APERTURA DELLA LINGUETTA */}
        <div
          ref={expandedClipRef}
          style={{
            maxHeight: Math.max(0, liveHeight - COLLAPSED_HEIGHT),
          }}
          className="w-full overflow-hidden rounded-b-[28px]"
        >
          {isOverflowDrawerVisible && (
            <IslandOverflowDrawer
              overflowBarPlugins={overflowBarPlugins}
              contentMotion={contentMotion}
              setExpandedInnerEl={setExpandedInnerEl}
              onSelectPlugin={(pluginId) => {
                setOverflowOpen(false);
                clearLiveActivityTimer();
                setLiveActivityPlugin(null);
                setHoveredPlugin(null);
                setPinnedPlugin(pluginId);
              }}
              iconData={{
                media,
                volume,
                pomodoro,
                weather,
                sysmon,
                network,
                battery,
                calendarHasUpcoming,
                screenshotCount: screenshots.items.length,
                clipboardCount: clipboard.items.length,
                pendingNotesCount,
                whatsappUnreadCount: whatsapp.unreadCount,
                dropshelfCount: dropShelf.items.length,
                isDropTargetOver: isDragOverBar,
                micInUse: meetings.micInUse,
                cameraInUse: meetings.cameraInUse,
                micMuted: meetings.micMuted,
                weatherIconStyle: appearancePrefs.weatherIconStyle,
                radioIsPlaying: webRadio.isPlaying,
                radioIsBuffering: webRadio.isBuffering,
              }}
            />
          )}
          {activePlugin && (
            <IslandExpandedPanel
              activePlugin={activePlugin}
              contentMotion={panelSwitchMotion}
              setExpandedInnerEl={setExpandedInnerEl}
              dashboardProps={{
                prefs: dashboardPrefs,
                onUpdatePrefs: (patch) => {
                  setDashboardPrefs((prev) => {
                    const next = { ...prev, ...patch };
                    savePrefJson(DASHBOARD_PREFS_KEY, next);
                    return next;
                  });
                },
                google,
                notes,
                weather,
                weatherPrefs,
                weatherIconStyle: appearancePrefs.weatherIconStyle,
                whatsapp,
                meetings,
                quickActions,
                onOpenPlugin: (pluginId) => {
                  clearLiveActivityTimer();
                  setLiveActivityPlugin(null);
                  setHoveredPlugin(null);
                  setPinnedPlugin(pluginId);
                },
                onLaunchCustomTarget: (targetPath) => {
                  invoke("launch_custom_target", { targetPath }).catch(console.error);
                },
                onOpenUrl: openUrl,
                onOpenSettings: openSettings,
                onToggleNoteDone: toggleNoteDone,
                onMarkMessageRead: markWhatsAppRead,
                onOpenWhatsApp: (msgId) => {
                  clearCloseTimer();
                  setHoveredPlugin(null);
                  setPinnedPlugin(null);
                  setLiveActivityPlugin(null);
                  openWhatsApp(msgId ?? null);
                },
                onToggleMicMute: toggleMicMute,
                onToggleWifi: toggleWifi,
                onToggleBluetooth: toggleBluetooth,
                onRunSystemAction: runSystemAction,
                onRefreshWeather: refresh,
              }}
              mediaProps={{
                media,
                lyrics,
                livePositionMs,
                showLyrics: mediaPrefs.showLyrics,
                karaokeHighlightMode: mediaPrefs.karaokeHighlightMode,
                karaokeFontSize: mediaPrefs.karaokeFontSize,
                lyricsOffsetMs: mediaPrefs.lyricsOffsetMs,
                dynamicMediaBackground: appearancePrefs.dynamicMediaBackground ?? true,
                animationsEnabled: appearancePrefs.animationsEnabled,
                onToggleLyrics: () => {
                  onUpdateMediaPrefs({
                    ...mediaPrefs,
                    showLyrics: !mediaPrefs.showLyrics,
                  });
                },
                onTogglePlayPause: togglePlayPause,
                onNext: nextTrack,
                onPrev: prevTrack,
                onSeekMs: seekToMs,
                onChangeOffsetMs: (nextOffset) => {
                  onUpdateMediaPrefs({
                    ...mediaPrefs,
                    lyricsOffsetMs: nextOffset,
                  });
                },
                onRetryLyrics: retryLyrics,
                radioStations: webRadio.enabledStations,
                radioActiveStation: webRadio.activeStation,
                radioIsPlaying: webRadio.isPlaying,
                radioIsBuffering: webRadio.isBuffering,
                radioError: webRadio.errorMsg,
                radioNowPlaying: webRadio.nowPlaying,
                radioLyrics: webRadio.radioLyrics,
                radioLivePositionMs: webRadio.radioLivePositionMs,
                onSelectRadioStation: (station) => {
                  if (media?.isPlaying) {
                    togglePlayPause();
                  }
                  webRadio.selectStation(station);
                },
                onTogglePlayPauseRadio: webRadio.togglePlayPauseRadio,
                onSkipRadioStation: webRadio.skipStation,
                onSeekRadioLyricsMs: webRadio.seekRadioLyricsMs,
                onRetryRadioLyrics: webRadio.retryRadioLyrics,
                onStopRadio: webRadio.stopRadio,
              }}
              spotlightProps={{
                clipboard,
                notes,
                recentFiles,
                dropShelf,
                google,
                drivePrefs,
                whatsapp,
                onTriggerClipboard: handleTriggerClipboard,
                onToggleNoteDone: toggleNoteDone,
                onOpenRecentFile: openRecentLocalFile,
                onOpenUrl: openUrl,
                onOpenWhatsApp: (msgId) => {
                  clearCloseTimer();
                  setHoveredPlugin(null);
                  setPinnedPlugin(null);
                  setLiveActivityPlugin(null);
                  openWhatsApp(msgId);
                },
                onRunSystemAction: runSystemAction,
                onToggleMicMute: toggleMicMute,
                onLaunchMeetingPlatform: launchMeetingPlatform,
                onCaptureScreenshot: handleTriggerCapture,
                onOcrPickImage: () => {
                  invoke<{ lineCount: number; text: string } | null>(
                    "ocr_from_picked_image",
                    { copyToClipboard: true }
                  )
                    .then((res) => {
                      if (!res) return;
                      triggerSystemHud(
                        {
                          kind: "ocr",
                          label: res.text.trim()
                            ? `OCR: ${res.lineCount} ${res.lineCount === 1 ? "riga" : "righe"} copiate`
                            : "OCR: nessun testo trovato",
                          active: Boolean(res.text.trim()),
                        },
                        2400
                      );
                    })
                    .catch(console.error);
                },
                onOpenSettings: openSettings,
                onCloseSpotlight: () => {
                  clearCloseTimer();
                  setHoveredPlugin(null);
                  setPinnedPlugin(null);
                  setLiveActivityPlugin(null);
                },
              }}
              volumeProps={{
                volume,
                spectrum,
                wheelStep: volumePrefs.wheelStep,
                dynamicCanvasEffects: appearancePrefs.dynamicCanvasEffects ?? true,
                animationsEnabled: appearancePrefs.animationsEnabled,
                onSetVolumePercent: setVolumePercent,
                onToggleMute: toggleMute,
                onSelectOutputDevice: selectOutputDevice,
                onSetAppVolumePercent: setAppVolumePercent,
                onToggleAppMute: toggleAppMute,
              }}
              meetingsProps={{
                meetings,
                upcomingMeetEvent,
                onOpenCalendar: () => {
                  clearLiveActivityTimer();
                  setLiveActivityPlugin(null);
                  setHoveredPlugin(null);
                  setPinnedPlugin("calendar");
                },
                onToggleMicMute: toggleMicMute,
                onSetMicVolume: setMicVolume,
                onLaunchPlatform: launchMeetingPlatform,
                onRefresh: refreshMeetings,
              }}
              calendarProps={{
                google,
                prefs: calendarPrefs,
                isSyncing: isGoogleSyncing,
                animationsEnabled: appearancePrefs.animationsEnabled,
                onConnect: connectGoogle,
                onRefresh: refreshGoogle,
                onSaveCredentialsAndConnect: saveCredentialsAndConnect,
                onCreateEvent: createCalendarEvent,
                onUpdateEvent: updateCalendarEvent,
                onDeleteEvent: deleteCalendarEvent,
                onOpenUrl: openUrl,
              }}
              fileToolsProps={{
                prefs: fileToolsPrefs,
                onUpdatePrefs: (patch) => {
                  setFileToolsPrefs((prev) => {
                    const next = { ...prev, ...patch };
                    savePrefJson(FILETOOLS_PREFS_KEY, next);
                    return next;
                  });
                },
                activeTool: fileTools.activeTool,
                filePaths: fileTools.filePaths,
                isDragOver: fileTools.isDragOver,
                isBusy: fileTools.isBusy,
                progress: fileTools.progress,
                result: fileTools.result,
                errorMsg: fileTools.errorMsg,
                pdfPageCount: fileTools.pdfPageCount,
                onSelectTool: fileTools.selectTool,
                onPickFiles: fileTools.pickFiles,
                onRemoveFileAt: fileTools.removeFileAt,
                onMoveFile: fileTools.moveFile,
                onClearFiles: fileTools.clearFiles,
                onOpenFolder: fileTools.openFolder,
                onSendToShelf: (paths) => {
                  addPathsToDropShelf(paths);
                  setHoveredPlugin(null);
                  setPinnedPlugin("clipboard");
                },
                onRunResizeCompress: fileTools.runResizeCompress,
                onRunConvertFormat: fileTools.runConvertFormat,
                onRunImagesToPdf: fileTools.runImagesToPdf,
                onRunBatchRename: fileTools.runBatchRename,
                onRunMergePdfs: fileTools.runMergePdfs,
                onRunExtractPdfPages: fileTools.runExtractPdfPages,
                onRunCreateZipArchive: fileTools.runCreateZipArchive,
                onRunExtractArchives: fileTools.runExtractArchives,
              }}
              driveProps={{
                recentFiles,
                recentPrefs: recentFilesPrefs,
                isRefreshingRecent: isRefreshingRecentFiles,
                onRefreshRecent: refreshRecentFiles,
                onOpenRecentFile: openRecentLocalFile,
                onOpenRecentLocation: openRecentLocalFileLocation,
                onAddToShelf: (fp) => {
                  addPathsToDropShelf([fp]);
                },
                google,
                drivePrefs,
                isSyncingGoogle: isGoogleSyncing,
                onConnectGoogle: connectGoogle,
                onRefreshGoogle: refreshGoogle,
                onOpenUrl: openUrl,
                onOpenDriveSettings: () => openSettings("drive:google"),
              }}
              screenshotProps={{
                screenshots,
                prefs: screenshotPrefs,
                copiedId,
                onCaptureNow: handleTriggerCapture,
                onRefresh: refreshScreenshots,
                onOpenFolder: openScreenshotsFolder,
                onOpenFile: openScreenshotFile,
                onDeleteFile: deleteScreenshotFile,
                onCopyToClipboard: copyScreenshotToClipboard,
                ocrBusy,
                ocrFeedback,
                onExtractText: extractTextFromScreenshot,
              }}
              clipboardProps={{
                clipboard,
                clipboardPrefs,
                clipboardFeedbackId,
                onTriggerClipboardItem: handleTriggerClipboard,
                onTogglePinClipboard: togglePinClipboardItem,
                onDeleteClipboardItem: deleteClipboardItem,
                onClearClipboardHistory: () => clearClipboardHistory(false),
                onSendClipboardToNotes: (text) => {
                  addNoteItem(text, true);
                  setHoveredPlugin(null);
                  setPinnedPlugin("notes");
                },
                onSendClipboardImageToShelf: (fp) => {
                  addPathsToDropShelf([fp]);
                },
                shelf: dropShelf,
                isDragOverBar,
                isDropShelfBusy,
                dropShelfFeedbackMsg: dropShelfFeedback,
                dropShelfErrorMsg: dropShelfError,
                onPickFiles: pickFilesForDropShelf,
                onRemoveShelfItem: removeDropShelfItem,
                onClearShelf: clearDropShelf,
                onOpenShelfItem: openDropShelfItem,
                onRevealShelfItem: revealDropShelfItem,
                onCopyFilesToClipboard: copyDropShelfToClipboard,
                onCreateZipArchive: createDropShelfZip,
                onSendToFileTools: (paths) => {
                  if (paths.length > 0) {
                    fileTools.loadFilesFromExternal(paths);
                    setHoveredPlugin(null);
                    setPinnedPlugin("filetools");
                  }
                },
                lanShareStatus,
                lanShareBusy,
                lanShareError,
                lanShareRemainingSec,
                onStartLanShare: startLanShare,
                onStopLanShare: stopLanShare,
              }}
              notesProps={{
                notes,
                notesPrefs,
                onAddNote: addNoteItem,
                onToggleNoteDone: toggleNoteDone,
                onToggleNotePin: toggleNotePin,
                onSetNoteTag: setNoteTag,
                onDeleteNote: deleteNoteItem,
                onClearCompletedNotes: clearCompletedNotes,
                pomodoro,
                pomodoroPrefs,
                onPomodoroToggleRunning,
                onPomodoroReset,
                onPomodoroSwitchPhase,
                onPomodoroSetCustomMinutes,
                todayEvents: todayPomodoroEvents,
                googleAuthenticated: google.authenticated,
                pomodoroTarget: pomodoroFocusTarget,
                onPomodoroSelectTarget,
                eyeBreakEnabled: pomodoroEyeBreakEnabled,
                onToggleEyeBreak: onPomodoroToggleEyeBreak,
                eyeBreakDue: pomodoroEyeBreakDue,
                eyeBreakSecondsLeft: pomodoroEyeBreakSecondsLeft,
                onStartEyeBreak: onPomodoroStartEyeBreak,
                onDismissEyeBreak: onPomodoroDismissEyeBreak,
              }}
              translatorProps={{
                prefs: translatorPrefs,
                configStatus: translator.configStatus,
                sourceText: translator.sourceText,
                translatedText: translator.translatedText,
                detectedLang: translator.detectedLang,
                resolvedTargetLang: translator.resolvedTargetLang,
                effectiveTargetLang: translator.effectiveTargetLang,
                autoFlipped: translator.autoFlipped,
                engineUsed: translator.engineUsed,
                warning: translator.warning,
                errorMsg: translator.errorMsg,
                isTranslating: translator.isTranslating,
                isExtractingOcr: translator.isExtractingOcr,
                copiedFeedback: translator.copiedFeedback,
                onChangeSourceText: translator.setSourceText,
                onChangeSourceLang: (lang) =>
                  handleUpdateTranslatorPrefs({ sourceLang: lang }),
                onChangeTargetLang: (lang) =>
                  handleUpdateTranslatorPrefs({ targetLang: lang }),
                onTranslate: () => void translator.translateNow(),
                onClear: translator.clearAll,
                onSwap: translator.swapLanguages,
                onCopy: () => void translator.copyTranslation(),
                onVoiceDictation: (el) =>
                  void translator.triggerVoiceDictation(el),
                onOcrImage: () => void translator.pickImageAndOcr(),
                onOpenSettings: () => openSettings("translator"),
                history: translator.history,
                copiedHistoryId: translator.copiedHistoryId,
                onRestoreHistoryItem: translator.restoreHistoryItem,
                onCopyHistoryItem: (entry) =>
                  void translator.copyHistoryItem(entry),
                onRemoveHistoryItem: translator.removeHistoryItem,
                onClearHistory: translator.clearHistory,
              }}
              weatherProps={{
                weather,
                prefs: weatherPrefs,
                iconStyle: appearancePrefs.weatherIconStyle,
                dynamicCanvasEffects: appearancePrefs.dynamicCanvasEffects ?? true,
                animationsEnabled: appearancePrefs.animationsEnabled,
                onRefresh: refresh,
                onSelectCity: (cityName) => {
                  setCity(cityName);
                  onUpdateWeatherPrefs({ ...weatherPrefs, city: cityName });
                },
              }}
              contactsProps={{
                contacts: googleContacts,
                contactsPrefs,
                googleAuthenticated: google.authenticated,
                hasGoogleCredentials: google.hasClientCredentials,
                isRefreshingContacts,
                onRefreshContacts: refreshContacts,
                onConnectGoogle: connectGoogle,
                onOpenGoogleSettings: () => openSettings("whatsapp"),
                onUpdateContactsPrefs: (patch) => {
                  setContactsPrefs((prev) => {
                    const next = { ...prev, ...patch };
                    savePrefJson(CONTACTS_PREFS_KEY, next);
                    return next;
                  });
                },
                onContactAction: (scheme, value) => {
                  openContactAction(scheme, value);
                },
                whatsapp,
                whatsappPrefs,
                isRefreshingWhatsApp,
                onRefreshWhatsApp: refreshWhatsApp,
                onOpenWhatsApp: (msgId) => {
                  clearCloseTimer();
                  setHoveredPlugin(null);
                  setPinnedPlugin(null);
                  setLiveActivityPlugin(null);
                  openWhatsApp(msgId);
                },
                onMarkAsRead: markWhatsAppRead,
                onMarkAllAsRead: markAllWhatsAppRead,
                onClearAll: clearAllWhatsApp,
              }}
              quickActionsProps={{
                quickActions,
                enabledActions: quickActionsPrefs.enabledActions,
                actionError: quickActionError,
                busyAction: quickBusyAction,
                onToggleBluetooth: toggleBluetooth,
                onToggleWifi: toggleWifi,
                onToggleAirplaneMode: toggleAirplaneMode,
                onEmptyRecycleBin: emptyRecycleBin,
                onRunSystemAction: runSystemAction,
              }}
              telemetryProps={{
                activeTab: telemetryTab,
                onSelectTab: setTelemetryTab,
                sysmon,
                sysMonPrefs,
                cpuHistory,
                ramHistory,
                killError,
                onTerminateProcess: terminateProcess,
                network,
                networkPrefs,
                dlHistory,
                ulHistory,
                onResetNetworkSession: resetNetworkSession,
                battery,
                profileError,
                brightnessError,
                onSelectPowerProfile: selectPowerProfile,
                onSetBrightness: setBrightnessPercent,
                btDevices,
                isRefreshingBt,
                onRefreshBt: refreshBt,
              }}
            />
          )}
        </div>
      </motion.div>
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
  const [pendingTelemetryTabAfterWake, setPendingTelemetryTabAfterWake] =
    useState<TelemetryTab | null>(null);
  const lastUltraWheelToggleRef = useRef<number>(0);
  const lastBarWidthRef = useRef<number>(420);
  const lastPillWidthRef = useRef<number>(112);
  const morphFromBarRef = useRef<UltraMorphGeometry | null>(null);
  const morphFromUltraRef = useRef<UltraMorphGeometry | null>(null);
  const expectedUltraRef = useRef<boolean | null>(null);
  const ultraCompactRef = useRef<boolean>(false);
  ultraCompactRef.current = ultraCompact;
  const [externalCollapseSeq, setExternalCollapseSeq] = useState<number>(0);
  const [externalExpandSeq, setExternalExpandSeq] = useState<number>(0);
  const [rootBarBehaviorPrefs, setRootBarBehaviorPrefs] =
    useState<BarBehaviorPreferences>(() =>
      loadSavedJson(BAR_BEHAVIOR_PREFS_KEY, DEFAULT_BAR_BEHAVIOR_PREFS)
    );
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

  // Timer Pomodoro, Web Radio, Volume e HUD sollevati qui così restano attivi anche in modalità Ultra-compatta
  const {
    pomodoro,
    focusTarget,
    eyeBreakEnabled,
    eyeBreakDue,
    eyeBreakSecondsLeft,
    toggleRunning,
    resetTimer,
    switchPhase,
    setCustomMinutes,
    selectFocusTarget,
    toggleEyeBreak,
    startEyeBreak,
    dismissEyeBreak,
  } = usePomodoro(pomodoroPrefs);
  const webRadio = useWebRadio({ enableAudio: true });
  const volumeState = useVolume();
  const { volume } = volumeState;
  const [systemHud, setSystemHud] = useState<SystemHudEvent | null>(null);
  const systemHudTimerRef = useRef<number | null>(null);
  const systemHudSeqRef = useRef<number>(0);
  const volumeHudSuppressedRef = useRef<boolean>(false);
  const collapsingHudSuppressedRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      if (systemHudTimerRef.current !== null) {
        window.clearTimeout(systemHudTimerRef.current);
        systemHudTimerRef.current = null;
      }
    };
  }, []);

  const triggerSystemHud = useCallback(
    (payload: Omit<SystemHudEvent, "id">, durationMs = 1750) => {
      if (collapsingHudSuppressedRef.current) return;
      if (systemHudTimerRef.current !== null) {
        window.clearTimeout(systemHudTimerRef.current);
        systemHudTimerRef.current = null;
      }
      const nextId = ++systemHudSeqRef.current;
      setSystemHud({ id: nextId, ...payload });
      systemHudTimerRef.current = window.setTimeout(() => {
        setSystemHud((cur) => (cur && cur.id === nextId ? null : cur));
        systemHudTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  // HUD volume, mute e cambio dispositivo audio (attivo anche in modalità Ultra-compatta)
  const prevVolumeHudRef = useRef<{
    percent: number;
    muted: boolean;
    deviceId: string;
  } | null>(null);
  useEffect(() => {
    if (!volume) return;
    const prev = prevVolumeHudRef.current;
    prevVolumeHudRef.current = {
      percent: volume.volumePercent,
      muted: volume.isMuted,
      deviceId: volume.activeDeviceId,
    };
    if (!prev) return;
    if (volumeHudSuppressedRef.current) return;

    if (prev.deviceId && volume.activeDeviceId && prev.deviceId !== volume.activeDeviceId) {
      const devName = volume.activeDeviceName?.trim() || "Uscita audio";
      triggerSystemHud({ kind: "audioDevice", label: devName }, 2200);
    } else if (prev.muted !== volume.isMuted) {
      triggerSystemHud(
        volume.isMuted
          ? { kind: "mute", label: "Audio", valuePercent: 0 }
          : { kind: "volume", label: "Audio", valuePercent: volume.volumePercent },
        1650
      );
    } else if (prev.percent !== volume.volumePercent) {
      triggerSystemHud(
        {
          kind: volume.isMuted || volume.volumePercent === 0 ? "mute" : "volume",
          label: "Volume",
          valuePercent: volume.volumePercent,
        },
        1550
      );
    }
  }, [volume, triggerSystemHud]);

  // HUD stato Bloc Maiusc (evento emesso dal thread hotkeys.rs, attivo anche in Ultra-compatta)
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen<boolean>("system:caps-lock", (event) => {
      const capsOn = Boolean(event.payload);
      triggerSystemHud(
        { kind: "capslock", label: "Bloc Maiusc", active: capsOn },
        1400
      );
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [triggerSystemHud]);

  // Comunica al backend quali listener ultra-leggeri mantenere attivi in modalità Ultra-compatta
  useEffect(() => {
    invoke("set_ultra_compact_live_pills", {
      config: {
        meetings: Boolean(compactPrefs.enabled && compactPrefs.showPrivacyLeds),
        media: Boolean(compactPrefs.enabled && compactPrefs.showMedia),
        gmail: Boolean(compactPrefs.enabled && (compactPrefs.showUnreadMail ?? true)),
        calendar: Boolean(compactPrefs.enabled && compactPrefs.showCalendarEvent),
        whatsapp: Boolean(compactPrefs.enabled && compactPrefs.showWhatsApp),
        battery: Boolean(compactPrefs.enabled && compactPrefs.showBattery),
        volume: true,
      },
    }).catch(() => {});
  }, [
    compactPrefs.enabled,
    compactPrefs.showPrivacyLeds,
    compactPrefs.showMedia,
    compactPrefs.showUnreadMail,
    compactPrefs.showCalendarEvent,
    compactPrefs.showWhatsApp,
    compactPrefs.showBattery,
  ]);

  // Sincronizza stato Ultra-compatta con backend Rust (avvio in Ultra-compatta e toggle dal menu)
  useEffect(() => {
    let unlistenUltra: (() => void) | undefined;
    let unlistenHotkeyToggle: (() => void) | undefined;
    let unlistenHotkeyPlugin: (() => void) | undefined;

    invoke<SystemSettingsPayload>("get_system_settings")
      .then((sys) => {
        morphFromBarRef.current = null;
        morphFromUltraRef.current = null;
        expectedUltraRef.current = sys.ultraCompactActive;
        setUltraCompact(sys.ultraCompactActive);
      })
      .catch(console.error);

    listen<boolean>("system:ultra-compact", (event) => {
      const next = Boolean(event.payload);
      if (expectedUltraRef.current === next) {
        expectedUltraRef.current = null;
        return;
      }
      if (next === ultraCompactRef.current) return;
      if (next) {
        setExternalCollapseSeq((s) => s + 1);
      } else {
        setExternalExpandSeq((s) => s + 1);
      }
    }).then((fn) => {
      unlistenUltra = fn;
    });

    listen("hotkey:toggle-ultra-compact", () => {
      if (ultraCompactRef.current) {
        setExternalExpandSeq((s) => s + 1);
      } else {
        setExternalCollapseSeq((s) => s + 1);
      }
    }).then((fn) => {
      unlistenHotkeyToggle = fn;
    });

    listen<string>("hotkey:open-plugin", (event) => {
      const raw = event.payload;
      const target = (
        raw === "dropshelf"
          ? "clipboard"
          : raw === "pomodoro"
          ? "notes"
          : raw === "network" || raw === "battery"
          ? "sysmon"
          : raw
      ) as PluginId;
      if (!target) return;
      if (ultraCompactRef.current) {
        morphFromUltraRef.current = {
          width: lastPillWidthRef.current,
          height: ULTRA_COMPACT_HEIGHT,
        };
        morphFromBarRef.current = null;
        expectedUltraRef.current = false;
        setPendingPluginAfterWake(target);
        setUltraCompact(false);
        invoke("set_ultra_compact_mode", { enabled: false }).catch(
          console.error
        );
      }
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
      setRootBarBehaviorPrefs(
        loadSavedJson(BAR_BEHAVIOR_PREFS_KEY, DEFAULT_BAR_BEHAVIOR_PREFS)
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

  const handleUpdateWeatherPrefs = useCallback((next: WeatherPreferences) => {
    setWeatherPrefs(next);
    savePrefJson(WEATHER_PREFS_KEY, next);
  }, []);

  const handleReportBarWidth = useCallback((w: number) => {
    if (w > 0) lastBarWidthRef.current = w;
  }, []);

  const handleReportPillWidth = useCallback((w: number) => {
    if (w > 0) lastPillWidthRef.current = w;
  }, []);

  const handleNotifyWheelToggleAttempt = useCallback((): boolean => {
    const now = Date.now();
    if (now - lastUltraWheelToggleRef.current < ULTRA_WHEEL_COOLDOWN_MS) {
      return false;
    }
    lastUltraWheelToggleRef.current = now;
    return true;
  }, []);

  const handleFinishCollapseToUltra = useCallback((finalWidth: number) => {
    lastUltraWheelToggleRef.current = Date.now();
    morphFromBarRef.current = {
      width: finalWidth,
      height: ULTRA_COMPACT_HEIGHT,
    };
    morphFromUltraRef.current = null;
    expectedUltraRef.current = true;
    setUltraCompact(true);
    invoke("set_ultra_compact_mode", { enabled: true }).catch(console.error);
  }, []);

  const handleFinishExpandToNormal = useCallback(
    (from: UltraMorphGeometry, pluginId?: PluginId, tab?: TelemetryTab) => {
      lastUltraWheelToggleRef.current = Date.now();
      morphFromUltraRef.current = from;
      morphFromBarRef.current = null;
      if (pluginId) {
        setPendingTelemetryTabAfterWake(tab ?? null);
        setPendingPluginAfterWake(pluginId);
      }
      expectedUltraRef.current = false;
      setUltraCompact(false);
      invoke("set_ultra_compact_mode", { enabled: false }).catch(console.error);
    },
    []
  );

  const handleConsumedInitialPlugin = useCallback(() => {
    setPendingPluginAfterWake(null);
    setPendingTelemetryTabAfterWake(null);
  }, []);

  if (ultraCompact) {
    return (
      <UltraCompactPill
        effectiveTheme={resolvedTheme}
        appearancePrefs={appearancePrefs}
        compactPrefs={compactPrefs}
        barBehaviorPrefs={rootBarBehaviorPrefs}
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
        systemHud={systemHud}
        morphFromBar={morphFromBarRef.current}
        expandTargetWidth={lastBarWidthRef.current}
        externalExpandSeq={externalExpandSeq}
        onReportPillWidth={handleReportPillWidth}
        onFinishExpandToNormal={handleFinishExpandToNormal}
        onNotifyWheelToggleAttempt={handleNotifyWheelToggleAttempt}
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
      onUpdateWeatherPrefs={handleUpdateWeatherPrefs}
      pomodoroPrefs={pomodoroPrefs}
      pomodoro={pomodoro}
      onPomodoroToggleRunning={toggleRunning}
      onPomodoroReset={resetTimer}
      onPomodoroSwitchPhase={switchPhase}
      onPomodoroSetCustomMinutes={setCustomMinutes}
      pomodoroFocusTarget={focusTarget}
      onPomodoroSelectTarget={selectFocusTarget}
      pomodoroEyeBreakEnabled={eyeBreakEnabled}
      onPomodoroToggleEyeBreak={toggleEyeBreak}
      pomodoroEyeBreakDue={eyeBreakDue}
      pomodoroEyeBreakSecondsLeft={eyeBreakSecondsLeft}
      onPomodoroStartEyeBreak={startEyeBreak}
      onPomodoroDismissEyeBreak={dismissEyeBreak}
      webRadio={webRadio}
      volumeState={volumeState}
      systemHud={systemHud}
      triggerSystemHud={triggerSystemHud}
      volumeHudSuppressedRef={volumeHudSuppressedRef}
      collapsingHudSuppressedRef={collapsingHudSuppressedRef}
      initialOpenPlugin={pendingPluginAfterWake}
      initialTelemetryTab={pendingTelemetryTabAfterWake}
      onConsumedInitialPlugin={handleConsumedInitialPlugin}
      morphFromUltra={morphFromUltraRef.current}
      collapseTargetWidth={lastPillWidthRef.current}
      externalCollapseSeq={externalCollapseSeq}
      onReportBarWidth={handleReportBarWidth}
      onFinishCollapseToUltra={handleFinishCollapseToUltra}
      onNotifyWheelToggleAttempt={handleNotifyWheelToggleAttempt}
    />
  );
};
