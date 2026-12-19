import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  QuickActionsPreferences,
  RecentFilesPreferences,
  ScreenshotPreferences,
  SysMonPreferences,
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
  DEFAULT_QUICKACTIONS_PREFS,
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
  QUICKACTIONS_PREFS_KEY,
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
  getUltraMorphTransition,
} from "../utils/motionPresets";
import { getAccentMeta, opacityToTransparencyPercent, resolveBarShadowFilter, resolveIconVisibility, resolveScrollbarVars, resolveSurfaceVisuals } from "../utils/themeSkins";
import { WDI_NOISE_DATA_URI } from "../utils/noiseTexture";
import {
  ULTRA_SIDE_ORDER,
  UltraSidePillId,
  UltraSlotId,
  getDefaultUltraSideOrder,
  partitionUltraSidePills,
} from "../utils/ultraLayout";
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
import { SystemTelemetryExpandedCard, TelemetryTab } from "./plugins/SystemTelemetryWidget";
import { VolumeExpandedCard } from "./plugins/VolumeWidget";
import { WeatherExpandedCard } from "./plugins/WeatherWidget";
import { MeetingsExpandedCard } from "./plugins/MeetingsWidget";
import { ContactsExpandedCard } from "./plugins/WhatsAppWidget";
import { CalendarExpandedCard } from "./plugins/CalendarWidget";
import { DriveExpandedCard } from "./plugins/DriveWidget";
import { FileToolsExpandedCard } from "./plugins/FileToolsWidget";
import { ScreenshotExpandedCard } from "./plugins/ScreenshotWidget";
import { ClipboardDropShelfExpandedCard } from "./plugins/ClipboardDropShelfWidget";
import { QuickActionsExpandedCard } from "./plugins/QuickActionsWidget";
import { SpotlightExpandedCard } from "./plugins/SpotlightWidget";
import { FocusExpandedCard } from "./plugins/FocusWidget";

const COLLAPSED_HEIGHT = 36;
const ULTRA_COMPACT_HEIGHT = 26;
const EAR_RADIUS = 16;
const ULTRA_EAR_RADIUS = 12;
const BOTTOM_RADIUS = 20;
const ULTRA_BOTTOM_RADIUS = 13;

const ULTRA_WHEEL_THRESHOLD = 48;
const ULTRA_WHEEL_COOLDOWN_MS = 620;
const ULTRA_COLLAPSE_COMMIT_MS = 380;
const ULTRA_EXIT_LEAD_MS = 140;
const ULTRA_PILL_GAP_PX = 6;
const ULTRA_EDGE_PAD_PX = 9; // + 3px di margine esterno della prima/ultima pillola = 12px visivi

type UltraSlotRefFn = (el: HTMLElement | null) => void;

interface UltraMorphGeometry {
  width: number;
  height: number;
}

function normalizeWheelDeltaY(e: React.WheelEvent): number {
  if (e.deltaMode === 1) return e.deltaY * 33;
  if (e.deltaMode === 2) return e.deltaY * 360;
  return e.deltaY;
}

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
  webRadio: ReturnType<typeof useWebRadio>;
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
  webRadio,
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
  const [quickActionsPrefs, setQuickActionsPrefs] =
    useState<QuickActionsPreferences>(() =>
      loadSavedJson(QUICKACTIONS_PREFS_KEY, DEFAULT_QUICKACTIONS_PREFS)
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
  } = useVolume();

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
      setPinnedPlugin("clipboard");
      setHoveredPlugin("clipboard");
    }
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
    refreshScreenshots,
    captureNow,
    openFile: openScreenshotFile,
    deleteFile: deleteScreenshotFile,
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
  const notchSpotlightRef = useRef<SVGCircleElement>(null);
  const notchSpotlightRafRef = useRef<number | null>(null);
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
            if (lastSentBackdropRef.current.visible) {
              invoke("update_notch_backdrop_geometry", {
                geom: {
                  x: lastSentBackdropRef.current.x,
                  y: 0,
                  width: lastSentBackdropRef.current.width,
                  height: lastSentBackdropRef.current.height,
                  earRadius: lastSentBackdropRef.current.ear,
                  bottomRadius: lastSentBackdropRef.current.bot,
                  visible: true,
                },
              }).catch(() => {});
            }
          }
        }, 230);
      }
    }
  }, []);

  const beginSmoothCollapseToUltra = useCallback(() => {
    if (isCollapsingRef.current) return;
    isCollapsingRef.current = true;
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
      setBarBehaviorPrefs(
        loadSavedJson(BAR_BEHAVIOR_PREFS_KEY, DEFAULT_BAR_BEHAVIOR_PREFS)
      );
      setQuickActionsPrefs(
        loadSavedJson(QUICKACTIONS_PREFS_KEY, DEFAULT_QUICKACTIONS_PREFS)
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
      case "quickactions":
        refreshQuickActions();
        break;
      default:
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

  useEffect(() => {
    const measureInner = () => {
      if (isCollapsingRef.current || wheelSqueezeActiveRef.current) return;
      if (iconsRowRef.current) {
        const w = Math.ceil(iconsRowRef.current.scrollWidth);
        if (w > 0) {
          setIconsRowWidth(w);
          reportBarWidthRef.current(Math.max(96, w));
        }
      }
      if ((activePlugin || isOverflowDrawerVisible) && expandedInnerEl) {
        const h = Math.ceil(expandedInnerEl.getBoundingClientRect().height);
        if (h > 0) setContentHeight(h);
      } else if (!activePlugin && !isOverflowDrawerVisible) {
        setContentHeight(0);
      }
    };

    measureInner();
    const ro = new ResizeObserver(measureInner);
    if (iconsRowRef.current) ro.observe(iconsRowRef.current);
    if (expandedInnerEl) ro.observe(expandedInnerEl);

    return () => ro.disconnect();
  }, [activePlugin, isOverflowDrawerVisible, expandedInnerEl, plugins]);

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

  const getTabWidth = (pluginId: PluginId): number => {
    switch (pluginId) {
      case "drive":
        return 496;
      case "clipboard":
        return 520;
      case "notes":
        return 520;
      case "filetools":
        return 504;
      case "meetings":
        return 436;
      case "calendar":
        return 496;
      case "weather":
        return 480;
      case "screenshot":
        return 496;
      case "media": {
        const showR = mediaPrefs.showRadio ?? true;
        const showL = mediaPrefs.showLyrics;
        if (showL && showR) return 708;
        if (showL || showR) return 496;
        return 340;
      }
      case "whatsapp":
        return 520;
      case "spotlight":
        return 476;
      case "sysmon":
        return 432;
      default:
        return 360;
    }
  };

  // Larghezza adattiva: da chiusa occupa solo la riga icone reale, espandendosi orizzontalmente solo quando serve
  const collapsedWidth = Math.max(96, iconsRowWidth);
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
    visible: boolean;
  }>({ x: -1, width: -1, height: -1, ear: -1, bot: -1, visible: false });
  const nativeAcrylicVisible = Boolean(
    (appearancePrefs.nativeAcrylic ?? true) &&
      appearancePrefs.barOpacity >= 5 &&
      appearancePrefs.barOpacity <= 98
  );

  useEffect(() => {
    let rafId = 0;
    let cancelled = false;
    let framesAtTarget = 0;

    const syncGeometry = () => {
      if (cancelled) return;
      if (notchRef.current) {
        const rect = notchRef.current.getBoundingClientRect();
        if (rect.height > 0 && rect.width > 0) {
          const roundedH = Math.round(rect.height * 2) / 2;
          const roundedInnerW = Math.round(rect.width * 2) / 2;
          setLiveHeight((prev) =>
            Math.abs(prev - roundedH) > 0.25 ? roundedH : prev
          );
          setLiveWidth((prev) =>
            Math.abs(prev - roundedInnerW) > 0.5 ? roundedInnerW : prev
          );

          const curCompactT = Math.min(
            1,
            Math.max(0, (COLLAPSED_HEIGHT - roundedH) / (COLLAPSED_HEIGHT - ULTRA_COMPACT_HEIGHT))
          );
          const curEarR = EAR_RADIUS + (ULTRA_EAR_RADIUS - EAR_RADIUS) * curCompactT;
          const curBotR = BOTTOM_RADIUS + (ULTRA_BOTTOM_RADIUS - BOTTOM_RADIUS) * curCompactT;
          const nextX = Math.round((rect.left - curEarR) * 2) / 2;
          const nextW = Math.round((roundedInnerW + curEarR * 2) * 2) / 2;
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

          const prevA = lastSentBackdropRef.current;
          if (
            prevA.visible !== nativeAcrylicVisible ||
            (nativeAcrylicVisible &&
              (Math.abs(prevA.x - nextX) >= 0.5 ||
                Math.abs(prevA.width - nextW) >= 0.5 ||
                Math.abs(prevA.height - roundedH) >= 0.5 ||
                Math.abs(prevA.ear - curEarR) >= 0.25 ||
                Math.abs(prevA.bot - curBotR) >= 0.25))
          ) {
            lastSentBackdropRef.current = {
              x: nextX,
              width: nextW,
              height: roundedH,
              ear: curEarR,
              bot: curBotR,
              visible: nativeAcrylicVisible,
            };
            invoke("update_notch_backdrop_geometry", {
              geom: {
                x: nextX,
                y: 0,
                width: nextW,
                height: roundedH,
                earRadius: curEarR,
                bottomRadius: curBotR,
                visible: nativeAcrylicVisible,
              },
            }).catch(() => {});
          }

          if (
            Math.abs(rect.height - targetHeight) < 0.35 &&
            Math.abs(rect.width - targetWidth) < 0.5
          ) {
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
  }, [targetWidth, targetHeight, nativeAcrylicVisible]);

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

  const pendingNotesCount = notes.items.filter(
    (i) => i.isTodo && !i.done
  ).length;
  const gmailUnreadCount =
    google.authenticated && google.hasGmailAccess
      ? google.unreadMailCount ?? 0
      : 0;

  const containerTransition = isCollapsingToUltra
    ? getUltraMorphTransition(appearancePrefs.animationsEnabled, "collapse")
    : isEnteringFromUltra
    ? getUltraMorphTransition(appearancePrefs.animationsEnabled, "expand")
    : getContainerTransition(
        appearancePrefs.animationsEnabled,
        appearancePrefs.motionPreset
      );

  const contentMotion = getContentMotionProps(
    appearancePrefs.animationsEnabled,
    appearancePrefs.motionPreset
  );

  const minNotchH =
    isCollapsingToUltra || isEnteringFromUltra || liveHeight < COLLAPSED_HEIGHT
      ? ULTRA_COMPACT_HEIGHT
      : COLLAPSED_HEIGHT;
  const safeW = Math.max(74, liveWidth);
  const safeH = Math.max(minNotchH, liveHeight);
  const compactT = Math.min(
    1,
    Math.max(0, (COLLAPSED_HEIGHT - safeH) / (COLLAPSED_HEIGHT - ULTRA_COMPACT_HEIGHT))
  );
  const activeEarR = EAR_RADIUS + (ULTRA_EAR_RADIUS - EAR_RADIUS) * compactT;
  const activeBotR = BOTTOM_RADIUS + (ULTRA_BOTTOM_RADIUS - BOTTOM_RADIUS) * compactT;
  const svgW = safeW + activeEarR * 2;
  const svgH = safeH;
  const rightInnerX = safeW + activeEarR;
  const verticalEndY = Math.max(activeEarR, svgH - activeBotR);
  const rightBottomFlatX = Math.max(
    activeEarR + activeBotR,
    rightInnerX - activeBotR
  );
  const leftBottomFlatX = Math.min(
    rightBottomFlatX,
    activeEarR + activeBotR
  );

  const notchFillPath = [
    `M 0 -1`,
    `L ${svgW} -1`,
    `L ${svgW} 0`,
    `A ${activeEarR} ${activeEarR} 0 0 0 ${rightInnerX} ${activeEarR}`,
    `L ${rightInnerX} ${verticalEndY}`,
    `A ${activeBotR} ${activeBotR} 0 0 1 ${rightBottomFlatX} ${svgH}`,
    `L ${leftBottomFlatX} ${svgH}`,
    `A ${activeBotR} ${activeBotR} 0 0 1 ${activeEarR} ${verticalEndY}`,
    `L ${activeEarR} ${activeEarR}`,
    `A ${activeEarR} ${activeEarR} 0 0 0 0 0`,
    `Z`,
  ].join(" ");

  const notchStrokePath = [
    `M ${svgW} 0`,
    `A ${activeEarR} ${activeEarR} 0 0 0 ${rightInnerX} ${activeEarR}`,
    `L ${rightInnerX} ${verticalEndY}`,
    `A ${activeBotR} ${activeBotR} 0 0 1 ${rightBottomFlatX} ${svgH - 0.5}`,
    `L ${leftBottomFlatX} ${svgH - 0.5}`,
    `A ${activeBotR} ${activeBotR} 0 0 1 ${activeEarR} ${verticalEndY}`,
    `L ${activeEarR} ${activeEarR}`,
    `A ${activeEarR} ${activeEarR} 0 0 0 0 0`,
  ].join(" ");

  const innerEar = activeEarR + 1;
  const innerRightX = rightInnerX - 1;
  const innerBotR = Math.max(4, activeBotR - 1);
  const innerRightFlatX = Math.max(
    innerEar + innerBotR,
    innerRightX - innerBotR
  );
  const innerLeftFlatX = Math.min(innerRightFlatX, innerEar + innerBotR);

  const innerVertEndCleanY = Math.max(activeEarR, svgH - 1.5 - innerBotR);
  const innerNotchRimPath = [
    `M ${svgW} -1`,
    `A ${innerEar} ${innerEar} 0 0 0 ${innerRightX} ${activeEarR}`,
    `L ${innerRightX} ${innerVertEndCleanY}`,
    `A ${innerBotR} ${innerBotR} 0 0 1 ${innerRightFlatX} ${svgH - 1.5}`,
    `L ${innerLeftFlatX} ${svgH - 1.5}`,
    `A ${innerBotR} ${innerBotR} 0 0 1 ${innerEar} ${innerVertEndCleanY}`,
    `L ${innerEar} ${activeEarR}`,
    `A ${innerEar} ${innerEar} 0 0 0 0 -1`,
  ].join(" ");

  const surfaceVisuals = resolveSurfaceVisuals(
    appearancePrefs.surfaceTheme,
    effectiveTheme,
    appearancePrefs.barOpacity
  );
  const notchShadowFilter = resolveBarShadowFilter(
    appearancePrefs.barShadowIntensity,
    appearancePrefs.barShadowBlur,
    surfaceVisuals.fillOpacity,
    "main"
  );
  const isHighTransparency =
    opacityToTransparencyPercent(appearancePrefs.barOpacity) >= 50;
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
            const cx = clientX - rect.left + activeEarR;
            const cy = clientY - rect.top;
            circle.setAttribute("cx", cx.toFixed(1));
            circle.setAttribute("cy", cy.toFixed(1));
            circle.setAttribute("opacity", "1");
          });
        }}
        onMouseLeave={() => {
          isPointerInsideRef.current = false;
          if (notchSpotlightRafRef.current !== null) {
            window.cancelAnimationFrame(notchSpotlightRafRef.current);
            notchSpotlightRafRef.current = null;
          }
          notchSpotlightRef.current?.setAttribute("opacity", "0");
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
        } ${isHighTransparency ? "wdi-surface-high-transparency" : ""}`}
      >
        <svg
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${svgW} ${svgH}`}
          style={{ left: -activeEarR, top: 0, filter: notchShadowFilter }}
          className="pointer-events-none absolute -z-10 overflow-visible"
        >
          <defs>
            <clipPath id="wdi-notch-clip">
              <path d={notchFillPath} />
            </clipPath>
            <linearGradient
              id="wdi-notch-rim-grad"
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor={surfaceVisuals.innerRimTopColor} stopOpacity="0" />
              <stop offset="18%" stopColor={surfaceVisuals.innerRimTopColor} stopOpacity="1" />
              <stop
                offset="100%"
                stopColor={surfaceVisuals.innerRimBottomColor}
              />
            </linearGradient>
            <linearGradient id="wdi-notch-sheen" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={surfaceVisuals.topSheenColor} stopOpacity="1" />
              <stop offset="55%" stopColor={surfaceVisuals.topSheenColor} stopOpacity="0" />
            </linearGradient>
            <linearGradient id="wdi-liquid-caustic-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0" />
              <stop offset="50%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0.85" />
              <stop offset="100%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0" />
            </linearGradient>
            <radialGradient id="wdi-notch-cursor-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="1" />
              <stop offset="100%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0" />
            </radialGradient>
            <filter id="wdi-liquid-goo" x="-25%" y="-35%" width="150%" height="190%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="4.5" result="blur" />
              <feColorMatrix
                in="blur"
                mode="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
                result="goo"
              />
            </filter>
            <clipPath id="wdi-liquid-top-guard">
              <rect x="-40" y="0" width={svgW + 80} height={svgH + 64} />
            </clipPath>
            <pattern
              id="wdi-notch-noise"
              width="48"
              height="48"
              patternUnits="userSpaceOnUse"
            >
              <image href={WDI_NOISE_DATA_URI} width="48" height="48" />
            </pattern>
          </defs>
          {(appearancePrefs.liquidMorph ?? true) &&
            appearancePrefs.animationsEnabled &&
            (isCollapsingToUltra || isEnteringFromUltra) &&
            surfaceVisuals.fillOpacity > 0.08 && (
              <g clipPath="url(#wdi-liquid-top-guard)">
                <g filter="url(#wdi-liquid-goo)">
                  <rect
                    x={activeEarR + 2}
                    y={-28}
                    width={Math.max(24, safeW - 4)}
                    height={Math.max(32, svgH + 24)}
                    rx={activeBotR}
                    fill={surfaceVisuals.fillColor}
                    fillOpacity={surfaceVisuals.fillOpacity}
                  />
                  <motion.ellipse
                    cx={svgW / 2}
                    initial={
                      isCollapsingToUltra
                        ? { cy: svgH - 6, rx: Math.min(48, safeW * 0.24), ry: 7, opacity: 0.9 }
                        : { cy: svgH + 10, rx: 22, ry: 8, opacity: 0.85 }
                    }
                    animate={
                      isCollapsingToUltra
                        ? { cy: ULTRA_COMPACT_HEIGHT + 4, rx: 14, ry: 5, opacity: 0 }
                        : { cy: svgH - 6, rx: Math.min(54, safeW * 0.28), ry: 6, opacity: 0 }
                    }
                    transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                    fill={surfaceVisuals.fillColor}
                    fillOpacity={surfaceVisuals.fillOpacity}
                  />
                </g>
              </g>
            )}
          <path
            d={notchFillPath}
            fill={surfaceVisuals.fillColor}
            fillOpacity={surfaceVisuals.fillOpacity}
            className="transition-colors duration-200"
          />
          {(appearancePrefs.glassEffects ?? true) && surfaceVisuals.fillOpacity > 0.04 && (
            <g clipPath="url(#wdi-notch-clip)">
              <rect x="0" y="0" width={svgW} height={svgH} fill="url(#wdi-notch-sheen)" />
              <rect
                x="0"
                y="0"
                width={svgW}
                height={svgH}
                fill="url(#wdi-notch-noise)"
                opacity={surfaceVisuals.noiseOpacity}
              />
              {(appearancePrefs.liquidMorph ?? true) &&
                appearancePrefs.animationsEnabled &&
                (activePlugin || isOverflowDrawerVisible || isEnteringFromUltra) && (
                  <rect
                    key={activePlugin ?? (isOverflowDrawerVisible ? "overflow" : "wake")}
                    x="0"
                    y="0"
                    width={Math.max(120, svgW * 0.45)}
                    height={svgH}
                    fill="url(#wdi-liquid-caustic-grad)"
                    className="wdi-liquid-caustic"
                  />
                )}
              <circle
                ref={notchSpotlightRef}
                cx={svgW / 2}
                cy={16}
                r="138"
                fill="url(#wdi-notch-cursor-glow)"
                opacity="0"
                style={{ transition: "opacity 220ms ease" }}
              />
            </g>
          )}
          <g clipPath="url(#wdi-notch-clip)">
            <path
              d={innerNotchRimPath}
              fill="none"
              strokeWidth="0.9"
              stroke="url(#wdi-notch-rim-grad)"
              strokeOpacity={surfaceVisuals.fillOpacity}
            />
          </g>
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
                : { opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }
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
                if (nativeAcrylicVisible) {
                  const sRect = notchRef.current.getBoundingClientRect();
                  const sW = sRect.width + activeEarR * 2;
                  const sX = sRect.left - activeEarR;
                  invoke("update_notch_backdrop_geometry", {
                    geom: {
                      x: Math.round(sX * 2) / 2,
                      y: 0,
                      width: Math.round(sW * 2) / 2,
                      height: Math.round(sRect.height * 2) / 2,
                      earRadius: activeEarR,
                      bottomRadius: activeBotR,
                      visible: true,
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
            className={`wdi-bar-icons flex shrink-0 items-center justify-center gap-1 px-4 ${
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
                        ? "wdi-chip-active transition-transform duration-150 cursor-pointer scale-105"
                        : "transition-transform duration-150 cursor-pointer hover:bg-black/[0.06] dark:hover:bg-white/10"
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
                      gmailUnreadCount={gmailUnreadCount}
                      dropshelfCount={dropShelf.items.length}
                      isDropTargetOver={isDragOverBar}
                      micInUse={meetings.micInUse}
                      cameraInUse={meetings.cameraInUse}
                      micMuted={meetings.micMuted}
                      weatherIconStyle={appearancePrefs.weatherIconStyle}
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
              className={`wdi-icon-chip flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold transition cursor-pointer ${
                isOverflowDrawerVisible
                  ? "wdi-chip-active bg-black/12 dark:bg-white/18"
                  : "text-zinc-900 hover:bg-black/10 dark:text-white dark:hover:bg-white/15"
              }`}
            >
              <span className="wdi-icon-glyph leading-none">⋯</span>
            </button>
          )}

          {/* Separatore verticale */}
          <div className="wdi-bar-divider mx-0.5 h-4 w-px" />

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

        {/* CONTENUTO DEL PLUGIN ESPANSO SINCRONIZZATO ALL'APERTURA DELLA LINGUETTA */}
        <div
          style={{
            maxHeight: Math.max(0, liveHeight - COLLAPSED_HEIGHT),
          }}
          className="w-full overflow-hidden rounded-b-[20px]"
        >
          {isOverflowDrawerVisible && (
            <motion.div
              key="wdi-overflow-drawer"
              ref={setExpandedInnerEl}
              initial={contentMotion.initial}
              animate={contentMotion.animate}
              transition={contentMotion.transition}
              className="px-3.5 pb-3 pt-1"
            >
              <div className="mb-2 h-px w-full bg-black/10 dark:bg-white/10" />
              <div className="grid grid-cols-4 gap-1.5">
                {overflowBarPlugins.map((plugin) => (
                  <button
                    key={plugin.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOverflowOpen(false);
                      clearLiveActivityTimer();
                      setLiveActivityPlugin(null);
                      setPinnedPlugin(plugin.id);
                    }}
                    className="group flex flex-col items-center justify-center gap-1 rounded-xl border border-black/8 bg-black/[0.03] px-1.5 py-2 text-center transition hover:bg-black/[0.08] dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/[0.1] cursor-pointer"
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
                      isHighlighted={false}
                      screenshotCount={screenshots.items.length}
                      clipboardCount={clipboard.items.length}
                      pendingNotesCount={pendingNotesCount}
                      whatsappUnreadCount={whatsapp.unreadCount}
                    gmailUnreadCount={gmailUnreadCount}
                      dropshelfCount={dropShelf.items.length}
                      isDropTargetOver={isDragOverBar}
                      micInUse={meetings.micInUse}
                      cameraInUse={meetings.cameraInUse}
                      micMuted={meetings.micMuted}
                      weatherIconStyle={appearancePrefs.weatherIconStyle}
                    />
                    <span className="line-clamp-1 w-full text-[8.5px] font-semibold leading-tight opacity-85">
                      {plugin.label}
                    </span>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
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
                    dynamicMediaBackground={appearancePrefs.dynamicMediaBackground ?? true}
                    animationsEnabled={appearancePrefs.animationsEnabled}
                    audioOutputDevices={volume?.outputDevices ?? []}
                    activeAudioDeviceId={volume?.activeDeviceId ?? ""}
                    onSelectAudioOutputDevice={selectOutputDevice}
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
                    dynamicCanvasEffects={appearancePrefs.dynamicCanvasEffects ?? true}
                    animationsEnabled={appearancePrefs.animationsEnabled}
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
                    onOpenCalendar={() => {
                      clearLiveActivityTimer();
                      setLiveActivityPlugin(null);
                      setPinnedPlugin("calendar");
                      setHoveredPlugin("calendar");
                    }}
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
                    onUpdateEvent={updateCalendarEvent}
                    onDeleteEvent={deleteCalendarEvent}
                    onOpenUrl={openUrl}
                  />
                )}

                {activePlugin === "filetools" && (
                  <FileToolsExpandedCard
                    prefs={fileToolsPrefs}
                    onUpdatePrefs={(patch) => {
                      setFileToolsPrefs((prev) => {
                        const next = { ...prev, ...patch };
                        savePrefJson(FILETOOLS_PREFS_KEY, next);
                        return next;
                      });
                    }}
                    activeTool={fileTools.activeTool}
                    filePaths={fileTools.filePaths}
                    isDragOver={fileTools.isDragOver}
                    isBusy={fileTools.isBusy}
                    progress={fileTools.progress}
                    result={fileTools.result}
                    errorMsg={fileTools.errorMsg}
                    pdfPageCount={fileTools.pdfPageCount}
                    onSelectTool={fileTools.selectTool}
                    onPickFiles={fileTools.pickFiles}
                    onRemoveFileAt={fileTools.removeFileAt}
                    onMoveFile={fileTools.moveFile}
                    onClearFiles={fileTools.clearFiles}
                    onOpenFolder={fileTools.openFolder}
                    onSendToShelf={(paths) => {
                      addPathsToDropShelf(paths);
                      setPinnedPlugin("clipboard");
                      setHoveredPlugin("clipboard");
                    }}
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
                    onAddToShelf={(fp) => {
                      addPathsToDropShelf([fp]);
                    }}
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
                    onDeleteFile={deleteScreenshotFile}
                    onSendToShelf={(fp) => {
                      addPathsToDropShelf([fp]);
                      setPinnedPlugin("clipboard");
                      setHoveredPlugin("clipboard");
                    }}
                    onSendToFileTools={(fp) => {
                      fileTools.loadFilesFromExternal([fp]);
                      setPinnedPlugin("filetools");
                      setHoveredPlugin("filetools");
                    }}
                    onCopyToClipboard={copyScreenshotToClipboard}
                  />
                )}

                {activePlugin === "clipboard" && (
                  <ClipboardDropShelfExpandedCard
                    clipboard={clipboard}
                    clipboardPrefs={clipboardPrefs}
                    clipboardFeedbackId={clipboardFeedbackId}
                    onTriggerClipboardItem={handleTriggerClipboard}
                    onTogglePinClipboard={togglePinClipboardItem}
                    onDeleteClipboardItem={deleteClipboardItem}
                    onClearClipboardHistory={() => clearClipboardHistory(false)}
                    onSendClipboardToNotes={(text) => {
                      addNoteItem(text, true);
                      setPinnedPlugin("notes");
                      setHoveredPlugin("notes");
                    }}
                    onSendClipboardImageToShelf={(fp) => {
                      addPathsToDropShelf([fp]);
                    }}
                    shelf={dropShelf}
                    isDragOverBar={isDragOverBar}
                    isDropShelfBusy={isDropShelfBusy}
                    dropShelfFeedbackMsg={dropShelfFeedback}
                    dropShelfErrorMsg={dropShelfError}
                    onPickFiles={pickFilesForDropShelf}
                    onRemoveShelfItem={removeDropShelfItem}
                    onClearShelf={clearDropShelf}
                    onOpenShelfItem={openDropShelfItem}
                    onRevealShelfItem={revealDropShelfItem}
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

                {activePlugin === "notes" && (
                  <FocusExpandedCard
                    notes={notes}
                    notesPrefs={notesPrefs}
                    onAddNote={addNoteItem}
                    onToggleNoteDone={toggleNoteDone}
                    onToggleNotePin={toggleNotePin}
                    onSetNoteTag={setNoteTag}
                    onDeleteNote={deleteNoteItem}
                    onClearCompletedNotes={clearCompletedNotes}
                    pomodoro={pomodoro}
                    pomodoroPrefs={pomodoroPrefs}
                    onPomodoroToggleRunning={onPomodoroToggleRunning}
                    onPomodoroReset={onPomodoroReset}
                    onPomodoroSwitchPhase={onPomodoroSwitchPhase}
                  />
                )}

                {activePlugin === "weather" && (
                  <WeatherExpandedCard
                    weather={weather}
                    prefs={weatherPrefs}
                    iconStyle={appearancePrefs.weatherIconStyle}
                    dynamicCanvasEffects={appearancePrefs.dynamicCanvasEffects ?? true}
                    animationsEnabled={appearancePrefs.animationsEnabled}
                    onRefresh={refresh}
                    onSelectCity={(cityName) => {
                      setCity(cityName);
                      onUpdateWeatherPrefs({ ...weatherPrefs, city: cityName });
                    }}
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
                    enabledActions={quickActionsPrefs.enabledActions}
                    actionError={quickActionError}
                    busyAction={quickBusyAction}
                    onToggleBluetooth={toggleBluetooth}
                    onToggleWifi={toggleWifi}
                    onToggleAirplaneMode={toggleAirplaneMode}
                    onEmptyRecycleBin={emptyRecycleBin}
                    onRunSystemAction={runSystemAction}
                  />
                )}

                {activePlugin === "sysmon" && (
                  <SystemTelemetryExpandedCard
                    activeTab={telemetryTab}
                    onSelectTab={setTelemetryTab}
                    sysmon={sysmon}
                    sysMonPrefs={sysMonPrefs}
                    cpuHistory={cpuHistory}
                    ramHistory={ramHistory}
                    killError={killError}
                    onTerminateProcess={terminateProcess}
                    network={network}
                    networkPrefs={networkPrefs}
                    dlHistory={dlHistory}
                    ulHistory={ulHistory}
                    onResetNetworkSession={resetNetworkSession}
                    battery={battery}
                    profileError={profileError}
                    brightnessError={brightnessError}
                    onSelectPowerProfile={selectPowerProfile}
                    onSetBrightness={setBrightnessPercent}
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
  slotRef?: UltraSlotRefFn;
  slotStyle?: React.CSSProperties;
  onWakeToMeetings: () => void;
}> = ({ slotRef, slotStyle, onWakeToMeetings }) => {
  const { meetings, toggleMicMute } = useMeetings();
  if (!meetings.micInUse && !meetings.cameraInUse) return null;

  return (
    <button
      ref={slotRef}
      style={slotStyle}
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
      className="mx-[3px] flex h-[18px] shrink-0 items-center gap-1 rounded-full bg-black/[0.08] px-1.5 transition hover:bg-black/15 dark:bg-white/[0.1] dark:hover:bg-white/20 cursor-pointer"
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
  slotRef?: UltraSlotRefFn;
  slotStyle?: React.CSSProperties;
  onWakeToMedia: () => void;
}> = ({ mediaPrefs, radioName, radioPlaying, slotRef, slotStyle, onWakeToMedia }) => {
  const { media, lyrics, livePositionMs } = useSmtcMedia({
    positionTickMs: !radioPlaying && mediaPrefs.showCompactLyricLine ? 200 : 0,
    skipApps: true,
  });

  if (radioPlaying && radioName) {
    return (
      <button
        ref={slotRef}
        style={slotStyle}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onWakeToMedia();
        }}
        title={`${radioName} · In diretta · Clicca per aprire Media Control`}
        className="mx-[3px] flex h-[18px] max-w-[140px] shrink-0 items-center gap-1 rounded-full bg-rose-500/15 px-1.5 text-[9.5px] text-rose-700 transition hover:bg-rose-500/25 dark:text-rose-300 cursor-pointer"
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
      ref={slotRef}
      style={slotStyle}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onWakeToMedia();
      }}
      title={`${media.title}${media.artist ? ` · ${media.artist}` : ""}${
        activeCompactLyric ? `\n♪ ${activeCompactLyric}` : ""
      } · Clicca per aprire Media Control`}
      className={`mx-[3px] flex h-[18px] ${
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
  slotRef?: UltraSlotRefFn;
  slotStyle?: React.CSSProperties;
  onWakeToPomodoro: () => void;
}> = ({ pomodoro, slotRef, slotStyle, onWakeToPomodoro }) => {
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
      ref={slotRef}
      style={slotStyle}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onWakeToPomodoro();
      }}
      title="Timer Pomodoro attivo · Clicca per aprire"
      className="mx-[3px] flex h-[18px] shrink-0 items-center gap-1 rounded-full bg-rose-500/15 px-1.5 text-[9.5px] font-bold tabular-nums text-rose-600 transition hover:bg-rose-500/25 dark:text-rose-300 cursor-pointer"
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
  slotRef?: UltraSlotRefFn;
  slotStyle?: React.CSSProperties;
  onWakeToWeather: () => void;
}> = ({ weatherPrefs, weatherIconStyle, slotRef, slotStyle, onWakeToWeather }) => {
  const { weather } = useWeather(weatherPrefs.city);
  if (!weather) return null;

  const tempVal = Math.round(
    weatherPrefs.unit === "F" ? (weather.tempC * 9) / 5 + 32 : weather.tempC
  );

  return (
    <button
      ref={slotRef}
      style={slotStyle}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onWakeToWeather();
      }}
      title={`${weather.city}: ${weather.conditionLabel} · Clicca per aprire Meteo`}
      className="mx-[3px] flex h-[18px] shrink-0 items-center gap-1 rounded-full bg-black/[0.06] px-1.5 text-[9.5px] font-bold tabular-nums transition hover:bg-black/12 dark:bg-white/[0.09] dark:hover:bg-white/15 cursor-pointer"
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

const UltraGooglePills: React.FC<{
  showUnreadMail: boolean;
  showCalendarEvent: boolean;
  mailSlotRef?: UltraSlotRefFn;
  mailSlotStyle?: React.CSSProperties;
  calendarSlotRef?: UltraSlotRefFn;
  calendarSlotStyle?: React.CSSProperties;
  onWakeToCalendar: () => void;
}> = ({
  showUnreadMail,
  showCalendarEvent,
  mailSlotRef,
  mailSlotStyle,
  calendarSlotRef,
  calendarSlotStyle,
  onWakeToCalendar,
}) => {
  const { google, openUrl } = useGoogleWorkspace();
  if (!google.authenticated) return null;

  const unreadCount = google.unreadMailCount ?? 0;
  const d = new Date();
  const todayIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
  const nextEvent = showCalendarEvent
    ? google.events.find((e) => !e.isPast && e.dateIso === todayIso) ?? null
    : null;

  const renderMail = showUnreadMail && google.hasGmailAccess && unreadCount > 0;
  if (!renderMail && !nextEvent) return null;

  return (
    <>
      {renderMail && (
        <button
          ref={mailSlotRef}
          style={mailSlotStyle}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openUrl("https://mail.google.com");
          }}
          title={`${unreadCount} email non lette in Gmail · Clicca per aprire la casella`}
          className="mx-[3px] flex h-[18px] shrink-0 items-center gap-1 rounded-full bg-amber-500/20 px-1.5 text-[9.5px] font-bold tabular-nums text-amber-800 transition hover:bg-amber-500/30 dark:text-amber-200 cursor-pointer"
        >
          <svg
            className="h-2.5 w-2.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            viewBox="0 0 24 24"
          >
            <rect x="2" y="4" width="20" height="16" rx="2" />
            <path strokeLinecap="round" strokeLinejoin="round" d="m22 7-10 6L2 7" />
          </svg>
          <span className="leading-none">{unreadCount > 99 ? "99+" : unreadCount}</span>
        </button>
      )}
      {nextEvent && (
        <button
          ref={calendarSlotRef}
          style={calendarSlotStyle}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onWakeToCalendar();
          }}
          title={`${nextEvent.title} (${nextEvent.timeRange}) · Clicca per aprire Calendar`}
          className="mx-[3px] flex h-[18px] max-w-[140px] shrink-0 items-center gap-1 rounded-full bg-indigo-500/20 px-1.5 text-[9px] font-bold text-indigo-800 transition hover:bg-indigo-500/30 dark:text-indigo-200 cursor-pointer"
        >
          <svg
            className="h-2.5 w-2.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            viewBox="0 0 24 24"
          >
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path strokeLinecap="round" d="M16 2v4M8 2v4M3 10h18" />
          </svg>
          <span className="truncate leading-none">
            {nextEvent.isAllDay ? nextEvent.title : `${nextEvent.timeRange.split(" - ")[0]} ${nextEvent.title}`}
          </span>
        </button>
      )}
    </>
  );
};

const UltraWhatsAppPill: React.FC<{
  slotRef?: UltraSlotRefFn;
  slotStyle?: React.CSSProperties;
  onWakeToWhatsApp: () => void;
}> = ({ slotRef, slotStyle, onWakeToWhatsApp }) => {
  const { whatsapp } = useWhatsApp();
  if (whatsapp.unreadCount <= 0) return null;

  return (
    <button
      ref={slotRef}
      style={slotStyle}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onWakeToWhatsApp();
      }}
      title={`${whatsapp.unreadCount} messaggi WhatsApp non letti · Clicca per aprire`}
      className="mx-[3px] flex h-[18px] shrink-0 items-center gap-1 rounded-full bg-emerald-500/20 px-1.5 text-[9.5px] font-bold tabular-nums text-emerald-800 transition hover:bg-emerald-500/30 dark:text-emerald-200 cursor-pointer"
    >
      <svg
        className="h-2.5 w-2.5 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"
        />
      </svg>
      <span className="leading-none">{whatsapp.unreadCount}</span>
    </button>
  );
};

const UltraBatteryPill: React.FC<{
  slotRef?: UltraSlotRefFn;
  slotStyle?: React.CSSProperties;
  onWakeToBattery: () => void;
}> = ({ slotRef, slotStyle, onWakeToBattery }) => {
  const { battery } = useBattery();
  if (!battery || !battery.hasBattery) return null;

  const isLow = battery.percent <= 20 && !battery.isCharging;
  const toneClass = battery.isCharging
    ? "bg-emerald-500/20 text-emerald-800 dark:text-emerald-200"
    : isLow
    ? "bg-rose-500/25 text-rose-800 dark:text-rose-200"
    : "bg-lime-500/18 text-lime-900 dark:text-lime-200";

  return (
    <button
      ref={slotRef}
      style={slotStyle}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onWakeToBattery();
      }}
      title={`Batteria ${battery.percent}%${battery.isCharging ? " (In carica)" : ""} · Clicca per aprire Batteria`}
      className={`mx-[3px] flex h-[18px] shrink-0 items-center gap-1 rounded-full px-1.5 text-[9.5px] font-bold tabular-nums transition hover:opacity-85 cursor-pointer ${toneClass}`}
    >
      <svg
        className="h-2.5 w-3 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
      >
        <rect x="2" y="7" width="18" height="10" rx="2" />
        <path strokeLinecap="round" d="M22 10v4" />
      </svg>
      <span className="leading-none">
        {battery.percent}%{battery.isCharging ? "⚡" : ""}
      </span>
    </button>
  );
};

// Modalità "Ultra-compatta": mostra solo le pillole attive/in uso (se abilitate) e il pulsante per riaprire la barra
const UltraCompactPill: React.FC<{
  effectiveTheme: "light" | "dark";
  appearancePrefs: AppearancePreferences;
  compactPrefs: CompactIndicatorsPreferences;
  barBehaviorPrefs: BarBehaviorPreferences;
  mediaPrefs: MediaPreferences;
  weatherPrefs: WeatherPreferences;
  pomodoro: PomodoroState;
  radioName: string | null;
  radioPlaying: boolean;
  morphFromBar: UltraMorphGeometry | null;
  expandTargetWidth: number;
  externalExpandSeq: number;
  onReportPillWidth: (width: number) => void;
  onFinishExpandToNormal: (
    from: UltraMorphGeometry,
    pluginId?: PluginId,
    tab?: TelemetryTab
  ) => void;
  onNotifyWheelToggleAttempt: () => boolean;
}> = ({
  effectiveTheme,
  appearancePrefs,
  compactPrefs,
  barBehaviorPrefs,
  mediaPrefs,
  weatherPrefs,
  pomodoro,
  radioName,
  radioPlaying,
  morphFromBar,
  expandTargetWidth,
  externalExpandSeq,
  onReportPillWidth,
  onFinishExpandToNormal,
  onNotifyWheelToggleAttempt,
}) => {
  const pillRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const ultraSpotRef = useRef<SVGCircleElement>(null);
  const startW = morphFromBar ? Math.max(74, Math.min(720, morphFromBar.width)) : 74;
  const [ultraLayout, setUltraLayout] = useState<{
    hasCenter: boolean;
    left: UltraSidePillId[];
    right: UltraSidePillId[];
    extraLeft: number;
    extraRight: number;
    measuredWidth: number;
  }>({
    hasCenter: false,
    left: [],
    right: [],
    extraLeft: 0,
    extraRight: 0,
    measuredWidth: startW,
  });
  const slotElsRef = useRef<Partial<Record<UltraSlotId, HTMLElement | null>>>({});
  const slotCallbacksRef = useRef<Partial<Record<UltraSlotId, UltraSlotRefFn>>>({});
  const slotResizeObserverRef = useRef<ResizeObserver | null>(null);
  const measureRafRef = useRef<number | null>(null);
  const [liveW, setLiveW] = useState<number>(startW);
  const [liveH, setLiveH] = useState<number>(ULTRA_COMPACT_HEIGHT);
  const [isExiting, setIsExiting] = useState<boolean>(false);
  const isExitingRef = useRef<boolean>(false);
  const exitTimerRef = useRef<number | null>(null);
  const wheelAccumRef = useRef<number>(0);
  const wheelResetTimerRef = useRef<number | null>(null);
  const wheelStretchActiveRef = useRef<boolean>(false);
  const wheelTransformResetTimerRef = useRef<number | null>(null);
  const lastExternalExpandSeqRef = useRef<number>(externalExpandSeq);
  const liveWRef = useRef<number>(startW);
  liveWRef.current = liveW;
  const liveHRef = useRef<number>(ULTRA_COMPACT_HEIGHT);
  liveHRef.current = liveH;
  const reportPillWidthRef = useRef(onReportPillWidth);
  reportPillWidthRef.current = onReportPillWidth;
  const finishExpandRef = useRef(onFinishExpandToNormal);
  finishExpandRef.current = onFinishExpandToNormal;
  const animationsEnabledRef = useRef(appearancePrefs.animationsEnabled);
  animationsEnabledRef.current = appearancePrefs.animationsEnabled;
  const lastBoundsRef = useRef<{ x: number; width: number; height: number }>({
    x: -1,
    width: -1,
    height: -1,
  });
  const lastUltraBackdropRef = useRef<{
    x: number;
    width: number;
    height: number;
    ear: number;
    bot: number;
    visible: boolean;
  }>({ x: -1, width: -1, height: -1, ear: -1, bot: -1, visible: false });
  const ultraAcrylicVisible = Boolean(
    (appearancePrefs.nativeAcrylic ?? true) &&
      appearancePrefs.barOpacity >= 5 &&
      appearancePrefs.barOpacity <= 98
  );

  const resetWheelStretch = useCallback((animated: boolean) => {
    wheelAccumRef.current = 0;
    wheelStretchActiveRef.current = false;
    if (wheelResetTimerRef.current !== null) {
      window.clearTimeout(wheelResetTimerRef.current);
      wheelResetTimerRef.current = null;
    }
    if (wheelTransformResetTimerRef.current !== null) {
      window.clearTimeout(wheelTransformResetTimerRef.current);
      wheelTransformResetTimerRef.current = null;
    }
    const el = pillRef.current;
    if (el) {
      el.style.transition = animated
        ? "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)"
        : "";
      el.style.transform = "";
      if (animated) {
        wheelTransformResetTimerRef.current = window.setTimeout(() => {
          wheelTransformResetTimerRef.current = null;
          if (pillRef.current && !wheelStretchActiveRef.current) {
            pillRef.current.style.transition = "";
          }
        }, 230);
      }
    }
  }, []);

  const beginSmoothExpandToNormal = useCallback(
    (pluginId?: PluginId, tab?: TelemetryTab) => {
      if (isExitingRef.current) return;
      isExitingRef.current = true;
      resetWheelStretch(false);

      const snapshot: UltraMorphGeometry = {
        width: liveWRef.current,
        height: liveHRef.current,
      };
      if (!animationsEnabledRef.current) {
        finishExpandRef.current(snapshot, pluginId, tab);
        return;
      }

      setIsExiting(true);
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null;
        finishExpandRef.current(
          {
            width: liveWRef.current,
            height: liveHRef.current,
          },
          pluginId,
          tab
        );
      }, ULTRA_EXIT_LEAD_MS);
    },
    [resetWheelStretch]
  );

  useEffect(() => {
    if (externalExpandSeq !== lastExternalExpandSeqRef.current) {
      lastExternalExpandSeqRef.current = externalExpandSeq;
      beginSmoothExpandToNormal();
    }
  }, [externalExpandSeq, beginSmoothExpandToNormal]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
      }
      if (wheelTransformResetTimerRef.current !== null) {
        window.clearTimeout(wheelTransformResetTimerRef.current);
      }
    };
  }, []);

  const naturalPillW = Math.max(74, Math.min(720, ultraLayout.measuredWidth));
  const targetPillW = isExiting
    ? Math.max(
        naturalPillW,
        Math.min(expandTargetWidth, naturalPillW + Math.round((expandTargetWidth - naturalPillW) * 0.28))
      )
    : naturalPillW;
  const targetPillH = isExiting ? ULTRA_COMPACT_HEIGHT + 5 : ULTRA_COMPACT_HEIGHT;

  const pillW = Math.max(74, liveW);
  const pillH = Math.max(ULTRA_COMPACT_HEIGHT, liveH);
  const expandT = Math.min(
    1,
    Math.max(0, (pillH - ULTRA_COMPACT_HEIGHT) / (COLLAPSED_HEIGHT - ULTRA_COMPACT_HEIGHT))
  );
  const ear = ULTRA_EAR_RADIUS + (EAR_RADIUS - ULTRA_EAR_RADIUS) * expandT;
  const bot = ULTRA_BOTTOM_RADIUS + (BOTTOM_RADIUS - ULTRA_BOTTOM_RADIUS) * expandT;
  const svgW = pillW + ear * 2;
  const rightIn = pillW + ear;
  const vEnd = Math.max(ear, pillH - bot);
  const rBot = rightIn - bot;
  const lBot = ear + bot;

  const fillD = `M 0 -1 L ${svgW} -1 L ${svgW} 0 A ${ear} ${ear} 0 0 0 ${rightIn} ${ear} L ${rightIn} ${vEnd} A ${bot} ${bot} 0 0 1 ${rBot} ${pillH} L ${lBot} ${pillH} A ${bot} ${bot} 0 0 1 ${ear} ${vEnd} L ${ear} ${ear} A ${ear} ${ear} 0 0 0 0 0 Z`;
  const strokeD = `M ${svgW} 0 A ${ear} ${ear} 0 0 0 ${rightIn} ${ear} L ${rightIn} ${vEnd} A ${bot} ${bot} 0 0 1 ${rBot} ${pillH - 0.5} L ${lBot} ${pillH - 0.5} A ${bot} ${bot} 0 0 1 ${ear} ${vEnd} L ${ear} ${ear} A ${ear} ${ear} 0 0 0 0 0`;

  const measureLayout = useCallback(() => {
    if (isExitingRef.current || wheelStretchActiveRef.current) return;
    const els = slotElsRef.current;
    const expandEl = els.expand;
    const expandW =
      expandEl && expandEl.offsetWidth > 0
        ? expandEl.offsetWidth + ULTRA_PILL_GAP_PX
        : 0;
    const privacyEl = els.privacy;
    const hasCenter = Boolean(privacyEl && privacyEl.offsetWidth > 0);
    const centerW = hasCenter ? privacyEl!.offsetWidth + ULTRA_PILL_GAP_PX : 0;

    const activeSideIds = ULTRA_SIDE_ORDER.filter((id) => {
      const el = els[id];
      return Boolean(el && el.offsetWidth > 0);
    });

    const { left, right } = hasCenter
      ? partitionUltraSidePills(activeSideIds, expandW > 0)
      : { left: activeSideIds, right: [] as UltraSidePillId[] };

    const leftTotalW = left.reduce((sum, id) => {
      const el = els[id];
      return sum + (el && el.offsetWidth > 0 ? el.offsetWidth + ULTRA_PILL_GAP_PX : 0);
    }, 0);

    const rightPillsW = right.reduce((sum, id) => {
      const el = els[id];
      return sum + (el && el.offsetWidth > 0 ? el.offsetWidth + ULTRA_PILL_GAP_PX : 0);
    }, 0);
    const rightTotalW = rightPillsW + expandW;

    let extraLeft = 0;
    let extraRight = 0;
    let totalW = ULTRA_EDGE_PAD_PX * 2 + leftTotalW + rightTotalW;

    if (hasCenter) {
      const sideMax = Math.max(leftTotalW, rightTotalW);
      extraLeft = sideMax - leftTotalW;
      extraRight = sideMax - rightTotalW;
      totalW = ULTRA_EDGE_PAD_PX * 2 + sideMax * 2 + centerW;
    }

    const roundedTotal = Math.ceil(totalW);
    if (roundedTotal > 0) {
      setUltraLayout((prev) => {
        const sameLeft =
          prev.left.length === left.length &&
          prev.left.every((v, i) => v === left[i]);
        const sameRight =
          prev.right.length === right.length &&
          prev.right.every((v, i) => v === right[i]);
        if (
          prev.hasCenter === hasCenter &&
          sameLeft &&
          sameRight &&
          Math.abs(prev.extraLeft - extraLeft) < 1 &&
          Math.abs(prev.extraRight - extraRight) < 1 &&
          Math.abs(prev.measuredWidth - roundedTotal) < 1
        ) {
          return prev;
        }
        return {
          hasCenter,
          left,
          right,
          extraLeft,
          extraRight,
          measuredWidth: roundedTotal,
        };
      });
      reportPillWidthRef.current(Math.max(74, Math.min(720, roundedTotal)));
    }
  }, []);

  const scheduleMeasure = useCallback(() => {
    if (measureRafRef.current !== null) return;
    measureRafRef.current = window.requestAnimationFrame(() => {
      measureRafRef.current = null;
      measureLayout();
    });
  }, [measureLayout]);

  const getSlotRef = useCallback(
    (id: UltraSlotId): UltraSlotRefFn => {
      let cb = slotCallbacksRef.current[id];
      if (!cb) {
        cb = (el: HTMLElement | null) => {
          const prev = slotElsRef.current[id] ?? null;
          if (prev === el) return;
          if (prev) {
            slotResizeObserverRef.current?.unobserve(prev);
          }
          slotElsRef.current[id] = el;
          if (el) {
            slotResizeObserverRef.current?.observe(el);
          }
          scheduleMeasure();
        };
        slotCallbacksRef.current[id] = cb;
      }
      return cb;
    },
    [scheduleMeasure]
  );

  const getSideSlotStyle = (id: UltraSidePillId): React.CSSProperties => {
    if (!ultraLayout.hasCenter) {
      return { order: 10 + ULTRA_SIDE_ORDER.indexOf(id) };
    }
    const leftIdx = ultraLayout.left.indexOf(id);
    if (leftIdx !== -1) {
      return { order: 10 + leftIdx };
    }
    const rightIdx = ultraLayout.right.indexOf(id);
    if (rightIdx !== -1) {
      return { order: 60 + rightIdx };
    }
    return { order: getDefaultUltraSideOrder(id) };
  };

  useEffect(() => {
    const ro = new ResizeObserver(() => {
      scheduleMeasure();
    });
    slotResizeObserverRef.current = ro;
    for (const el of Object.values(slotElsRef.current)) {
      if (el) ro.observe(el);
    }
    measureLayout();
    return () => {
      if (measureRafRef.current !== null) {
        window.cancelAnimationFrame(measureRafRef.current);
        measureRafRef.current = null;
      }
      ro.disconnect();
      slotResizeObserverRef.current = null;
    };
  }, [measureLayout, scheduleMeasure]);

  useEffect(() => {
    let rafId = 0;
    let cancelled = false;
    let framesAtTarget = 0;

    const syncBounds = () => {
      if (cancelled) return;
      if (pillRef.current) {
        const rect = pillRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const roundedW = Math.round(rect.width * 2) / 2;
          const roundedH = Math.round(rect.height * 2) / 2;
          setLiveW((prev) => (Math.abs(prev - roundedW) > 0.4 ? roundedW : prev));
          setLiveH((prev) => (Math.abs(prev - roundedH) > 0.25 ? roundedH : prev));

          const curT = Math.min(
            1,
            Math.max(0, (roundedH - ULTRA_COMPACT_HEIGHT) / (COLLAPSED_HEIGHT - ULTRA_COMPACT_HEIGHT))
          );
          const curEar = ULTRA_EAR_RADIUS + (EAR_RADIUS - ULTRA_EAR_RADIUS) * curT;
          const curBot = ULTRA_BOTTOM_RADIUS + (BOTTOM_RADIUS - ULTRA_BOTTOM_RADIUS) * curT;
          const nextX = Math.round((rect.left - curEar) * 2) / 2;
          const nextW = Math.round((roundedW + curEar * 2) * 2) / 2;
          const prev = lastBoundsRef.current;
          if (
            Math.abs(prev.x - nextX) >= 0.5 ||
            Math.abs(prev.width - nextW) >= 0.5 ||
            Math.abs(prev.height - roundedH) >= 0.5
          ) {
            lastBoundsRef.current = { x: nextX, width: nextW, height: roundedH };
            invoke("update_interactive_bounds", {
              rect: {
                x: nextX,
                y: 0,
                width: nextW,
                height: roundedH,
              },
            }).catch(() => {});
          }

          const prevA = lastUltraBackdropRef.current;
          if (
            prevA.visible !== ultraAcrylicVisible ||
            (ultraAcrylicVisible &&
              (Math.abs(prevA.x - nextX) >= 0.5 ||
                Math.abs(prevA.width - nextW) >= 0.5 ||
                Math.abs(prevA.height - roundedH) >= 0.5 ||
                Math.abs(prevA.ear - curEar) >= 0.25 ||
                Math.abs(prevA.bot - curBot) >= 0.25))
          ) {
            lastUltraBackdropRef.current = {
              x: nextX,
              width: nextW,
              height: roundedH,
              ear: curEar,
              bot: curBot,
              visible: ultraAcrylicVisible,
            };
            invoke("update_notch_backdrop_geometry", {
              geom: {
                x: nextX,
                y: 0,
                width: nextW,
                height: roundedH,
                earRadius: curEar,
                bottomRadius: curBot,
                visible: ultraAcrylicVisible,
              },
            }).catch(() => {});
          }

          if (
            Math.abs(rect.width - targetPillW) < 0.5 &&
            Math.abs(rect.height - targetPillH) < 0.35
          ) {
            framesAtTarget += 1;
          } else {
            framesAtTarget = 0;
          }
        }
      }

      if (framesAtTarget < 3) {
        rafId = window.requestAnimationFrame(syncBounds);
      }
    };

    const handleResize = () => {
      framesAtTarget = 0;
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(syncBounds);
    };

    rafId = window.requestAnimationFrame(syncBounds);
    window.addEventListener("resize", handleResize);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
    };
  }, [targetPillW, targetPillH, ultraAcrylicVisible]);

  const surfaceVisuals = resolveSurfaceVisuals(
    appearancePrefs.surfaceTheme,
    effectiveTheme,
    appearancePrefs.barOpacity
  );
  const ultraShadowFilter = resolveBarShadowFilter(
    appearancePrefs.barShadowIntensity,
    appearancePrefs.barShadowBlur,
    surfaceVisuals.fillOpacity,
    "ultra"
  );
  const isHighTransparency =
    opacityToTransparencyPercent(appearancePrefs.barOpacity) >= 50;
  const ultraIconVis = useMemo(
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
  const ultraIconVisStyle = useMemo(
    () =>
      ({
        paddingLeft: `${ULTRA_EDGE_PAD_PX + ultraLayout.extraLeft}px`,
        paddingRight: `${ULTRA_EDGE_PAD_PX + ultraLayout.extraRight}px`,
        "--wdi-bar-icon-stroke": String(ultraIconVis.strokeWidth),
        "--wdi-bar-icon-stroke-bold": String(ultraIconVis.strokeWidthBold),
        "--wdi-bar-icon-stroke-heavy": String(ultraIconVis.strokeWidthHeavy),
        "--wdi-bar-icon-fill-opacity": String(ultraIconVis.duotoneFillOpacity ?? 0.18),
        "--wdi-bar-icon-filter": ultraIconVis.dropShadow ?? "none",
        "--wdi-bar-chip-bg": ultraIconVis.chipBg ?? "transparent",
        "--wdi-bar-chip-border": ultraIconVis.chipBorder ?? "transparent",
      }) as React.CSSProperties,
    [ultraIconVis, ultraLayout.extraLeft, ultraLayout.extraRight]
  );

  return (
    <div className="relative flex h-screen w-screen items-start justify-center pt-0 m-0">
      <motion.div
        ref={pillRef}
        initial={
          morphFromBar && appearancePrefs.animationsEnabled
            ? { width: startW, height: ULTRA_COMPACT_HEIGHT }
            : false
        }
        animate={{
          width: targetPillW,
          height: targetPillH,
        }}
        transition={
          !appearancePrefs.animationsEnabled
            ? { duration: 0 }
            : isExiting
            ? { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
            : { duration: 0.32, ease: [0.22, 1, 0.36, 1] }
        }
        onClick={() => beginSmoothExpandToNormal()}
        onPointerMove={(e) => {
          if (!(appearancePrefs.glassEffects ?? true)) return;
          const el = pillRef.current;
          const circle = ultraSpotRef.current;
          if (!el || !circle) return;
          const rect = el.getBoundingClientRect();
          circle.setAttribute("cx", (e.clientX - rect.left + ear).toFixed(1));
          circle.setAttribute("cy", (e.clientY - rect.top).toFixed(1));
          circle.setAttribute("opacity", "1");
        }}
        onPointerLeave={() => {
          ultraSpotRef.current?.setAttribute("opacity", "0");
        }}
        onWheel={(e) => {
          if (!(barBehaviorPrefs.wheelToggleUltraCompact ?? true)) return;
          if (isExitingRef.current) return;
          const dy = normalizeWheelDeltaY(e);
          if (dy <= 0) {
            if (wheelAccumRef.current > 0) {
              resetWheelStretch(true);
            }
            return;
          }
          e.stopPropagation();
          wheelAccumRef.current = Math.max(0, wheelAccumRef.current + dy);
          const progress = Math.min(1, wheelAccumRef.current / ULTRA_WHEEL_THRESHOLD);

          if (progress >= 1) {
            if (onNotifyWheelToggleAttempt()) {
              beginSmoothExpandToNormal();
            } else {
              resetWheelStretch(true);
            }
            return;
          }

          if (appearancePrefs.animationsEnabled && pillRef.current) {
            wheelStretchActiveRef.current = true;
            const scaleX = 1 + progress * 0.06;
            const scaleY = 1 + progress * 0.14;
            const shiftY = progress * 1.2;
            pillRef.current.style.transition = "transform 70ms linear";
            pillRef.current.style.transform = `translateY(${shiftY.toFixed(2)}px) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;
          }

          if (wheelResetTimerRef.current !== null) {
            window.clearTimeout(wheelResetTimerRef.current);
          }
          wheelResetTimerRef.current = window.setTimeout(() => {
            resetWheelStretch(true);
          }, 160);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          beginSmoothExpandToNormal();
        }}
        title="Modalità Ultra-compatta attiva · Clicca, tasto destro o scorri giù per riaprire la barra"
        style={{ transformOrigin: "top center" }}
        className={`group relative z-30 flex items-center justify-center overflow-visible cursor-pointer ${
          surfaceVisuals.isDarkSurface
            ? "dark wdi-surface-dark text-zinc-50"
            : "wdi-surface-light text-zinc-900"
        } ${isHighTransparency ? "wdi-surface-high-transparency" : ""}`}
      >
        <svg
          width={svgW}
          height={pillH}
          viewBox={`0 0 ${svgW} ${pillH}`}
          style={{ left: -ear, top: 0, filter: ultraShadowFilter }}
          className="pointer-events-none absolute -z-10 overflow-visible"
        >
          <defs>
            <clipPath id="wdi-ultra-clip">
              <path d={fillD} />
            </clipPath>
            <linearGradient id="wdi-ultra-sheen" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={surfaceVisuals.topSheenColor} stopOpacity="1" />
              <stop offset="100%" stopColor={surfaceVisuals.topSheenColor} stopOpacity="0" />
            </linearGradient>
            <radialGradient id="wdi-ultra-cursor-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="1" />
              <stop offset="100%" stopColor={surfaceVisuals.spotlightColor} stopOpacity="0" />
            </radialGradient>
            <filter id="wdi-ultra-liquid-goo" x="-30%" y="-40%" width="160%" height="200%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="3.5" result="blur" />
              <feColorMatrix
                in="blur"
                mode="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
                result="goo"
              />
            </filter>
            <clipPath id="wdi-ultra-top-guard">
              <rect x="-32" y="0" width={svgW + 64} height={pillH + 40} />
            </clipPath>
            <pattern
              id="wdi-ultra-noise"
              width="48"
              height="48"
              patternUnits="userSpaceOnUse"
            >
              <image href={WDI_NOISE_DATA_URI} width="48" height="48" />
            </pattern>
          </defs>
          {(appearancePrefs.liquidMorph ?? true) &&
            appearancePrefs.animationsEnabled &&
            (isExiting || Boolean(morphFromBar)) &&
            surfaceVisuals.fillOpacity > 0.08 && (
              <g clipPath="url(#wdi-ultra-top-guard)">
                <g filter="url(#wdi-ultra-liquid-goo)">
                  <rect
                    x={ear + 1}
                    y={-22}
                    width={Math.max(20, pillW - 2)}
                    height={Math.max(24, pillH + 18)}
                    rx={bot}
                    fill={surfaceVisuals.fillColor}
                    fillOpacity={surfaceVisuals.fillOpacity}
                  />
                  <motion.ellipse
                    cx={svgW / 2}
                    initial={
                      isExiting
                        ? { cy: pillH - 4, rx: 14, ry: 4, opacity: 0.9 }
                        : { cy: pillH + 5, rx: 18, ry: 5, opacity: 0.7 }
                    }
                    animate={
                      isExiting
                        ? { cy: pillH + 9, rx: 22, ry: 7, opacity: 0 }
                        : { cy: pillH - 4, rx: 10, ry: 3, opacity: 0 }
                    }
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    fill={surfaceVisuals.fillColor}
                    fillOpacity={surfaceVisuals.fillOpacity}
                  />
                </g>
              </g>
            )}
          <path
            d={fillD}
            fill={surfaceVisuals.fillColor}
            fillOpacity={surfaceVisuals.fillOpacity}
            className="transition-colors duration-200"
          />
          {(appearancePrefs.glassEffects ?? true) && surfaceVisuals.fillOpacity > 0.04 && (
            <g clipPath="url(#wdi-ultra-clip)">
              <rect x="0" y="0" width={svgW} height={pillH} fill="url(#wdi-ultra-sheen)" />
              <rect
                x="0"
                y="0"
                width={svgW}
                height={pillH}
                fill="url(#wdi-ultra-noise)"
                opacity={surfaceVisuals.noiseOpacity}
              />
              <circle
                ref={ultraSpotRef}
                cx={svgW / 2}
                cy={pillH / 2}
                r="72"
                fill="url(#wdi-ultra-cursor-glow)"
                opacity="0"
                style={{ transition: "opacity 200ms ease" }}
              />
            </g>
          )}
          <path
            d={strokeD}
            fill="none"
            strokeWidth="1.25"
            stroke={surfaceVisuals.strokeColor}
            strokeOpacity={surfaceVisuals.strokeOpacity}
            className="transition-colors duration-200"
          />
        </svg>

        <div className="flex h-full w-full items-center justify-center overflow-hidden">
          <motion.div
            ref={contentRef}
            initial={
              morphFromBar && appearancePrefs.animationsEnabled
                ? { opacity: 0, scale: 0.9, y: -2, filter: "blur(1.5px)" }
                : false
            }
            animate={
              isExiting
                ? { opacity: 0, scale: 0.9, y: 2, filter: "blur(1.5px)" }
                : { opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }
            }
            transition={
              !appearancePrefs.animationsEnabled
                ? { duration: 0 }
                : isExiting
                ? { duration: 0.13, ease: [0.4, 0, 1, 1] }
                : { duration: 0.22, delay: morphFromBar ? 0.04 : 0, ease: [0.22, 1, 0.36, 1] }
            }
            style={ultraIconVisStyle}
            className={`wdi-bar-icons flex h-full shrink-0 items-center justify-center gap-0 whitespace-nowrap ${
              ultraIconVis.duotoneFillOpacity !== undefined ? "wdi-duotone-boosted" : ""
            }`}
          >
            {compactPrefs.enabled && compactPrefs.showPrivacyLeds && (
              <UltraPrivacyPill
                slotRef={getSlotRef("privacy")}
                slotStyle={{ order: 50 }}
                onWakeToMeetings={() => beginSmoothExpandToNormal("meetings")}
              />
            )}
            {compactPrefs.enabled && compactPrefs.showMedia && (
              <UltraMediaPill
                mediaPrefs={mediaPrefs}
                radioName={radioName}
                radioPlaying={radioPlaying}
                slotRef={getSlotRef("media")}
                slotStyle={getSideSlotStyle("media")}
                onWakeToMedia={() => beginSmoothExpandToNormal("media")}
              />
            )}
            {compactPrefs.enabled && compactPrefs.showPomodoro && (
              <UltraPomodoroPill
                pomodoro={pomodoro}
                slotRef={getSlotRef("pomodoro")}
                slotStyle={getSideSlotStyle("pomodoro")}
                onWakeToPomodoro={() => beginSmoothExpandToNormal("notes")}
              />
            )}
            {compactPrefs.enabled && compactPrefs.showWeather && (
              <UltraWeatherPill
                weatherPrefs={weatherPrefs}
                weatherIconStyle={appearancePrefs.weatherIconStyle}
                slotRef={getSlotRef("weather")}
                slotStyle={getSideSlotStyle("weather")}
                onWakeToWeather={() => beginSmoothExpandToNormal("weather")}
              />
            )}
            {compactPrefs.enabled &&
              ((compactPrefs.showUnreadMail ?? true) ||
                Boolean(compactPrefs.showCalendarEvent)) && (
                <UltraGooglePills
                  showUnreadMail={compactPrefs.showUnreadMail ?? true}
                  showCalendarEvent={Boolean(compactPrefs.showCalendarEvent)}
                  mailSlotRef={getSlotRef("mail")}
                  mailSlotStyle={getSideSlotStyle("mail")}
                  calendarSlotRef={getSlotRef("calendar")}
                  calendarSlotStyle={getSideSlotStyle("calendar")}
                  onWakeToCalendar={() => beginSmoothExpandToNormal("calendar")}
                />
              )}
            {compactPrefs.enabled && Boolean(compactPrefs.showWhatsApp) && (
              <UltraWhatsAppPill
                slotRef={getSlotRef("whatsapp")}
                slotStyle={getSideSlotStyle("whatsapp")}
                onWakeToWhatsApp={() => beginSmoothExpandToNormal("whatsapp")}
              />
            )}
            {compactPrefs.enabled && Boolean(compactPrefs.showBattery) && (
              <UltraBatteryPill
                slotRef={getSlotRef("battery")}
                slotStyle={getSideSlotStyle("battery")}
                onWakeToBattery={() => beginSmoothExpandToNormal("sysmon", "battery")}
              />
            )}

            <div
              ref={getSlotRef("expand")}
              style={{ order: 99 }}
              className="wdi-icon-chip mx-[3px] flex h-[18px] shrink-0 items-center gap-1.5 rounded-full px-1.5"
            >
              <span className="wdi-icon-glyph flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-500 transition-colors group-hover:bg-sky-500 dark:bg-zinc-300 dark:group-hover:bg-sky-400" />
                <svg
                  className="h-3.5 w-3.5 text-zinc-800 transition-transform duration-200 group-hover:scale-110 group-hover:text-sky-500 dark:text-zinc-100 dark:group-hover:text-sky-400"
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
              </span>
            </div>
          </motion.div>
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

  // Timer Pomodoro e Web Radio sollevati qui così restano attivi anche chiudendo la tendina o in modalità Ultra-compatta
  const { pomodoro, toggleRunning, resetTimer, switchPhase } =
    usePomodoro(pomodoroPrefs);
  const webRadio = useWebRadio({ enableAudio: true });

  // Comunica al backend quali listener ultra-leggeri mantenere attivi in modalità Ultra-compatta
  useEffect(() => {
    invoke("set_ultra_compact_live_pills", {
      config: {
        meetings: Boolean(compactPrefs.enabled && compactPrefs.showPrivacyLeds),
        media: Boolean(compactPrefs.enabled && compactPrefs.showMedia),
        mediaLyrics: Boolean(
          compactPrefs.enabled &&
            compactPrefs.showMedia &&
            (mediaPrefs.showCompactLyricLine ?? true)
        ),
        gmail: Boolean(compactPrefs.enabled && (compactPrefs.showUnreadMail ?? true)),
        calendar: Boolean(compactPrefs.enabled && compactPrefs.showCalendarEvent),
        whatsapp: Boolean(compactPrefs.enabled && compactPrefs.showWhatsApp),
        battery: Boolean(compactPrefs.enabled && compactPrefs.showBattery),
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
    mediaPrefs.showCompactLyricLine,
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
      webRadio={webRadio}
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
