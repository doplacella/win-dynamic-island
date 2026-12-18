import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  CalendarPreferences,
  ClipboardPreferences,
  CompactIndicatorsPreferences,
  ContactsPreferences,
  HotkeyBindings,
  DrivePreferences,
  DropShelfPreferences,
  FileToolsPreferences,
  LiveActivityPreferences,
  RecentFilesPreferences,
  MediaPreferences,
  MotionPreset,
  NetworkPreferences,
  NotesPreferences,
  PluginConfig,
  PluginId,
  PomodoroPreferences,
  PowerProfileId,
  ScreenshotPreferences,
  SysMonPreferences,
  ThemeMode,
  VolumePreferences,
  WeatherPreferences,
  WhatsAppPreferences,
} from "../types/plugins";
import {
  CALENDAR_PREFS_KEY,
  CLIPBOARD_PREFS_KEY,
  COMPACT_INDICATORS_PREFS_KEY,
  DEFAULT_CALENDAR_PREFS,
  DEFAULT_CLIPBOARD_PREFS,
  CONTACTS_PREFS_KEY,
  DEFAULT_COMPACT_INDICATORS_PREFS,
  DEFAULT_CONTACTS_PREFS,
  DEFAULT_DRIVE_PREFS,
  DEFAULT_DROPSHELF_PREFS,
  DEFAULT_FILETOOLS_PREFS,
  DEFAULT_LIVE_ACTIVITY_PREFS,
  DEFAULT_RECENT_FILES_PREFS,
  DEFAULT_MEDIA_PREFS,
  DEFAULT_NETWORK_PREFS,
  DEFAULT_NOTES_PREFS,
  DEFAULT_PLUGINS,
  DEFAULT_POMODORO_PREFS,
  DEFAULT_SCREENSHOT_PREFS,
  DEFAULT_SYSMON_PREFS,
  DEFAULT_VOLUME_PREFS,
  DEFAULT_WEATHER_PREFS,
  DRIVE_PREFS_KEY,
  DROPSHELF_PREFS_KEY,
  FILETOOLS_PREFS_KEY,
  LIVE_ACTIVITY_PREFS_KEY,
  RECENT_FILES_PREFS_KEY,
  MEDIA_PREFS_KEY,
  loadSavedJson,
  loadSavedPlugins,
  NETWORK_PREFS_KEY,
  NOTES_PREFS_KEY,
  POMODORO_PREFS_KEY,
  savePluginsList,
  savePrefJson,
  SCREENSHOT_PREFS_KEY,
  SYSMON_PREFS_KEY,
  VOLUME_PREFS_KEY,
  WEATHER_PREFS_KEY,
  WHATSAPP_PREFS_KEY,
  DEFAULT_WHATSAPP_PREFS,
} from "../utils/preferences";
import { MOTION_PRESETS, getContainerTransition } from "../utils/motionPresets";
import { WeatherConditionGraphic } from "./WeatherConditionGraphic";
import { WeatherIconStyle } from "../types/plugins";
import {
  ACCENT_COLOR_PRESETS,
  BAR_SURFACE_THEMES,
  BAR_TRANSPARENCY_PRESETS,
  getAccentMeta,
  opacityToTransparencyPercent,
  resolveSurfaceVisuals,
  transparencyPercentToOpacity,
} from "../utils/themeSkins";
import { useWindowsTheme } from "../hooks/useWindowsTheme";
import { useSmtcMedia } from "../hooks/useSmtcMedia";
import { useSysMon } from "../hooks/useSysMon";
import { useVolume } from "../hooks/useVolume";
import { usePomodoro } from "../hooks/usePomodoro";
import { useWeather } from "../hooks/useWeather";
import { useWhatsApp } from "../hooks/useWhatsApp";
import { useGoogleWorkspace } from "../hooks/useGoogleWorkspace";
import { useGoogleContacts } from "../hooks/useGoogleContacts";
import { useRecentFiles } from "../hooks/useRecentFiles";
import { useDropShelf } from "../hooks/useDropShelf";
import { DEFAULT_HOTKEY_BINDINGS, useSystemSettings } from "../hooks/useSystemSettings";
import { useQuickActions } from "../hooks/useQuickActions";
import { useMeetings } from "../hooks/useMeetings";
import { useScreenshots } from "../hooks/useScreenshots";
import { useClipboard } from "../hooks/useClipboard";
import { useNetwork } from "../hooks/useNetwork";
import { useBattery } from "../hooks/useBattery";
import { useNotes } from "../hooks/useNotes";
import { formatBytesTotal, formatSpeed } from "./plugins/NetworkWidget";
import { AboutSection } from "./AboutSection";
import { WebRadioSettingsCard } from "./WebRadioSettingsCard";

type SystemSectionId = "bar" | "appearance" | "automation" | "system" | "about";
type SettingsSection = SystemSectionId | PluginId;

const WIDGET_GROUPS: { title: string; ids: PluginId[] }[] = [
  {
    title: "Multimedia & Audio",
    ids: ["media", "volume"],
  },
  {
    title: "Produttività & Cloud",
    ids: ["meetings", "calendar", "drive", "dropshelf", "filetools", "whatsapp", "notes", "pomodoro"],
  },
  {
    title: "Utilità & Cattura",
    ids: ["spotlight", "screenshot", "clipboard"],
  },
  {
    title: "Sistema & Ambiente",
    ids: ["weather", "network", "battery", "quickactions", "sysmon"],
  },
];

const GoogleBrandIcon: React.FC<{ className?: string }> = ({
  className = "h-4 w-4 shrink-0",
}) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.09 3.57-5.16 3.57-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.95H1.27v3.1A12 12 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.27a12 12 0 0 0 0 10.78l4-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.76c1.76 0 3.34.6 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4 3.1c.95-2.84 3.6-4.95 6.73-4.95z"
    />
  </svg>
);

const ToggleSwitch: React.FC<{ checked: boolean; size?: "md" | "sm" }> = ({
  checked,
  size = "md",
}) => (
  <span
    style={checked ? { backgroundColor: "var(--wdi-accent)" } : undefined}
    className={`relative inline-flex shrink-0 items-center rounded-full transition-colors ${
      size === "sm" ? "h-4 w-7" : "h-5 w-9"
    } ${checked ? "bg-sky-500" : "bg-zinc-300 dark:bg-zinc-700"}`}
  >
    <span
      className={`inline-block transform rounded-full bg-white shadow transition-transform ${
        size === "sm"
          ? checked
            ? "h-3 w-3 translate-x-3.5"
            : "h-3 w-3 translate-x-0.5"
          : checked
          ? "h-3.5 w-3.5 translate-x-4.5"
          : "h-3.5 w-3.5 translate-x-1"
      }`}
    />
  </span>
);

const SidebarStaticPluginIcon: React.FC<{
  id: PluginId;
  className?: string;
}> = ({ id, className }) => {
  const cls = className ?? "h-4 w-4 shrink-0 text-current";
  switch (id) {
    case "media":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"
          />
        </svg>
      );
    case "volume":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"
          />
        </svg>
      );
    case "meetings":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 10l4.553-2.276A1 1 0 0 1 21 8.618v6.764a1 1 0 0 1-1.447.894L15 14v-4z"
          />
          <rect x="3" y="6" width="12" height="12" rx="2.5" />
        </svg>
      );
    case "calendar":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <rect x="3" y="4" width="18" height="18" rx="3" />
          <path strokeLinecap="round" d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      );
    case "filetools":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <rect x="3" y="3" width="8" height="8" rx="2" />
          <rect x="13" y="3" width="8" height="8" rx="2" />
          <rect x="3" y="13" width="8" height="8" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M17 13v8M13 17h8" />
        </svg>
      );
    case "dropshelf":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"
          />
        </svg>
      );
    case "drive":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"
          />
        </svg>
      );
    case "screenshot":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"
          />
          <circle cx="12" cy="13" r="4" />
        </svg>
      );
    case "clipboard":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"
          />
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <path strokeLinecap="round" d="M8 12h8M8 16h5" />
        </svg>
      );
    case "notes":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 11l3 3L22 4" />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"
          />
        </svg>
      );
    case "weather":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M17.5 19H9a5 5 0 1 1 .9-9.9A6 6 0 0 1 21 12a4.5 4.5 0 0 1-3.5 7z"
          />
        </svg>
      );
    case "pomodoro":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <circle cx="12" cy="13" r="8" />
          <path strokeLinecap="round" d="M12 9v4l2.5 2.5M9 2h6" />
        </svg>
      );
    case "network":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4"
          />
        </svg>
      );
    case "battery":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <rect x="2" y="7" width="18" height="10" rx="2" />
          <path strokeLinecap="round" d="M22 11v2" />
        </svg>
      );
    case "whatsapp":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"
          />
          <circle cx="9" cy="7" r="4" />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"
          />
        </svg>
      );
    case "spotlight":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="7" />
          <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
        </svg>
      );
    case "quickactions":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"
          />
        </svg>
      );
    case "sysmon":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <rect x="5" y="5" width="14" height="14" rx="2" />
          <rect x="9" y="9" width="6" height="6" rx="1" />
          <path
            strokeLinecap="round"
            d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"
          />
        </svg>
      );
  }
};

function resolveInitialSettingsSection(): SettingsSection {
  try {
    const sec = new URLSearchParams(window.location.search).get("section");
    if (sec === "general") return "bar";
    if (sec === "drive:google") return "drive";
    if (sec) return sec as SettingsSection;
  } catch {
    // Fallback
  }
  return "bar";
}

export const SettingsWindow: React.FC = () => {
  const [activeSection, setActiveSection] = useState<SettingsSection>(
    resolveInitialSettingsSection
  );
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [filesSubmenu, setFilesSubmenu] = useState<"local" | "drive">("local");
  const [previewExpanded, setPreviewExpanded] = useState<boolean>(false);
  const [plugins, setPlugins] = useState<PluginConfig[]>(loadSavedPlugins);
  const [draggingTileId, setDraggingTileId] = useState<PluginId | null>(null);
  const tileRefs = useRef<Partial<Record<PluginId, HTMLDivElement | null>>>({});
  const pluginsRef = useRef<PluginConfig[]>(plugins);
  pluginsRef.current = plugins;
  const tileDragSessionRef = useRef<{
    id: PluginId;
    startX: number;
    startY: number;
    activated: boolean;
    didReorder: boolean;
  } | null>(null);

  const { effectiveTheme, osTheme, appearance, updateAppearance } =
    useWindowsTheme();

  const [weatherPrefs, setWeatherPrefs] = useState<WeatherPreferences>(() =>
    loadSavedJson(WEATHER_PREFS_KEY, DEFAULT_WEATHER_PREFS)
  );
  const [cityDraft, setCityDraft] = useState(weatherPrefs.city);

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
  const [liveActivityPrefs, setLiveActivityPrefs] =
    useState<LiveActivityPreferences>(() =>
      loadSavedJson(LIVE_ACTIVITY_PREFS_KEY, DEFAULT_LIVE_ACTIVITY_PREFS)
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
  const [pingHostDraft, setPingHostDraft] = useState(networkPrefs.pingHost);

  const [notesPrefs, setNotesPrefs] = useState<NotesPreferences>(() =>
    loadSavedJson(NOTES_PREFS_KEY, DEFAULT_NOTES_PREFS)
  );
  const [newNoteDraft, setNewNoteDraft] = useState("");
  const [newNoteIsTodo, setNewNoteIsTodo] = useState(notesPrefs.defaultIsTodo);

  const [sysMonPrefs, setSysMonPrefs] = useState<SysMonPreferences>(() =>
    loadSavedJson(SYSMON_PREFS_KEY, DEFAULT_SYSMON_PREFS)
  );
  const [volumePrefs, setVolumePrefs] = useState<VolumePreferences>(() =>
    loadSavedJson(VOLUME_PREFS_KEY, DEFAULT_VOLUME_PREFS)
  );
  const [pomodoroPrefs, setPomodoroPrefs] = useState<PomodoroPreferences>(() =>
    loadSavedJson(POMODORO_PREFS_KEY, DEFAULT_POMODORO_PREFS)
  );
  const [whatsappPrefs, setWhatsappPrefs] = useState<WhatsAppPreferences>(() =>
    loadSavedJson(WHATSAPP_PREFS_KEY, DEFAULT_WHATSAPP_PREFS)
  );
  const [contactsPrefs, setContactsPrefs] = useState<ContactsPreferences>(() =>
    loadSavedJson(CONTACTS_PREFS_KEY, DEFAULT_CONTACTS_PREFS)
  );
  const [compactPrefs, setCompactPrefs] = useState<CompactIndicatorsPreferences>(() =>
    loadSavedJson(COMPACT_INDICATORS_PREFS_KEY, DEFAULT_COMPACT_INDICATORS_PREFS)
  );
  const [recordingHotkey, setRecordingHotkey] = useState<keyof HotkeyBindings | null>(null);

  const [oauthClientId, setOauthClientId] = useState("");
  const [oauthClientSecret, setOauthClientSecret] = useState("");
  const [editingOauth, setEditingOauth] = useState(false);
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [profileImgFailed, setProfileImgFailed] = useState(false);

  const { media, detectedApps, refreshDetectedApps, toggleAppAllowed } =
    useSmtcMedia({ positionTickMs: 0, skipLyrics: true });
  const { sysmon } = useSysMon();
  const { network, setPingTarget, resetSession: resetNetworkSession } =
    useNetwork(networkPrefs.pingHost);
  const {
    battery,
    profileError,
    brightnessError,
    selectPowerProfile,
    setBrightnessPercent,
  } = useBattery();
  const {
    notes,
    addItem: addNoteItem,
    toggleDone: toggleNoteDone,
    togglePin: toggleNotePin,
    deleteItem: deleteNoteItem,
    clearCompleted: clearCompletedNotes,
  } = useNotes();
  const { volume, setVolumePercent, toggleMute } = useVolume();
  const { pomodoro } = usePomodoro(pomodoroPrefs);
  const { weather, setCity, refresh: refreshWeather } = useWeather(
    weatherPrefs.city
  );
  const {
    whatsapp,
    refreshWhatsApp,
    markAllAsRead: markAllWhatsAppRead,
    clearAll: clearAllWhatsApp,
    openWhatsApp,
  } = useWhatsApp();
  const {
    google,
    isSyncing: isGoogleSyncing,
    saveCredentialsAndConnect,
    connectGoogle,
    disconnectGoogle,
    resetLocalCredentials,
    refreshGoogle,
    syncSharedDriveFilter,
    openUrl,
  } = useGoogleWorkspace();
  const {
    contacts: googleContacts,
    isRefreshingContacts,
    refreshContacts,
  } = useGoogleContacts();

  useEffect(() => {
    setProfileImgFailed(false);
  }, [google.pictureUrl]);
  const { shelf: dropShelf, clearShelf: clearDropShelf } = useDropShelf();
  const {
    meetings,
    toggleMicMute,
    launchPlatform: launchMeetingPlatform,
  } = useMeetings();
  const {
    recentFiles,
    isRefreshing: isRefreshingRecentFiles,
    refreshRecentFiles,
    openFile: openRecentLocalFile,
    openFileLocation: openRecentLocalFileLocation,
    openRecentFolder,
  } = useRecentFiles();
  const {
    screenshots,
    copiedId,
    folderError,
    refreshScreenshots,
    setCustomFolder,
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
    setTracking: setClipboardTracking,
    setMaxItems: setClipboardMaxItems,
  } = useClipboard();

  const [folderDraft, setFolderDraft] = useState("");

  const {
    settings,
    setAutostart,
    setStartInUltraCompact,
    setHideInFullscreen,
    setGlobalHotkeys,
    updateHotkeyBindings,
    selectMonitor,
    refreshSettings,
  } = useSystemSettings();
  const {
    quickActions,
    actionError: quickActionError,
    busyAction: quickBusyAction,
    toggleBluetooth,
    emptyRecycleBin,
    runSystemAction,
  } = useQuickActions();

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen<string>("settings:select-section", (event) => {
      const rawTarget = event.payload || "bar";
      if (rawTarget === "drive:google") {
        setActiveSection("drive");
        setFilesSubmenu("drive");
      } else if (rawTarget === "general") {
        setActiveSection("bar");
      } else {
        const target = rawTarget as SettingsSection;
        setActiveSection(target);
        if (target === "drive") {
          setFilesSubmenu("local");
          refreshRecentFiles();
        }
        if (target === "media") {
          refreshDetectedApps();
        }
        if (target === "screenshot") {
          refreshScreenshots();
        }
      }
      refreshSettings();
    }).then((fn) => {
      unlisten = fn;
    });


    let unlistenPrefs: (() => void) | undefined;
    listen("settings:prefs-updated", () => {
      if (!tileDragSessionRef.current?.activated) {
        setPlugins(loadSavedPlugins());
      }
      setCompactPrefs(
        loadSavedJson(
          COMPACT_INDICATORS_PREFS_KEY,
          DEFAULT_COMPACT_INDICATORS_PREFS
        )
      );
      setContactsPrefs(loadSavedJson(CONTACTS_PREFS_KEY, DEFAULT_CONTACTS_PREFS));
    }).then((fn) => {
      unlistenPrefs = fn;
    });

    return () => {
      if (unlisten) unlisten();
      if (unlistenPrefs) unlistenPrefs();
    };
  }, [refreshDetectedApps, refreshRecentFiles, refreshScreenshots, refreshSettings]);

  const handleSelectSection = (sec: SettingsSection) => {
    setActiveSection(sec);
    if (sec === "drive") {
      refreshRecentFiles();
    }
    if (sec === "media") {
      refreshDetectedApps();
    }
    if (sec === "screenshot") {
      refreshScreenshots();
    }
    if (sec === "bar" || sec === "system" || sec === "automation") {
      refreshSettings();
    }
  };

  const togglePlugin = (id: PluginId) => {
    const next = plugins.map((p) =>
      p.id === id ? { ...p, enabled: !p.enabled } : p
    );
    setPlugins(next);
    savePluginsList(next);
  };

  // Riordino tramite Pointer Events nella griglia di tile (evita conflitti con il DnD nativo di WebView2)
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const sess = tileDragSessionRef.current;
      if (!sess) return;

      if (e.buttons === 0) {
        if (sess.didReorder) {
          savePluginsList(pluginsRef.current);
        }
        tileDragSessionRef.current = null;
        setDraggingTileId(null);
        return;
      }

      if (!sess.activated) {
        const dx = e.clientX - sess.startX;
        const dy = e.clientY - sess.startY;
        if (Math.hypot(dx, dy) < 5) return;
        sess.activated = true;
        setDraggingTileId(sess.id);
      }

      const current = pluginsRef.current;
      const fromIdx = current.findIndex((p) => p.id === sess.id);
      if (fromIdx === -1) return;

      let targetIdx = -1;
      for (let i = 0; i < current.length; i++) {
        const candidate = current[i];
        if (candidate.id === sess.id) continue;
        const el = tileRefs.current[candidate.id];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom
        ) {
          targetIdx = i;
          break;
        }
      }

      if (targetIdx !== -1 && targetIdx !== fromIdx) {
        const next = [...current];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(targetIdx, 0, moved);
        pluginsRef.current = next;
        sess.didReorder = true;
        setPlugins(next);
      }
    };

    const handlePointerEnd = () => {
      const sess = tileDragSessionRef.current;
      if (!sess) return;
      if (sess.didReorder) {
        savePluginsList(pluginsRef.current);
      }
      tileDragSessionRef.current = null;
      setDraggingTileId(null);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);
    window.addEventListener("blur", handlePointerEnd);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
      window.removeEventListener("blur", handlePointerEnd);
    };
  }, []);

  const enableAllPlugins = () => {
    const next = plugins.map((p) => ({ ...p, enabled: true }));
    setPlugins(next);
    savePluginsList(next);
  };

  const resetPluginOrder = () => {
    const reset = DEFAULT_PLUGINS.map((def) => {
      const existing = plugins.find((p) => p.id === def.id);
      return { ...def, enabled: existing ? existing.enabled : def.enabled };
    });
    setPlugins(reset);
    savePluginsList(reset);
  };

  const updateWeatherPrefs = (patch: Partial<WeatherPreferences>) => {
    setWeatherPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(WEATHER_PREFS_KEY, next);
      if (patch.city !== undefined) {
        setCity(patch.city.trim() || null);
      }
      return next;
    });
  };

  const updateCalendarPrefs = (patch: Partial<CalendarPreferences>) => {
    setCalendarPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(CALENDAR_PREFS_KEY, next);
      return next;
    });
  };

  const updateRecentFilesPrefs = (patch: Partial<RecentFilesPreferences>) => {
    setRecentFilesPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(RECENT_FILES_PREFS_KEY, next);
      return next;
    });
  };

  const updateLiveActivityPrefs = (patch: Partial<LiveActivityPreferences>) => {
    setLiveActivityPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(LIVE_ACTIVITY_PREFS_KEY, next);
      return next;
    });
  };

  const updateDropShelfPrefs = (patch: Partial<DropShelfPreferences>) => {
    setDropShelfPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(DROPSHELF_PREFS_KEY, next);
      return next;
    });
  };

  const updateFileToolsPrefs = (patch: Partial<FileToolsPreferences>) => {
    setFileToolsPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(FILETOOLS_PREFS_KEY, next);
      return next;
    });
  };

  const updateDrivePrefs = (patch: Partial<DrivePreferences>) => {
    setDrivePrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(DRIVE_PREFS_KEY, next);
      if (
        patch.includeSharedDrives !== undefined ||
        patch.enabledSharedDriveIds !== undefined
      ) {
        syncSharedDriveFilter(
          next.includeSharedDrives,
          next.enabledSharedDriveIds
        );
      }
      return next;
    });
  };

  const toggleSingleSharedDrive = (driveId: string) => {
    const allIds = google.sharedDrives.map((d) => d.id);
    const currentSet = new Set(
      drivePrefs.enabledSharedDriveIds === null
        ? allIds
        : drivePrefs.enabledSharedDriveIds
    );
    if (currentSet.has(driveId)) {
      currentSet.delete(driveId);
    } else {
      currentSet.add(driveId);
    }
    const nextIds = Array.from(currentSet);
    updateDrivePrefs({
      enabledSharedDriveIds:
        nextIds.length === allIds.length ? null : nextIds,
    });
  };

  const handleExportBackup = () => {
    try {
      const localDump: Record<string, string> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("wdi_")) {
          const val = localStorage.getItem(key);
          if (val !== null) localDump[key] = val;
        }
      }
      const payload = {
        app: "WinDynamicIsland",
        version: "0.27.0",
        exportedAt: new Date().toISOString(),
        localStorage: localDump,
        system: {
          activeMonitorId: settings.activeMonitorId,
          startInUltraCompact: settings.startInUltraCompact,
          hideInFullscreen: settings.hideInFullscreen,
          globalHotkeysEnabled: settings.globalHotkeysEnabled,
        },
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const dateTag = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `win-dynamic-island-backup-${dateTag}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupStatus("Backup impostazioni esportato.");
    } catch (err) {
      setBackupStatus(`Errore esportazione: ${String(err)}`);
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (
        !parsed ||
        parsed.app !== "WinDynamicIsland" ||
        typeof parsed.localStorage !== "object"
      ) {
        setBackupStatus("File di backup non valido.");
        return;
      }
      for (const [k, v] of Object.entries(parsed.localStorage)) {
        if (k.startsWith("wdi_") && typeof v === "string") {
          localStorage.setItem(k, v);
        }
      }
      setPlugins(loadSavedPlugins());
      setLiveActivityPrefs(
        loadSavedJson(LIVE_ACTIVITY_PREFS_KEY, DEFAULT_LIVE_ACTIVITY_PREFS)
      );
      setWeatherPrefs(loadSavedJson(WEATHER_PREFS_KEY, DEFAULT_WEATHER_PREFS));
      setCalendarPrefs(loadSavedJson(CALENDAR_PREFS_KEY, DEFAULT_CALENDAR_PREFS));
      const importedDrive = loadSavedJson(DRIVE_PREFS_KEY, DEFAULT_DRIVE_PREFS);
      const importedRecent = loadSavedJson(
        RECENT_FILES_PREFS_KEY,
        DEFAULT_RECENT_FILES_PREFS
      );
      const unifiedFilesMax = importedRecent.maxItems || importedDrive.maxItems || 4;
      const nextIncludeShared = importedDrive.includeSharedDrives ?? true;
      const nextEnabledSharedIds = Array.isArray(importedDrive.enabledSharedDriveIds)
        ? importedDrive.enabledSharedDriveIds
        : null;
      setDrivePrefs({
        maxItems: unifiedFilesMax,
        includeSharedDrives: nextIncludeShared,
        enabledSharedDriveIds: nextEnabledSharedIds,
      });
      syncSharedDriveFilter(nextIncludeShared, nextEnabledSharedIds);
      setRecentFilesPrefs({ maxItems: unifiedFilesMax });
      setScreenshotPrefs(
        loadSavedJson(SCREENSHOT_PREFS_KEY, DEFAULT_SCREENSHOT_PREFS)
      );
      setClipboardPrefs(
        loadSavedJson(CLIPBOARD_PREFS_KEY, DEFAULT_CLIPBOARD_PREFS)
      );
      setNetworkPrefs(loadSavedJson(NETWORK_PREFS_KEY, DEFAULT_NETWORK_PREFS));
      setNotesPrefs(loadSavedJson(NOTES_PREFS_KEY, DEFAULT_NOTES_PREFS));
      setSysMonPrefs(loadSavedJson(SYSMON_PREFS_KEY, DEFAULT_SYSMON_PREFS));
      setVolumePrefs(loadSavedJson(VOLUME_PREFS_KEY, DEFAULT_VOLUME_PREFS));
      setPomodoroPrefs(loadSavedJson(POMODORO_PREFS_KEY, DEFAULT_POMODORO_PREFS));
      setWhatsappPrefs(loadSavedJson(WHATSAPP_PREFS_KEY, DEFAULT_WHATSAPP_PREFS));
      setContactsPrefs(loadSavedJson(CONTACTS_PREFS_KEY, DEFAULT_CONTACTS_PREFS));

      if (parsed.system && typeof parsed.system === "object") {
        if (typeof parsed.system.startInUltraCompact === "boolean") {
          setStartInUltraCompact(parsed.system.startInUltraCompact);
        }
        if (typeof parsed.system.hideInFullscreen === "boolean") {
          setHideInFullscreen(parsed.system.hideInFullscreen);
        }
        if (typeof parsed.system.globalHotkeysEnabled === "boolean") {
          setGlobalHotkeys(parsed.system.globalHotkeysEnabled);
        }
      }

      savePrefJson("wdi_backup_restored", Date.now());
      setBackupStatus("Impostazioni ripristinate con successo!");
    } catch (err) {
      setBackupStatus(`Errore importazione: ${String(err)}`);
    }
  };

  const updateScreenshotPrefs = (patch: Partial<ScreenshotPreferences>) => {
    setScreenshotPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(SCREENSHOT_PREFS_KEY, next);
      return next;
    });
  };

  const updateClipboardPrefs = (patch: Partial<ClipboardPreferences>) => {
    setClipboardPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(CLIPBOARD_PREFS_KEY, next);
      return next;
    });
  };

  const updateNetworkPrefs = (patch: Partial<NetworkPreferences>) => {
    setNetworkPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(NETWORK_PREFS_KEY, next);
      if (patch.pingHost !== undefined && patch.pingHost.trim()) {
        setPingTarget(patch.pingHost.trim());
      }
      return next;
    });
  };

  const updateNotesPrefs = (patch: Partial<NotesPreferences>) => {
    setNotesPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(NOTES_PREFS_KEY, next);
      return next;
    });
  };

  const updateSysMonPrefs = (patch: Partial<SysMonPreferences>) => {
    setSysMonPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(SYSMON_PREFS_KEY, next);
      return next;
    });
  };

  const updateVolumePrefs = (patch: Partial<VolumePreferences>) => {
    setVolumePrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(VOLUME_PREFS_KEY, next);
      return next;
    });
  };

  const updatePomodoroPrefs = (patch: Partial<PomodoroPreferences>) => {
    setPomodoroPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(POMODORO_PREFS_KEY, next);
      return next;
    });
  };

  const updateWhatsAppPrefs = (patch: Partial<WhatsAppPreferences>) => {
    setWhatsappPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(WHATSAPP_PREFS_KEY, next);
      return next;
    });
  };

  const updateContactsPrefs = (patch: Partial<ContactsPreferences>) => {
    setContactsPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(CONTACTS_PREFS_KEY, next);
      return next;
    });
  };

  const updateCompactPrefs = (patch: Partial<CompactIndicatorsPreferences>) => {
    setCompactPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(COMPACT_INDICATORS_PREFS_KEY, next);
      return next;
    });
  };

  const handleCaptureHotkey = (
    keyField: keyof HotkeyBindings,
    e: React.KeyboardEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) return;

    const parts: string[] = [];
    if (e.ctrlKey) parts.push("Ctrl");
    if (e.altKey) parts.push("Alt");
    if (e.shiftKey) parts.push("Shift");
    if (e.metaKey) parts.push("Win");
    if (parts.length === 0) return;

    let mainKey = e.key === " " ? "Space" : e.key.toUpperCase();
    if (mainKey.startsWith("ARROW")) mainKey = mainKey.replace("ARROW", "");
    parts.push(mainKey);

    const combo = parts.join("+");
    updateHotkeyBindings({
      ...settings.hotkeyBindings,
      [keyField]: combo,
    });
    setRecordingHotkey(null);
  };

  const isSystemSection = (sec: SettingsSection): sec is SystemSectionId =>
    sec === "bar" ||
    sec === "appearance" ||
    sec === "automation" ||
    sec === "system" ||
    sec === "about";

  const selectedPluginObj = !isSystemSection(activeSection)
    ? plugins.find((p) => p.id === activeSection) ?? null
    : null;

  const activeWidgetsCount = plugins.filter((p) => p.enabled).length;

  const renderSidebarSystemItem = (
    id: SystemSectionId,
    label: string,
    icon: React.ReactNode
  ) => {
    const selected = activeSection === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => handleSelectSection(id)}
        className={`relative flex w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
          selected
            ? "bg-white text-zinc-950 shadow-sm ring-1 ring-black/10 dark:bg-zinc-800 dark:text-white dark:ring-white/15"
            : "text-zinc-600 hover:bg-black/5 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-zinc-100"
        }`}
      >
        {selected && (
          <span
            style={{ backgroundColor: "var(--wdi-accent)" }}
            className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full"
          />
        )}
        {icon}
        <span className="truncate">{label}</span>
      </button>
    );
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* MENU LATERALE SINISTRO RIORGANIZZATO PER CATEGORIE LOGICHE (ICONE STATICHE E MONOCROMATICHE) */}
      <aside className="flex w-64 shrink-0 flex-col justify-between border-r border-zinc-200 bg-zinc-100/80 p-3 dark:border-zinc-800 dark:bg-zinc-900/75">
        <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
          {/* Intestazione App */}
          <div className="mb-2.5 flex items-center gap-2.5 px-2 pt-1">
            <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-zinc-900 text-white shadow-sm dark:bg-zinc-800">
              <span className="h-2.5 w-2.5 rounded-full bg-white" />
            </div>
            <div>
              <div className="text-xs font-bold leading-tight">Dynamic Island</div>
              <div className="text-[10.5px] opacity-60">Impostazioni</div>
            </div>
          </div>

          {/* Accesso globale centralizzato ai servizi Google */}
          <div className="mb-3 px-1">
            <button
              type="button"
              disabled={!google.authenticated && google.authInProgress}
              onClick={() => {
                if (google.authenticated) {
                  setEditingOauth(false);
                  setShowGoogleModal(true);
                } else if (!google.hasClientCredentials || google.lastError) {
                  setEditingOauth(!google.hasClientCredentials);
                  setShowGoogleModal(true);
                } else {
                  connectGoogle();
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setEditingOauth(true);
                setShowGoogleModal(true);
              }}
              title={
                google.authenticated
                  ? `Accesso eseguito${
                      google.email ? ` (${google.email})` : ""
                    } · Clicca per gestire o disconnettere`
                  : google.lastError
                  ? `${google.lastError} · Clicca per verificare`
                  : "Accedi ai servizi Google (Calendar, Drive e Contatti) · Tasto destro per credenziali OAuth2"
              }
              className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold shadow-2xs transition disabled:opacity-60 cursor-pointer ${
                google.authenticated
                  ? "border-emerald-500/30 bg-white text-zinc-900 hover:bg-zinc-50 dark:border-emerald-400/25 dark:bg-zinc-800/90 dark:text-zinc-100 dark:hover:bg-zinc-800"
                  : google.lastError
                  ? "border-rose-500/40 bg-rose-500/10 text-rose-700 hover:bg-rose-500/15 dark:text-rose-300"
                  : "border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
              }`}
            >
              {google.authenticated ? (
                <>
                  <span className="truncate">Accesso eseguito</span>
                  {google.pictureUrl && !profileImgFailed ? (
                    <img
                      src={google.pictureUrl}
                      alt={google.displayName ?? google.email ?? "Profilo Google"}
                      referrerPolicy="no-referrer"
                      onError={() => setProfileImgFailed(true)}
                      className="h-5 w-5 shrink-0 rounded-full object-cover ring-1 ring-black/10 dark:ring-white/20"
                    />
                  ) : (
                    <span
                      style={{ backgroundColor: "var(--wdi-accent)" }}
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                    >
                      {(
                        google.displayName?.trim()[0] ||
                        google.email?.trim()[0] ||
                        "G"
                      ).toUpperCase()}
                    </span>
                  )}
                </>
              ) : google.authInProgress ? (
                <>
                  <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-zinc-400 border-t-sky-500" />
                  <span className="truncate">Attesa browser...</span>
                </>
              ) : (
                <>
                  <span className="truncate">Accedi a </span>
                  <GoogleBrandIcon className="h-4 w-4 shrink-0" />
                </>
              )}
            </button>
          </div>

          {/* GRUPPO 1: SISTEMA & BARRA */}
          <div className="px-2 pb-1 text-[10px] font-bold tracking-wider uppercase opacity-50">
            Sistema & Barra
          </div>
          <div className="space-y-0.5">
            {renderSidebarSystemItem(
              "bar",
              "Barra & Monitor",
              <svg
                className="h-4 w-4 shrink-0 text-current"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <rect x="2" y="4" width="20" height="14" rx="2" />
                <path strokeLinecap="round" d="M8 21h8M12 18v3M8 8h8" />
              </svg>
            )}

            {renderSidebarSystemItem(
              "appearance",
              "Aspetto & Motion",
              <svg
                className="h-4 w-4 shrink-0 text-current"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 3a9 9 0 0 0 0 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8z"
                />
                <circle cx="7.5" cy="10.5" r="1" fill="currentColor" />
                <circle cx="10.5" cy="7.5" r="1" fill="currentColor" />
                <circle cx="14.5" cy="7.5" r="1" fill="currentColor" />
                <circle cx="16.5" cy="11.5" r="1" fill="currentColor" />
              </svg>
            )}

            {renderSidebarSystemItem(
              "automation",
              "Automazioni & Scorciatoie",
              <svg
                className="h-4 w-4 shrink-0 text-current"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"
                />
              </svg>
            )}

            {renderSidebarSystemItem(
              "system",
              "Avvio, Risparmio & Backup",
              <svg
                className="h-4 w-4 shrink-0 text-current"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M17 21v-8H7v8M7 3v5h8"
                />
              </svg>
            )}

            {renderSidebarSystemItem(
              "about",
              "About & Guida",
              <svg
                className="h-4 w-4 shrink-0 text-current"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <circle cx="12" cy="12" r="9" />
                <path strokeLinecap="round" d="M12 16v-4M12 8h.01" />
              </svg>
            )}
          </div>

          {/* GRUPPO 2: WIDGET SUDDIVISI PER CATEGORIA */}
          {WIDGET_GROUPS.map((group) => (
            <div key={group.title} className="mt-4">
              <div className="px-2 pb-1 text-[10px] font-bold tracking-wider uppercase opacity-50">
                {group.title}
              </div>
              <div className="space-y-0.5">
                {group.ids.map((wid) => {
                  const plugin = plugins.find((p) => p.id === wid);
                  if (!plugin) return null;
                  const isSelected = activeSection === plugin.id;
                  return (
                    <button
                      key={plugin.id}
                      type="button"
                      onClick={() => handleSelectSection(plugin.id)}
                      className={`relative flex w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-white font-semibold text-zinc-950 shadow-sm ring-1 ring-black/10 dark:bg-zinc-800 dark:text-white dark:ring-white/15"
                          : plugin.enabled
                          ? "text-zinc-600 hover:bg-black/5 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-zinc-100"
                          : "text-zinc-500/65 hover:bg-black/5 hover:text-zinc-800 dark:text-zinc-500 dark:hover:bg-white/5 dark:hover:text-zinc-200"
                      }`}
                    >
                      {isSelected && (
                        <span
                          style={{ backgroundColor: "var(--wdi-accent)" }}
                          className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full"
                        />
                      )}
                      <SidebarStaticPluginIcon id={plugin.id} />
                      <span className="min-w-0 flex-1 truncate">
                        {plugin.label}
                      </span>

                      <span className="flex shrink-0 items-center gap-1">
                        {plugin.enabled ? (
                          <span
                            title="Attivo nella barra"
                            style={{ backgroundColor: "var(--wdi-accent)" }}
                            className="h-1.5 w-1.5 rounded-full opacity-80"
                          />
                        ) : (
                          <span
                            title="Nascosto nella barra"
                            className="h-1.5 w-1.5 rounded-full border border-zinc-400/60"
                          />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Footer barra laterale */}
        <div className="mt-2 border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => invoke("quit_app")}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400 cursor-pointer"
          >
            <span>Chiudi Dynamic Island</span>
          </button>
        </div>
      </aside>

      {/* AREA CONTENUTO PRINCIPALE A DESTRA */}
      <main className="flex-1 overflow-y-auto p-6">
        {/* 1. SEZIONE: BARRA & MONITOR */}
        {activeSection === "bar" && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Barra & Monitor</h1>
                <p className="text-xs opacity-65">
                  Scegli quali icone mostrare, il loro ordine nella barra e lo schermo su cui ancorare la linguetta.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                {activeWidgetsCount}/{plugins.length} attivi
              </span>
            </div>

            {/* Card Ordine e Visibilità Icone */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Ordine e Visibilità Icone
                  </h2>
                  <p className="text-[11px] opacity-60">
                    Trascina i tile per riordinare le icone nella barra e usa l'interruttore in alto a destra per attivarli o nasconderli.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {activeWidgetsCount < plugins.length && (
                    <button
                      type="button"
                      onClick={enableAllPlugins}
                      className="rounded-lg bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition hover:bg-sky-500/25 dark:text-sky-300 cursor-pointer"
                    >
                      Attiva tutti
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetPluginOrder}
                    className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold opacity-80 transition hover:bg-zinc-100 hover:opacity-100 dark:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Ripristina ordine
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {plugins.map((plugin) => {
                  const isDragging = draggingTileId === plugin.id;
                  return (
                    <div
                      key={plugin.id}
                      ref={(el) => {
                        tileRefs.current[plugin.id] = el;
                      }}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        if ((e.target as HTMLElement).closest("button")) return;
                        e.preventDefault();
                        tileDragSessionRef.current = {
                          id: plugin.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          activated: false,
                          didReorder: false,
                        };
                      }}
                      style={
                        isDragging
                          ? {
                              borderColor: "var(--wdi-accent)",
                              boxShadow: "0 0 0 2px var(--wdi-accent-soft)",
                            }
                          : undefined
                      }
                      title={`${plugin.label} · Trascina per riordinare`}
                      className={`group relative flex min-h-[84px] select-none touch-none flex-col items-center justify-center rounded-xl border px-2.5 pb-2.5 pt-6 text-center transition ${
                        isDragging
                          ? "z-20 scale-[1.03] bg-white shadow-md dark:bg-zinc-800 cursor-grabbing"
                          : plugin.enabled
                          ? "border-zinc-200/90 bg-zinc-50/80 hover:border-zinc-300 hover:bg-white dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/70 cursor-grab"
                          : "border-zinc-200/60 bg-zinc-100/50 hover:bg-zinc-100/80 dark:border-zinc-800/60 dark:bg-zinc-950/30 dark:hover:bg-zinc-900/50 cursor-grab"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => togglePlugin(plugin.id)}
                        title={
                          plugin.enabled
                            ? "Disattiva icona nella barra"
                            : "Attiva icona nella barra"
                        }
                        aria-label={`Attiva o disattiva ${plugin.label}`}
                        className="absolute right-2 top-2 flex items-center cursor-pointer"
                      >
                        <ToggleSwitch size="sm" checked={plugin.enabled} />
                      </button>

                      <div
                        style={
                          plugin.enabled
                            ? {
                                backgroundColor: "var(--wdi-accent-soft)",
                                color: "var(--wdi-accent)",
                              }
                            : undefined
                        }
                        className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                          plugin.enabled
                            ? "opacity-100"
                            : "bg-zinc-200/70 text-zinc-500 opacity-50 dark:bg-zinc-800 dark:text-zinc-400"
                        }`}
                      >
                        <SidebarStaticPluginIcon
                          id={plugin.id}
                          className="h-5 w-5 shrink-0 text-current"
                        />
                      </div>

                      <span
                        className={`mt-1.5 line-clamp-2 w-full text-[11px] font-semibold leading-tight transition ${
                          plugin.enabled ? "opacity-95" : "opacity-45"
                        }`}
                      >
                        {plugin.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Card Schermo & Comportamento Finestra */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                Monitor & Visibilità a Schermo Intero
              </h2>

              {settings.monitors.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-medium opacity-75">
                    Schermo di ancoraggio
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {settings.monitors.map((mon) => {
                      const active = mon.id === settings.activeMonitorId;
                      return (
                        <button
                          key={mon.id}
                          type="button"
                          onClick={() => selectMonitor(mon.id)}
                          className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-medium transition cursor-pointer ${
                            active
                              ? "border-sky-500 bg-sky-500/10 text-sky-700 font-semibold dark:text-sky-300"
                              : "border-zinc-200 hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-800"
                          }`}
                        >
                          <span className="truncate">{mon.label}</span>
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                              active ? "bg-sky-500" : "border border-zinc-400"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Nascondi automaticamente a schermo intero
                  </div>
                  <div className="text-[11px] opacity-60">
                    Nasconde la linguetta durante giochi o video a schermo intero sul monitor attivo.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setHideInFullscreen(!settings.hideInFullscreen)
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={settings.hideInFullscreen} />
                </button>
              </div>
            </section>

            {/* Indicatori Compatti nella barra a riposo */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Pillole in Modalità Ultra-compatta
                  </h2>
                  <p className="text-[11px] opacity-60">
                    La barra principale resta pulita con le sole icone; queste pillole compaiono in modalità Ultra-compatta solo quando in uso.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateCompactPrefs({ enabled: !compactPrefs.enabled })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={compactPrefs.enabled} />
                </button>
              </div>

              <div
                className={`space-y-2.5 border-t border-zinc-200 pt-3 transition-opacity dark:border-zinc-800 ${
                  compactPrefs.enabled
                    ? "opacity-100"
                    : "opacity-45 pointer-events-none"
                }`}
              >
                {[
                  {
                    key: "showPrivacyLeds" as const,
                    label: "LED privacy Microfono / Fotocamera (clic apre Riunioni · Shift+Clic mute)",
                  },
                  {
                    key: "showMedia" as const,
                    label: "Brano in riproduzione o verso Karaoke (solo mentre la musica è in play)",
                  },
                  {
                    key: "showPomodoro" as const,
                    label: "Countdown Timer Pomodoro (solo mentre il timer è attivo)",
                  },
                  {
                    key: "showWeather" as const,
                    label: "Icona meteo e temperatura (solo se disponibili)",
                  },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between"
                  >
                    <span className="text-xs">{item.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateCompactPrefs({
                          [item.key]: !compactPrefs[item.key],
                        })
                      }
                      className="cursor-pointer"
                    >
                      <ToggleSwitch checked={compactPrefs[item.key]} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* 2. SEZIONE: ASPETTO & MOTION */}
        {activeSection === "appearance" && (
          <div className="mx-auto max-w-xl space-y-5">
            <div>
              <h1 className="text-lg font-bold">Aspetto & Motion</h1>
              <p className="text-xs opacity-65">
                Personalizza tema cromatico, trasparenza dello sfondo e fisica dell'animazione della linguetta.
              </p>
            </div>

            {/* Card Tema Interfaccia */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Tema Interfaccia
                  </h2>
                  <p className="text-[11px] opacity-60">
                    Applicato istantaneamente alla barra superiore e al pannello impostazioni.
                  </p>
                </div>
                <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-[10.5px] font-semibold dark:bg-white/10">
                  Attivo: {effectiveTheme === "dark" ? "Scuro" : "Chiaro"}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      id: "light" as ThemeMode,
                      label: "Chiaro",
                      desc: "Superficie luminosa",
                      previewClass:
                        "bg-zinc-200/80 border-zinc-300 text-zinc-900",
                    },
                    {
                      id: "dark" as ThemeMode,
                      label: "Scuro",
                      desc: "Contrasto cornice OLED",
                      previewClass:
                        "bg-zinc-900 border-zinc-700 text-zinc-100",
                    },
                    {
                      id: "system" as ThemeMode,
                      label: "Segui dispositivo",
                      desc: `Windows (${osTheme === "dark" ? "Scuro" : "Chiaro"})`,
                      previewClass:
                        "bg-gradient-to-r from-zinc-200 via-zinc-200 to-zinc-900 border-zinc-400 text-zinc-800",
                    },
                  ] as const
                ).map((item) => {
                  const selected = appearance.themeMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => updateAppearance({ themeMode: item.id })}
                      className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        selected
                          ? "border-sky-500 bg-sky-500/[0.06] ring-1 ring-sky-500"
                          : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
                      }`}
                    >
                      <div
                        className={`mb-2 flex h-10 w-full items-start justify-center rounded-lg border pt-0 ${item.previewClass}`}
                      >
                        <div className="h-3 w-14 rounded-b-lg border-x border-b border-current/25 bg-current/20" />
                      </div>
                      <div className="text-xs font-bold">{item.label}</div>
                      <div className="text-[10.5px] opacity-60">{item.desc}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Card Stile Superficie Barra (Temi Visivi) */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Stile Superficie Barra
                  </h2>
                  <p className="text-[11px] opacity-60">
                    Scegli la finitura visiva della linguetta superiore.
                  </p>
                </div>
                <span
                  style={{
                    backgroundColor: "var(--wdi-accent-soft)",
                    color: "var(--wdi-accent)",
                  }}
                  className="rounded-full px-2.5 py-0.5 text-[10.5px] font-bold"
                >
                  {BAR_SURFACE_THEMES.find(
                    (s) => s.id === (appearance.surfaceTheme ?? "adaptive")
                  )?.label ?? "Adattivo"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {BAR_SURFACE_THEMES.map((skin) => {
                  const selected =
                    (appearance.surfaceTheme ?? "adaptive") === skin.id;
                  return (
                    <button
                      key={skin.id}
                      type="button"
                      onClick={() => updateAppearance({ surfaceTheme: skin.id })}
                      style={
                        selected
                          ? {
                              borderColor: "var(--wdi-accent)",
                              backgroundColor: "var(--wdi-accent-soft)",
                            }
                          : undefined
                      }
                      className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        selected
                          ? "ring-1 ring-current/30"
                          : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
                      }`}
                    >
                      <div
                        style={{
                          backgroundImage:
                            "repeating-linear-gradient(45deg, rgba(120,120,128,0.12) 0px, rgba(120,120,128,0.12) 6px, transparent 6px, transparent 12px)",
                        }}
                        className="mb-2 flex h-10 w-full items-start justify-center rounded-lg border border-zinc-300/60 bg-zinc-200/60 pt-0 dark:border-zinc-700/70 dark:bg-zinc-900"
                      >
                        <div
                          style={{
                            background: skin.swatchBackground,
                            borderColor: skin.swatchBorder,
                            color: skin.swatchText,
                          }}
                          className="flex h-3.5 w-16 items-center justify-center gap-1 rounded-b-lg border-x border-b shadow-2xs"
                        >
                          <span className="h-1 w-1 rounded-full bg-current opacity-80" />
                          <span className="h-1 w-1 rounded-full bg-current opacity-60" />
                          <span className="h-1 w-1 rounded-full bg-current opacity-80" />
                        </div>
                      </div>
                      <div className="text-xs font-bold">{skin.label}</div>
                      <div className="text-[10px] opacity-60">
                        {skin.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Card Colore d'Accento, Trasparenza & Tipografia */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                      Colore d'Accento
                    </h2>
                    <p className="text-[11px] opacity-60">
                      Personalizza il colore principale di interruttori, cursori e indicatori attivi.
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold opacity-75">
                    {getAccentMeta(appearance.accentColor).label}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {ACCENT_COLOR_PRESETS.map((acc) => {
                    const active = (appearance.accentColor ?? "sky") === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => updateAppearance({ accentColor: acc.id })}
                        style={
                          active
                            ? {
                                borderColor: acc.hex,
                                backgroundColor: acc.softHex,
                              }
                            : undefined
                        }
                        className={`flex flex-col items-center gap-1.5 rounded-xl border py-2 px-1.5 text-[10.5px] font-semibold transition cursor-pointer ${
                          active
                            ? "font-bold shadow-2xs"
                            : "border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/60"
                        }`}
                      >
                        <span
                          style={{ backgroundColor: acc.hex }}
                          className={`h-4 w-4 rounded-full shadow-xs ${
                            active
                              ? "ring-2 ring-offset-2 ring-offset-white dark:ring-offset-zinc-900"
                              : ""
                          }`}
                        />
                        <span className="truncate">{acc.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {(() => {
                const transparencyPercent = opacityToTransparencyPercent(
                  appearance.barOpacity
                );
                return (
                  <div className="space-y-3 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                          Trasparenza Barra
                        </h2>
                        <p className="text-[11px] opacity-60">
                          Regola esattamente la trasparenza dello sfondo della barra su tutti i temi di superficie.
                        </p>
                      </div>
                      <span
                        style={{
                          backgroundColor: "var(--wdi-accent-soft)",
                          color: "var(--wdi-accent)",
                        }}
                        className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
                      >
                        Trasparenza {transparencyPercent}%
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="shrink-0 text-[10.5px] font-semibold opacity-65">
                        Opaca (0%)
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={transparencyPercent}
                        onChange={(e) =>
                          updateAppearance({
                            barOpacity: transparencyPercentToOpacity(
                              Number(e.target.value)
                            ),
                          })
                        }
                        style={{ accentColor: "var(--wdi-accent)" }}
                        aria-label="Trasparenza della barra"
                        className="h-2 w-full cursor-pointer"
                      />
                      <span className="shrink-0 text-[10.5px] font-semibold opacity-65">
                        Trasparente (100%)
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                      {BAR_TRANSPARENCY_PRESETS.map((preset) => {
                        const active = transparencyPercent === preset.transparency;
                        return (
                          <button
                            key={preset.transparency}
                            type="button"
                            onClick={() =>
                              updateAppearance({
                                barOpacity: transparencyPercentToOpacity(
                                  preset.transparency
                                ),
                              })
                            }
                            style={
                              active
                                ? { backgroundColor: "var(--wdi-accent)" }
                                : undefined
                            }
                            aria-label={preset.label}
                            className={`flex flex-col items-center justify-center rounded-xl px-1.5 py-1.5 text-center leading-tight transition cursor-pointer ${
                              active
                                ? "text-white shadow-sm"
                                : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                            }`}
                          >
                            <span className="text-[10.5px] font-semibold">
                              {preset.name}
                            </span>
                            <span className="mt-0.5 text-[9.5px] font-bold tabular-nums opacity-80">
                              ({preset.transparency}%)
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Tipografia compatta ad alta leggibilità
                  </div>
                  <div className="text-[11px] opacity-60">
                    Ottimizza spaziatura dei caratteri e numeri tabellari su barra, tendine e widget.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateAppearance({
                      compactTypography: !appearance.compactTypography,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={appearance.compactTypography ?? true} />
                </button>
              </div>
            </section>

            {/* Card Animazioni & Tipologia Motion */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Animazione Espansione (Motion)
                  </h2>
                  <p className="text-[11px] opacity-60">
                    Attiva o disattiva l'animazione verticale e scegli la fisica del movimento.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateAppearance({
                      animationsEnabled: !appearance.animationsEnabled,
                    })
                  }
                  aria-label="Attiva o disattiva animazioni motion"
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={appearance.animationsEnabled} />
                </button>
              </div>

              <div
                className={`space-y-2 border-t border-zinc-200 pt-3 transition-opacity dark:border-zinc-800 ${
                  appearance.animationsEnabled
                    ? "opacity-100"
                    : "opacity-45 pointer-events-none"
                }`}
              >
                <div className="text-xs font-semibold">Tipologia di Motion</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MOTION_PRESETS.map((preset) => {
                    const isSelected = appearance.motionPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          updateAppearance({
                            motionPreset: preset.id as MotionPreset,
                          });
                          setPreviewExpanded(true);
                          window.setTimeout(
                            () => setPreviewExpanded(false),
                            900
                          );
                        }}
                        className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition cursor-pointer ${
                          isSelected
                            ? "border-sky-500 bg-sky-500/[0.07] ring-1 ring-sky-500"
                            : "border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:bg-zinc-800/70"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-xs font-bold">
                            {preset.label}
                          </span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[9.5px] font-bold ${
                              isSelected
                                ? "bg-sky-500 text-white"
                                : "bg-black/5 opacity-70 dark:bg-white/10"
                            }`}
                          >
                            {preset.badge}
                          </span>
                        </div>
                        <div className="mt-1 text-[10.5px] opacity-65">
                          {preset.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Anteprima interattiva */}
              <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold opacity-65">
                    Anteprima linguetta fluida & test Motion
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewExpanded((v) => !v)}
                    className="rounded-lg bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition hover:bg-sky-500/25 dark:text-sky-300 cursor-pointer"
                  >
                    {previewExpanded ? "Comprimi" : "Testa apertura"}
                  </button>
                </div>

                <div
                  style={{
                    backgroundImage:
                      "radial-gradient(circle at 22% 35%, rgba(14,165,233,0.28), transparent 48%), radial-gradient(circle at 78% 65%, rgba(16,185,129,0.24), transparent 50%), repeating-linear-gradient(45deg, rgba(120,120,128,0.09) 0px, rgba(120,120,128,0.09) 8px, transparent 8px, transparent 16px)",
                  }}
                  className="flex h-28 items-start justify-center overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200/70 pt-0 dark:border-zinc-800 dark:bg-zinc-900/90"
                >
                  {(() => {
                    const prevVis = resolveSurfaceVisuals(
                      appearance.surfaceTheme,
                      effectiveTheme,
                      appearance.barOpacity
                    );
                    const prevAcc = getAccentMeta(appearance.accentColor);
                    const skinMeta =
                      BAR_SURFACE_THEMES.find(
                        (s) => s.id === (appearance.surfaceTheme ?? "adaptive")
                      ) ?? BAR_SURFACE_THEMES[0];

                    return (
                      <motion.div
                        initial={false}
                        style={{ width: 236 }}
                        animate={{
                          height: previewExpanded ? 88 : 34,
                        }}
                        transition={getContainerTransition(
                          appearance.animationsEnabled,
                          appearance.motionPreset
                        )}
                        onClick={() => setPreviewExpanded((v) => !v)}
                        className={`relative z-10 flex flex-col items-center overflow-visible cursor-pointer ${
                          prevVis.isDarkSurface
                            ? "dark wdi-surface-dark text-zinc-50"
                            : "wdi-surface-light text-zinc-900"
                        } ${
                          opacityToTransparencyPercent(appearance.barOpacity) >= 50
                            ? "wdi-surface-high-transparency"
                            : ""
                        }`}
                      >
                        {(() => {
                          const pW = 236;
                          const pH = previewExpanded ? 88 : 34;
                          const ear = 14;
                          const bot = 20;
                          const sW = pW + ear * 2;
                          const rIn = pW + ear;
                          const vEnd = Math.max(ear, pH - bot);
                          const rBot = rIn - bot;
                          const lBot = ear + bot;
                          const fillD = `M 0 0 L ${sW} 0 A ${ear} ${ear} 0 0 0 ${rIn} ${ear} L ${rIn} ${vEnd} A ${bot} ${bot} 0 0 1 ${rBot} ${pH} L ${lBot} ${pH} A ${bot} ${bot} 0 0 1 ${ear} ${vEnd} L ${ear} ${ear} A ${ear} ${ear} 0 0 0 0 0 Z`;
                          const strokeD = `M ${sW} 0 A ${ear} ${ear} 0 0 0 ${rIn} ${ear} L ${rIn} ${vEnd} A ${bot} ${bot} 0 0 1 ${rBot} ${pH - 0.5} L ${lBot} ${pH - 0.5} A ${bot} ${bot} 0 0 1 ${ear} ${vEnd} L ${ear} ${ear} A ${ear} ${ear} 0 0 0 0 0`;
                          return (
                            <svg
                              width={sW}
                              height={pH}
                              viewBox={`0 0 ${sW} ${pH}`}
                              style={{ left: -ear, top: 0 }}
                              className={`pointer-events-none absolute -z-10 overflow-visible ${
                                prevVis.fillOpacity >= 0.1 ? "drop-shadow-md" : ""
                              }`}
                            >
                              <path
                                d={fillD}
                                fill={prevVis.fillColor}
                                fillOpacity={prevVis.fillOpacity}
                                className="transition-colors duration-200"
                              />
                              {prevVis.specularColor && (
                                <line
                                  x1={ear + 4}
                                  y1="0.75"
                                  x2={rIn - 4}
                                  y2="0.75"
                                  stroke={prevVis.specularColor}
                                  strokeWidth="1"
                                />
                              )}
                              <path
                                d={strokeD}
                                fill="none"
                                strokeWidth="1.25"
                                stroke={prevVis.strokeColor}
                                strokeOpacity={prevVis.strokeOpacity}
                                className="transition-colors duration-200"
                              />
                            </svg>
                          );
                        })()}

                        <div className="flex h-[34px] w-full shrink-0 items-center justify-center gap-2 px-4">
                          <WeatherConditionGraphic
                            condition="partly-cloudy"
                            isDay
                            style={appearance.weatherIconStyle ?? "classic"}
                            className="h-4 w-4 shrink-0"
                          />
                          <span className="truncate text-[11px] font-semibold">
                            {skinMeta.label} ·{" "}
                            {opacityToTransparencyPercent(appearance.barOpacity)}%
                          </span>
                        </div>
                        {previewExpanded && (
                          <div className="w-full px-3 pb-2.5">
                            <div
                              style={{ backgroundColor: prevAcc.softHex }}
                              className="rounded-xl px-2.5 py-2 text-center text-[10.5px] font-medium opacity-90"
                            >
                              Larghezza costante · Espansione verticale
                            </div>
                          </div>
                        )}
                      </motion.div>
                    );
                  })()}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* 3. SEZIONE: AUTOMAZIONI & SCORCIATOIE */}
        {activeSection === "automation" && (
          <div className="mx-auto max-w-xl space-y-5">
            <div>
              <h1 className="text-lg font-bold">Automazioni & Scorciatoie</h1>
              <p className="text-xs opacity-65">
                Gestisci le aperture automatiche (Live Activities) e le scorciatoie da tastiera globali di Windows.
              </p>
            </div>

            {/* Card Live Activities */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Live Activities (Apertura Automatica)
                  </h2>
                  <p className="text-[11px] opacity-60">
                    Espande brevemente la linguetta in automatico in presenza di eventi rilevanti.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateLiveActivityPrefs({
                      enabled: !liveActivityPrefs.enabled,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={liveActivityPrefs.enabled} />
                </button>
              </div>

              <div
                className={`space-y-2.5 border-t border-zinc-200 pt-3 transition-opacity dark:border-zinc-800 ${
                  liveActivityPrefs.enabled
                    ? "opacity-100"
                    : "opacity-45 pointer-events-none"
                }`}
              >
                {[
                  {
                    key: "calendarAlert" as const,
                    label: "Riunioni Google Calendar (2 minuti prima)",
                  },
                  {
                    key: "whatsappAlert" as const,
                    label: "Nuovi messaggi WhatsApp (widget Contatti)",
                  },
                  {
                    key: "pomodoroComplete" as const,
                    label: "Termine ciclo Timer Pomodoro",
                  },
                  {
                    key: "mediaTrackChange" as const,
                    label: "Cambio brano in riproduzione",
                  },
                  {
                    key: "batteryLow" as const,
                    label: "Avviso batteria scarica",
                  },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between"
                  >
                    <span className="text-xs">{item.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateLiveActivityPrefs({
                          [item.key]: !liveActivityPrefs[item.key],
                        })
                      }
                      className="cursor-pointer"
                    >
                      <ToggleSwitch checked={liveActivityPrefs[item.key]} />
                    </button>
                  </div>
                ))}

                <div className="flex items-center justify-between border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
                  <span className="text-xs font-medium">
                    Durata visualizzazione automatica
                  </span>
                  <div className="flex items-center gap-1.5">
                    {[4, 6, 8, 10].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() =>
                          updateLiveActivityPrefs({ autoCloseSeconds: sec })
                        }
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                          liveActivityPrefs.autoCloseSeconds === sec
                            ? "bg-sky-500 text-white"
                            : "border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950"
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Card Scorciatoie Globali */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Scorciatoie da Tastiera Globali
                  </h2>
                  <p className="text-[11px] opacity-60">
                    Richiama rapidamente i moduli da qualsiasi finestra attiva in Windows.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setGlobalHotkeys(!settings.globalHotkeysEnabled)
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={settings.globalHotkeysEnabled} />
                </button>
              </div>

              <div
                className={`space-y-2 border-t border-zinc-200 pt-3 transition-opacity dark:border-zinc-800 ${
                  settings.globalHotkeysEnabled
                    ? "opacity-100"
                    : "opacity-45 pointer-events-none"
                }`}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[11px] opacity-65">
                    Clicca su una scorciatoia e premi la nuova combinazione (es. Alt+Space, Ctrl+Shift+K).
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRecordingHotkey(null);
                      updateHotkeyBindings(DEFAULT_HOTKEY_BINDINGS);
                    }}
                    className="shrink-0 rounded-lg border border-zinc-200 px-2 py-0.5 text-[10.5px] font-semibold opacity-80 hover:opacity-100 dark:border-zinc-700 cursor-pointer"
                  >
                    Predefinite
                  </button>
                </div>

                {(
                  [
                    {
                      field: "spotlight" as const,
                      desc: "Apri Ricerca Rapida (Spotlight)",
                    },
                    {
                      field: "clipboard" as const,
                      desc: "Apri / chiudi Cronologia Appunti",
                    },
                    {
                      field: "notes" as const,
                      desc: "Apri / chiudi Note Rapide",
                    },
                    {
                      field: "screenshot" as const,
                      desc: "Cattura Screenshot rapido",
                    },
                    {
                      field: "ultraCompact" as const,
                      desc: "Modalità riposo Ultra-compatta",
                    },
                  ] as const
                ).map((sc) => {
                  const isRec = recordingHotkey === sc.field;
                  const val =
                    settings.hotkeyBindings?.[sc.field] ??
                    DEFAULT_HOTKEY_BINDINGS[sc.field];
                  return (
                    <div
                      key={sc.field}
                      className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/50"
                    >
                      <span className="text-xs font-medium">{sc.desc}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setRecordingHotkey(isRec ? null : sc.field)
                        }
                        onKeyDown={(e) => handleCaptureHotkey(sc.field, e)}
                        className={`shrink-0 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold transition cursor-pointer ${
                          isRec
                            ? "border-sky-500 bg-sky-500 text-white animate-pulse"
                            : "border-zinc-300 bg-white hover:border-sky-500 dark:border-zinc-700 dark:bg-zinc-800"
                        }`}
                      >
                        {isRec ? "Premi tasti..." : val}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* 4. SEZIONE: AVVIO, RISPARMIO & BACKUP */}
        {activeSection === "system" && (
          <div className="mx-auto max-w-xl space-y-5">
            <div>
              <h1 className="text-lg font-bold">Avvio, Risparmio & Backup</h1>
              <p className="text-xs opacity-65">
                Configura l'esecuzione con Windows, il risparmio memoria all'avvio, il backup e gli account collegati.
              </p>
            </div>

            {/* Card Avvio & Risparmio Memoria */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                Avvio & Consumo Risorse
              </h2>

              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold">
                    Avvio automatico con Windows
                  </div>
                  <div className="text-[11px] opacity-60">
                    Avvia automaticamente Dynamic Island all'accesso utente.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAutostart(!settings.autostart)}
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={settings.autostart} />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Avvia in modalità Ultra-compatta
                  </div>
                  <div className="text-[11px] opacity-60">
                    Mantiene la barra in modalità riposo e i widget totalmente spenti all'avvio per non consumare memoria.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setStartInUltraCompact(!settings.startInUltraCompact)
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={settings.startInUltraCompact} />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Backup impostazioni
                  </div>
                  <div className="text-[11px] opacity-60">
                    Esporta o ripristina ordine widget, tema, motion e preferenze in un file JSON.
                  </div>
                  {backupStatus && (
                    <div className="mt-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                      {backupStatus}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 cursor-pointer"
                  >
                    Esporta
                  </button>
                  <label className="rounded-xl bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-500/25 dark:text-sky-300 cursor-pointer">
                    <span>Importa</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={handleImportBackup}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </section>

          </div>
        )}

        {/* 3. WIDGET: MEDIA CONTROL (SMTC) */}
        {activeSection === "media" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Media Control (SMTC)</h1>
                <p className="text-xs opacity-65">
                  Rileva i lettori sul PC, personalizza il palco Karaoke e scegli quali Web Radio italiane mostrare nella tendina Media.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("media")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra palco Karaoke nella linguetta
                  </div>
                  <div className="text-[11px] opacity-60">
                    Affianca ai controlli del brano il palco testi sincronizzati a 5 righe con scorrimento fluido.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...mediaPrefs, showLyrics: !mediaPrefs.showLyrics };
                    setMediaPrefs(next);
                    savePrefJson(MEDIA_PREFS_KEY, next);
                  }}
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={mediaPrefs.showLyrics} />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra verso Karaoke nella pillola Media (Ultra-compatta)
                  </div>
                  <div className="text-[11px] opacity-60">
                    Visualizza in tempo reale la riga cantata nella pillola Media quando sei in modalità Ultra-compatta.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = {
                      ...mediaPrefs,
                      showCompactLyricLine: !mediaPrefs.showCompactLyricLine,
                    };
                    setMediaPrefs(next);
                    savePrefJson(MEDIA_PREFS_KEY, next);
                  }}
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={mediaPrefs.showCompactLyricLine ?? true} />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-zinc-200 pt-3.5 sm:grid-cols-2 dark:border-zinc-800">
                <div>
                  <div className="mb-1.5 text-xs font-semibold">
                    Stile evidenziazione Karaoke
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: "fill" as const, label: "Fill Karaoke" },
                      { id: "glow" as const, label: "Focus Glow" },
                    ].map((opt) => {
                      const active =
                        (mediaPrefs.karaokeHighlightMode ?? "fill") === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            const next = {
                              ...mediaPrefs,
                              karaokeHighlightMode: opt.id,
                            };
                            setMediaPrefs(next);
                            savePrefJson(MEDIA_PREFS_KEY, next);
                          }}
                          style={
                            active
                              ? { backgroundColor: "var(--wdi-accent)" }
                              : undefined
                          }
                          className={`rounded-xl py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                            active
                              ? "text-white shadow-xs"
                              : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-semibold">
                    Dimensione testo Karaoke
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "sm" as const, label: "Compatto" },
                      { id: "md" as const, label: "Normale" },
                      { id: "lg" as const, label: "Grande" },
                    ].map((sz) => {
                      const active =
                        (mediaPrefs.karaokeFontSize ?? "md") === sz.id;
                      return (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => {
                            const next = {
                              ...mediaPrefs,
                              karaokeFontSize: sz.id,
                            };
                            setMediaPrefs(next);
                            savePrefJson(MEDIA_PREFS_KEY, next);
                          }}
                          style={
                            active
                              ? { backgroundColor: "var(--wdi-accent)" }
                              : undefined
                          }
                          className={`rounded-xl py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                            active
                              ? "text-white shadow-xs"
                              : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                          }`}
                        >
                          {sz.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold">
                      Anticipo / Ritardo sincronia testo
                    </div>
                    <div className="text-[11px] opacity-60">
                      Compensa eventuali intro video o ritardi tra audio e testo sincronizzato.
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      style={{
                        backgroundColor: "var(--wdi-accent-soft)",
                        color: "var(--wdi-accent)",
                      }}
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
                    >
                      {(mediaPrefs.lyricsOffsetMs ?? 0) > 0
                        ? `+${((mediaPrefs.lyricsOffsetMs ?? 0) / 1000).toFixed(2)}s`
                        : `${((mediaPrefs.lyricsOffsetMs ?? 0) / 1000).toFixed(2)}s`}
                    </span>
                    {(mediaPrefs.lyricsOffsetMs ?? 0) !== 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...mediaPrefs, lyricsOffsetMs: 0 };
                          setMediaPrefs(next);
                          savePrefJson(MEDIA_PREFS_KEY, next);
                        }}
                        className="rounded-lg border border-zinc-200 px-2 py-0.5 text-[10.5px] font-semibold opacity-75 hover:opacity-100 dark:border-zinc-700 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                <input
                  type="range"
                  min={-3000}
                  max={3000}
                  step={250}
                  value={mediaPrefs.lyricsOffsetMs ?? 0}
                  onChange={(e) => {
                    const next = {
                      ...mediaPrefs,
                      lyricsOffsetMs: Number(e.target.value),
                    };
                    setMediaPrefs(next);
                    savePrefJson(MEDIA_PREFS_KEY, next);
                  }}
                  style={{ accentColor: "var(--wdi-accent)" }}
                  className="h-2 w-full cursor-pointer"
                />
              </div>
            </section>

            <WebRadioSettingsCard
              showRadio={mediaPrefs.showRadio ?? true}
              onToggleShowRadio={() => {
                const next = {
                  ...mediaPrefs,
                  showRadio: !(mediaPrefs.showRadio ?? true),
                };
                setMediaPrefs(next);
                savePrefJson(MEDIA_PREFS_KEY, next);
              }}
              toggleSwitchRender={(checked) => <ToggleSwitch checked={checked} />}
            />

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Lettori multimediali rilevati sul PC
                  </h2>
                  <p className="text-[11px] opacity-60">
                    Solo le app abilitate verranno mostrate e comandate dal widget Media.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={refreshDetectedApps}
                  className="rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300 cursor-pointer"
                >
                  Scansiona ora
                </button>
              </div>

              {detectedApps.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 p-4 text-center text-xs opacity-65 dark:border-zinc-700">
                  Nessun lettore rilevato al momento. Avvia Spotify, VLC o un browser e premi Scansiona ora.
                </div>
              ) : (
                <div className="space-y-2">
                  {detectedApps.map((app) => (
                    <div
                      key={app.id}
                      onClick={() => toggleAppAllowed(app.id, !app.enabled)}
                      className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/50 dark:hover:bg-zinc-800/70 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-semibold">
                            {app.displayName}
                          </span>
                          {app.isActiveSession && (
                            <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-600 dark:text-emerald-300">
                              ATTIVO
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11px] opacity-60">
                          {app.sourceDetail}
                        </div>
                      </div>
                      <ToggleSwitch checked={app.enabled} />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* 4. WIDGET: CONTROLLI VOLUME */}
        {activeSection === "volume" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Controlli Volume</h1>
                <p className="text-xs opacity-65">
                  Regola il comportamento dell'icona volume e il livello audio principale di Windows.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("volume")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold">Livello Audio Master</span>
                  <span className="font-bold tabular-nums text-sky-600 dark:text-sky-400">
                    {volume ? (volume.isMuted ? "Muto" : `${volume.volumePercent}%`) : "--%"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={!volume}
                    onClick={toggleMute}
                    className="rounded-xl bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-600 transition hover:bg-sky-500/25 dark:text-sky-300 cursor-pointer"
                  >
                    {volume?.isMuted ? "Riattiva" : "Muto"}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={!volume}
                    value={volume ? (volume.isMuted ? 0 : volume.volumePercent) : 0}
                    onChange={(e) => setVolumePercent(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-sky-500"
                  />
                </div>
              </div>

              <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="mb-2 text-xs font-semibold">
                  Incremento rotellina del mouse sull'icona della barra
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[2, 5, 10].map((step) => (
                    <button
                      key={step}
                      type="button"
                      onClick={() => updateVolumePrefs({ wheelStep: step })}
                      className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                        volumePrefs.wheelStep === step
                          ? "bg-sky-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                      }`}
                    >
                      ±{step}% per scatto
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* 4B. WIDGET: RIUNIONI & PRIVACY */}
        {activeSection === "meetings" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Riunioni & Privacy</h1>
                <p className="text-xs opacity-65">
                  Monitora l'uso hardware di microfono e fotocamera, silenzia il microfono al volo e avvia Zoom, Google Meet o Microsoft Teams.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("meetings")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold">
                    Pillola LED privacy in modalità Ultra-compatta
                  </div>
                  <div className="text-[11px] opacity-60">
                    Mostra i LED arancione (microfono) e verde (fotocamera) nella pillola Ultra-compatta durante le call (clic apre il pannello Riunioni & Privacy; Shift+Clic silenzia il microfono). Nella barra principale gli indicatori sono già sull'icona.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateCompactPrefs({
                      showPrivacyLeds: !compactPrefs.showPrivacyLeds,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={compactPrefs.showPrivacyLeds} />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Microfono predefinito di sistema
                  </div>
                  <div className="text-[11px] opacity-60">
                    {!meetings.micAvailable
                      ? "Nessun microfono rilevato"
                      : meetings.micMuted
                      ? "Microfono attualmente silenziato (Muto)"
                      : meetings.micInUse
                      ? `In uso da: ${meetings.micApps.join(", ")}`
                      : "Attivo e pronto"}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!meetings.micAvailable}
                  onClick={toggleMicMute}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 cursor-pointer ${
                    meetings.micMuted
                      ? "bg-rose-500 text-white hover:bg-rose-600"
                      : "bg-violet-500/15 text-violet-700 hover:bg-violet-500/25 dark:text-violet-300"
                  }`}
                >
                  {meetings.micMuted ? "Riattiva Microfono" : "Silenzia Microfono"}
                </button>
              </div>

              <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="mb-2 text-xs font-semibold">
                  Test avvio rapido piattaforme
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => launchMeetingPlatform("zoom")}
                    className="rounded-xl border border-blue-500/25 bg-blue-500/10 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-500/20 dark:text-blue-300 cursor-pointer"
                  >
                    Apri Zoom
                  </button>
                  <button
                    type="button"
                    onClick={() => launchMeetingPlatform("meet")}
                    className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 cursor-pointer"
                  >
                    Nuovo Google Meet
                  </button>
                  <button
                    type="button"
                    onClick={() => launchMeetingPlatform("teams")}
                    className="rounded-xl border border-indigo-500/25 bg-indigo-500/10 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300 cursor-pointer"
                  >
                    Apri Teams
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* 5. WIDGET: GOOGLE CALENDAR */}
        {activeSection === "calendar" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Google Calendar</h1>
                <p className="text-xs opacity-65">
                  Configura la visualizzazione degli eventi giornalieri e degli appuntamenti nella linguetta.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("calendar")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra anche gli eventi passati di oggi
                  </div>
                  <div className="text-[11px] opacity-60">
                    Include nella tendina gli appuntamenti già conclusi della giornata odierna.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateCalendarPrefs({
                      showPastEvents: !calendarPrefs.showPastEvents,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={calendarPrefs.showPastEvents} />
                </button>
              </div>

              <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="mb-2 text-xs font-semibold">
                  Numero di appuntamenti mostrati nella linguetta
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {[3, 4, 6, 8, 10].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => updateCalendarPrefs({ maxItems: count })}
                      className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                        calendarPrefs.maxItems === count
                          ? "bg-indigo-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                      }`}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>

            </section>
          </div>
        )}

        {/* 6. WIDGET: FILE RECENTI & GOOGLE DRIVE (CON SOTTOMENU GOOGLE DRIVE) */}
        {activeSection === "drive" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">File Recenti & Drive</h1>
                <p className="text-xs opacity-65">
                  Configura il numero di elementi visualizzati e gestisci le sorgenti File Recenti Windows e Google Drive.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("drive")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            {/* Selettore unico condiviso per File Recenti Windows e Google Drive */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-2.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold">
                    Numero di file recenti mostrati
                  </div>
                  <div className="text-[11px] opacity-60">
                    Applicato in modo identico sia ai file recenti Windows sia a Google Drive.
                  </div>
                </div>
                <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-sky-700 dark:text-sky-300">
                  {recentFilesPrefs.maxItems} file
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {[2, 3, 4, 6, 8].map((count) => {
                  const active =
                    recentFilesPrefs.maxItems === count &&
                    drivePrefs.maxItems === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => {
                        updateRecentFilesPrefs({ maxItems: count });
                        updateDrivePrefs({ maxItems: count });
                      }}
                      className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? "bg-sky-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                      }`}
                    >
                      {count} file
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Sottomenu di navigazione: File Recenti (Dispositivo) / Google Drive */}
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-zinc-200 bg-zinc-100/90 p-1 dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => {
                  setFilesSubmenu("local");
                  refreshRecentFiles();
                }}
                className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                  filesSubmenu === "local"
                    ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                <span>File Recenti (Dispositivo)</span>
              </button>

              <button
                type="button"
                onClick={() => setFilesSubmenu("drive")}
                className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                  filesSubmenu === "drive"
                    ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                <span>Google Drive</span>
              </button>
            </div>

            {/* SOTTOMENU 1: FILE RECENTI APERTI SUL DISPOSITIVO */}
            {filesSubmenu === "local" && (
              <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">
                      Cronologia file recenti Windows
                    </div>
                    <div className="truncate font-mono text-[10.5px] opacity-60">
                      {recentFiles.folderPath || "%APPDATA%\Microsoft\Windows\Recent"}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={refreshRecentFiles}
                      className="rounded-xl bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-500/25 dark:text-sky-300 cursor-pointer"
                    >
                      {isRefreshingRecentFiles ? "Aggiorno..." : "Aggiorna"}
                    </button>
                    <button
                      type="button"
                      onClick={openRecentFolder}
                      className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                    >
                      Apri cartella
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* SOTTOMENU 2: GOOGLE DRIVE & SELEZIONE PUNTUALE DRIVE CONDIVISI */}
            {filesSubmenu === "drive" && (
              <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold">
                      Includi Drive condivisi
                    </div>
                    <div className="text-[11px] opacity-60">
                      Mostra anche i file modificati nei Drive condivisi e l'autore dell'ultima modifica.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateDrivePrefs({
                        includeSharedDrives: !drivePrefs.includeSharedDrives,
                      })
                    }
                    className="cursor-pointer"
                  >
                    <ToggleSwitch checked={drivePrefs.includeSharedDrives} />
                  </button>
                </div>

                {/* Selezione puntuale dei singoli Drive condivisi */}
                {google.authenticated && drivePrefs.includeSharedDrives && (
                  <div className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold">
                          Drive condivisi da monitorare
                        </div>
                        <div className="text-[11px] opacity-60">
                          {google.sharedDrives.length === 0
                            ? "Nessun Drive condiviso rilevato su questo account."
                            : (() => {
                                const activeCount =
                                  drivePrefs.enabledSharedDriveIds === null
                                    ? google.sharedDrives.length
                                    : google.sharedDrives.filter((d) =>
                                        drivePrefs.enabledSharedDriveIds?.includes(
                                          d.id
                                        )
                                      ).length;
                                return `${activeCount} di ${google.sharedDrives.length} Drive condivisi selezionati`;
                              })()}
                        </div>
                      </div>

                      {google.sharedDrives.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateDrivePrefs({ enabledSharedDriveIds: null })
                            }
                            className="rounded-lg bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-700 transition hover:bg-violet-500/25 dark:text-violet-300 cursor-pointer"
                          >
                            Seleziona tutti
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateDrivePrefs({ enabledSharedDriveIds: [] })
                            }
                            className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold opacity-80 transition hover:bg-zinc-100 hover:opacity-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                          >
                            Deseleziona tutti
                          </button>
                        </div>
                      )}
                    </div>

                    {google.sharedDrives.length > 0 && (
                      <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                        {google.sharedDrives.map((sd) => {
                          const isChecked =
                            drivePrefs.enabledSharedDriveIds === null ||
                            drivePrefs.enabledSharedDriveIds.includes(sd.id);
                          return (
                            <div
                              key={sd.id}
                              onClick={() => toggleSingleSharedDrive(sd.id)}
                              className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 transition cursor-pointer ${
                                isChecked
                                  ? "border-violet-500/35 bg-violet-500/[0.06] dark:bg-violet-400/[0.08]"
                                  : "border-zinc-200/80 bg-zinc-50/70 opacity-75 hover:opacity-100 dark:border-zinc-800 dark:bg-zinc-950/50"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <svg
                                  className="h-4 w-4 shrink-0 text-current opacity-80"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"
                                  />
                                  <path
                                    strokeLinecap="round"
                                    d="M9 13h6M12 10v6"
                                  />
                                </svg>
                                <span className="truncate text-xs font-semibold">
                                  {sd.name}
                                </span>
                              </div>

                              <ToggleSwitch checked={isChecked} />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end border-t border-zinc-200 pt-3 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => openUrl("https://drive.google.com")}
                    className="rounded-xl bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-600 transition hover:bg-violet-500/25 dark:text-violet-300 cursor-pointer"
                  >
                    Apri Drive
                  </button>
                </div>
              </section>
            )}
          </div>
        )}

        {/* 6B. WIDGET: AREA DI APPOGGIO FILE (DROP SHELF) */}
        {activeSection === "dropshelf" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Area di Appoggio File</h1>
                <p className="text-xs opacity-65">
                  Mensola temporanea stile Dropover per raccogliere file da cartelle diverse, copiarli insieme o comprimerli in .zip.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("dropshelf")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold">
                    Apri automaticamente trascinando file sulla barra
                  </div>
                  <div className="text-[11px] opacity-60">
                    Espande istantaneamente la mensola quando trascini file da Esplora Risorse verso il bordo superiore.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateDropShelfPrefs({
                      autoOpenOnDrag: !dropShelfPrefs.autoOpenOnDrag,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={dropShelfPrefs.autoOpenOnDrag} />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    File attualmente parcheggiati
                  </div>
                  <div className="text-[11px] opacity-60">
                    {dropShelf.items.length === 0
                      ? "La mensola è attualmente vuota"
                      : `${dropShelf.items.length} elementi (${dropShelf.totalSizeLabel})`}
                  </div>
                </div>
                {dropShelf.items.length > 0 && (
                  <button
                    type="button"
                    onClick={clearDropShelf}
                    className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400 cursor-pointer"
                  >
                    Svuota mensola
                  </button>
                )}
              </div>
            </section>
          </div>
        )}

        {/* 6C. WIDGET: STRUMENTI FILE & UFFICIO */}
        {activeSection === "filetools" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Strumenti File</h1>
                <p className="text-xs opacity-65">
                  Valori predefiniti per ridimensionamento immagini, compressione JPEG e creazione PDF dalla linguetta.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("filetools")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Percentuale ridimensionamento predefinita</span>
                  <span className="tabular-nums opacity-75">
                    {fileToolsPrefs.defaultScalePercent}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={fileToolsPrefs.defaultScalePercent}
                  onChange={(e) =>
                    updateFileToolsPrefs({
                      defaultScalePercent: Number(e.target.value),
                    })
                  }
                  style={{ accentColor: "var(--wdi-accent)" }}
                  className="h-2 w-full cursor-pointer"
                />
              </div>

              <div className="space-y-1.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Qualità / compressione JPEG predefinita</span>
                  <span className="tabular-nums opacity-75">
                    {fileToolsPrefs.defaultQualityPercent}%
                  </span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  step={5}
                  value={fileToolsPrefs.defaultQualityPercent}
                  onChange={(e) =>
                    updateFileToolsPrefs({
                      defaultQualityPercent: Number(e.target.value),
                    })
                  }
                  style={{ accentColor: "var(--wdi-accent)" }}
                  className="h-2 w-full cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Converti PNG/BMP/WebP in JPEG per compressione spinta
                  </div>
                  <div className="text-[11px] opacity-60">
                    Attiva di default la conversione in JPEG durante il ridimensionamento.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateFileToolsPrefs({
                      defaultConvertToJpeg: !fileToolsPrefs.defaultConvertToJpeg,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={fileToolsPrefs.defaultConvertToJpeg} />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Formato pagina Immagini → PDF
                  </div>
                  <div className="text-[11px] opacity-60">
                    Scegli se centrare ogni foto su A4 oppure adattare il foglio all'immagine.
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateFileToolsPrefs({ defaultPdfPageMode: "a4" })
                    }
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      fileToolsPrefs.defaultPdfPageMode === "a4"
                        ? "bg-sky-500 text-white"
                        : "border border-zinc-200 dark:border-zinc-700"
                    }`}
                  >
                    A4
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateFileToolsPrefs({ defaultPdfPageMode: "fit" })
                    }
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      fileToolsPrefs.defaultPdfPageMode === "fit"
                        ? "bg-sky-500 text-white"
                        : "border border-zinc-200 dark:border-zinc-700"
                    }`}
                  >
                    Adatta
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* 7. WIDGET: SCREENSHOT */}
        {activeSection === "screenshot" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Screenshot</h1>
                <p className="text-xs opacity-65">
                  Avvia rapidamente lo Strumento di cattura Windows e sfoglia gli ultimi screenshot nella raccolta stile CD.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("screenshot")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Cartella Screenshot Monitorata
                  </h2>
                  <p className="truncate text-[11px] font-mono opacity-65 mt-0.5">
                    {screenshots.folderPath || "Rilevamento automatico..."}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={captureNow}
                    className="rounded-xl bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-cyan-400 cursor-pointer"
                  >
                    Cattura ora
                  </button>
                  <button
                    type="button"
                    onClick={openScreenshotsFolder}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                  >
                    Apri cartella
                  </button>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setCustomFolder(folderDraft.trim() || null);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={folderDraft}
                  onChange={(e) => setFolderDraft(e.target.value)}
                  placeholder="Percorso personalizzato (vuoto = cartella Screenshot di Windows)"
                  className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none focus:border-cyan-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-xl bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-700 transition hover:bg-cyan-500/25 dark:text-cyan-300 cursor-pointer"
                >
                  Applica
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFolderDraft("");
                    setCustomFolder(null);
                  }}
                  className="shrink-0 rounded-xl border border-zinc-300 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Auto
                </button>
              </form>

              {folderError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2 text-[11px] text-rose-600 dark:text-rose-300">
                  {folderError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 border-t border-zinc-200 pt-3 sm:grid-cols-2 dark:border-zinc-800">
                <div>
                  <div className="mb-1.5 text-xs font-semibold">
                    Screenshot nella raccolta CD
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[5, 8, 12].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() =>
                          updateScreenshotPrefs({ maxItems: count })
                        }
                        className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                          screenshotPrefs.maxItems === count
                            ? "bg-cyan-500 text-white shadow-sm"
                            : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                        }`}
                      >
                        Ultimi {count}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-semibold">
                    Clic sulla copertina centrale
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: "copy", label: "Copia immagine" },
                        { id: "open", label: "Apri file" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateScreenshotPrefs({ defaultCoverAction: opt.id })
                        }
                        className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                          screenshotPrefs.defaultCoverAction === opt.id
                            ? "bg-cyan-500 text-white shadow-sm"
                            : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Ultimi Screenshot Rilevati ({screenshots.items.length})
                </h2>
                <button
                  type="button"
                  onClick={refreshScreenshots}
                  className="text-[11px] font-semibold text-cyan-600 hover:underline dark:text-cyan-400 cursor-pointer"
                >
                  Aggiorna elenco
                </button>
              </div>

              {screenshots.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 p-4 text-center text-xs opacity-65 dark:border-zinc-700">
                  Nessuno screenshot trovato nella cartella monitorata.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {screenshots.items
                    .slice(0, screenshotPrefs.maxItems)
                    .map((item) => (
                      <div
                        key={item.id}
                        className="group overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950"
                      >
                        <div
                          onClick={() => openScreenshotFile(item.filePath)}
                          className="relative aspect-video w-full overflow-hidden bg-zinc-900 cursor-pointer"
                        >
                          <img
                            src={item.thumbnailDataUrl}
                            alt={item.fileName}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="p-2">
                          <div className="truncate text-[11px] font-semibold">
                            {item.fileName}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between">
                            <span className="text-[10px] opacity-60">
                              {item.timeLabel}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                copyScreenshotToClipboard(
                                  item.id,
                                  item.filePath
                                )
                              }
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                                copiedId === item.id
                                  ? "bg-emerald-500 text-white"
                                  : "bg-cyan-500/15 text-cyan-700 hover:bg-cyan-500/25 dark:text-cyan-300"
                              }`}
                            >
                              {copiedId === item.id ? "Copiato" : "Copia"}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* 8. WIDGET: CRONOLOGIA APPUNTI (CLIPBOARD) */}
        {activeSection === "clipboard" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Cronologia Appunti</h1>
                <p className="text-xs opacity-65">
                  Salva automaticamente gli ultimi testi copiati in Windows e incollali rapidamente con un clic.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("clipboard")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold">
                    Salvataggio automatico testi copiati
                  </div>
                  <div className="text-[11px] opacity-60">
                    Registra automaticamente ogni testo copiato con Ctrl + C nella cronologia locale.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setClipboardTracking(!clipboard.trackingEnabled)
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={clipboard.trackingEnabled} />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Incolla rapido al clic (auto Ctrl + V)
                  </div>
                  <div className="text-[11px] opacity-60">
                    Quando clicchi un testo nella tendina, lo copia e lo incolla subito nella finestra attiva.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateClipboardPrefs({
                      autoPasteOnClick: !clipboardPrefs.autoPasteOnClick,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={clipboardPrefs.autoPasteOnClick} />
                </button>
              </div>

              <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="mb-2 text-xs font-semibold">
                  Numero massimo di testi salvati (esclusi i fissati)
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[10, 20, 30, 50].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setClipboardMaxItems(count)}
                      className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                        clipboard.maxItems === count
                          ? "bg-orange-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                      }`}
                    >
                      {count} voci
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Testi in Cronologia ({clipboard.items.length})
                </h2>

                {clipboard.items.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => clearClipboardHistory(false)}
                      className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold opacity-80 transition hover:bg-zinc-100 hover:opacity-100 dark:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      Svuota non fissati
                    </button>
                    <button
                      type="button"
                      onClick={() => clearClipboardHistory(true)}
                      className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400 cursor-pointer"
                    >
                      Svuota tutto
                    </button>
                  </div>
                )}
              </div>

              {clipboard.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 p-4 text-center text-xs opacity-65 dark:border-zinc-700">
                  Nessun testo salvato. Copia un testo in qualsiasi applicazione Windows per vederlo qui.
                </div>
              ) : (
                <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                  {clipboard.items.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 ${
                        item.pinned
                          ? "border-orange-500/40 bg-orange-500/[0.06]"
                          : "border-zinc-200/80 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/50"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="line-clamp-2 break-all text-xs font-medium">
                          {item.preview}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-[10.5px] opacity-60">
                          {item.pinned && (
                            <span className="font-bold text-orange-600 dark:text-orange-300">
                              Fissato
                            </span>
                          )}
                          <span>{item.timeLabel}</span>
                          <span>· {item.charCount} caratteri</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePinClipboardItem(item.id)}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            item.pinned
                              ? "border-orange-500/40 bg-orange-500/15 text-orange-700 dark:text-orange-300"
                              : "border-zinc-200 bg-white opacity-75 hover:opacity-100 dark:border-zinc-700 dark:bg-zinc-800"
                          }`}
                        >
                          {item.pinned ? "Fissato" : "Fissa"}
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerClipboardItem(item.id, false)}
                          className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            clipboardFeedbackId === item.id
                              ? "bg-emerald-500 text-white"
                              : "bg-orange-500/15 text-orange-700 hover:bg-orange-500/25 dark:text-orange-300"
                          }`}
                        >
                          {clipboardFeedbackId === item.id ? "Copiato" : "Copia"}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteClipboardItem(item.id)}
                          title="Elimina voce"
                          className="rounded-lg border border-rose-500/25 px-2 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/15 dark:text-rose-400 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* 9. WIDGET: NOTE RAPIDE / TO-DO */}
        {activeSection === "notes" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Note Rapide / To-Do</h1>
                <p className="text-xs opacity-65">
                  Annota promemoria al volo e gestisci le tue attività giornaliere con salvataggio automatico locale.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("notes")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-xs font-semibold">
                    Modalità predefinita nuovo elemento
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: true, label: "☑ Attività To-Do" },
                      { id: false, label: "✎ Nota semplice" },
                    ].map((opt) => (
                      <button
                        key={String(opt.id)}
                        type="button"
                        onClick={() => {
                          setNewNoteIsTodo(opt.id);
                          updateNotesPrefs({ defaultIsTodo: opt.id });
                        }}
                        className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                          notesPrefs.defaultIsTodo === opt.id
                            ? "bg-yellow-500 text-zinc-950 shadow-sm"
                            : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:border-l sm:border-zinc-200 sm:pl-4 dark:sm:border-zinc-800">
                  <div>
                    <div className="text-xs font-semibold">
                      Mostra attività completate
                    </div>
                    <div className="text-[11px] opacity-60">
                      Mantieni visibili le voci già spuntate.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateNotesPrefs({
                        showCompleted: !notesPrefs.showCompleted,
                      })
                    }
                    className="cursor-pointer"
                  >
                    <ToggleSwitch checked={notesPrefs.showCompleted} />
                  </button>
                </div>
              </div>

              {/* Aggiungi nota o attività */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newNoteDraft.trim()) return;
                  addNoteItem(newNoteDraft.trim(), newNoteIsTodo);
                  setNewNoteDraft("");
                }}
                className="flex gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800"
              >
                <button
                  type="button"
                  onClick={() => setNewNoteIsTodo((v) => !v)}
                  className="shrink-0 rounded-xl border border-yellow-500/40 bg-yellow-500/15 px-2.5 py-1.5 text-xs font-bold text-yellow-800 dark:text-yellow-300 cursor-pointer"
                >
                  {newNoteIsTodo ? "☑ To-Do" : "✎ Nota"}
                </button>
                <input
                  type="text"
                  value={newNoteDraft}
                  onChange={(e) => setNewNoteDraft(e.target.value)}
                  placeholder="Scrivi una nota o un'attività..."
                  className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none focus:border-yellow-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
                <button
                  type="submit"
                  disabled={!newNoteDraft.trim()}
                  className="shrink-0 rounded-xl bg-yellow-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-yellow-400 disabled:opacity-40 cursor-pointer"
                >
                  Aggiungi
                </button>
              </form>
            </section>

            {/* Elenco completo note */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Elementi Salvati ({notes.items.length})
                </h2>
                {notes.items.some((i) => i.done) && (
                  <button
                    type="button"
                    onClick={clearCompletedNotes}
                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400 cursor-pointer"
                  >
                    Elimina completati
                  </button>
                )}
              </div>

              {notes.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 p-4 text-center text-xs opacity-65 dark:border-zinc-700">
                  Nessuna nota o attività salvata.
                </div>
              ) : (
                <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                  {notes.items.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                        item.pinned
                          ? "border-yellow-500/40 bg-yellow-500/[0.06]"
                          : "border-zinc-200/80 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/50"
                      }`}
                    >
                      <div
                        onClick={() => {
                          if (item.isTodo) toggleNoteDone(item.id);
                        }}
                        className={`flex items-center gap-2.5 min-w-0 flex-1 ${
                          item.isTodo ? "cursor-pointer" : ""
                        }`}
                      >
                        {item.isTodo ? (
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold ${
                              item.done
                                ? "border-emerald-500 bg-emerald-500 text-white"
                                : "border-zinc-400"
                            }`}
                          >
                            {item.done ? "✓" : ""}
                          </span>
                        ) : (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-yellow-500" />
                        )}

                        <div className="min-w-0 flex-1">
                          <div
                            className={`truncate text-xs font-medium ${
                              item.done ? "line-through opacity-50" : ""
                            }`}
                          >
                            {item.text}
                          </div>
                          <div className="text-[10px] opacity-60">
                            {item.isTodo ? "To-Do" : "Nota"} · {item.timeLabel}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleNotePin(item.id)}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            item.pinned
                              ? "border-yellow-500/40 bg-yellow-500/15 text-yellow-700 dark:text-yellow-300"
                              : "border-zinc-200 bg-white opacity-75 hover:opacity-100 dark:border-zinc-700 dark:bg-zinc-800"
                          }`}
                        >
                          {item.pinned ? "In evidenza" : "Fissa"}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteNoteItem(item.id)}
                          className="rounded-lg border border-rose-500/25 px-2 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/15 dark:text-rose-400 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* 10. WIDGET: METEO LOCALE */}
        {activeSection === "weather" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Meteo Locale</h1>
                <p className="text-xs opacity-65">
                  Configura la località, l'unità di misura, il set icone e le informazioni mostrati nella tendina Meteo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("weather")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold">Località</label>
                  <span className="text-[11px] font-medium text-amber-600 dark:text-amber-300">
                    Attiva:{" "}
                    {weather
                      ? weather.city
                      : weatherPrefs.city || "Automatica (IP)"}
                  </span>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    updateWeatherPrefs({ city: cityDraft.trim() });
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={cityDraft}
                    onChange={(e) => setCityDraft(e.target.value)}
                    placeholder="Inserisci città (es. Torino, Milano) o lascia vuoto per Auto"
                    className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none focus:border-amber-500 dark:border-zinc-700 dark:bg-zinc-950"
                  />
                  <button
                    type="submit"
                    className="shrink-0 rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-400 cursor-pointer"
                  >
                    Salva
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCityDraft("");
                      updateWeatherPrefs({ city: "" });
                      refreshWeather();
                    }}
                    className="shrink-0 rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Auto (IP)
                  </button>
                </form>
              </div>

              <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="mb-2 text-xs font-semibold">
                  Unità di temperatura
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(["C", "F"] as const).map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => updateWeatherPrefs({ unit })}
                      className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                        weatherPrefs.unit === unit
                          ? "bg-amber-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                      }`}
                    >
                      {unit === "C" ? "Celsius (°C)" : "Fahrenheit (°F)"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="text-xs font-semibold">
                  Dettagli visibili nella tendina del plugin
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs">Temperatura Massima / Minima</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateWeatherPrefs({
                        showMinMax: !weatherPrefs.showMinMax,
                      })
                    }
                    className="cursor-pointer"
                  >
                    <ToggleSwitch checked={weatherPrefs.showMinMax} />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs">Percentuale Umidità</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateWeatherPrefs({
                        showHumidity: !weatherPrefs.showHumidity,
                      })
                    }
                    className="cursor-pointer"
                  >
                    <ToggleSwitch checked={weatherPrefs.showHumidity} />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs">Velocità Vento</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateWeatherPrefs({ showWind: !weatherPrefs.showWind })
                    }
                    className="cursor-pointer"
                  >
                    <ToggleSwitch checked={weatherPrefs.showWind} />
                  </button>
                </div>
              </div>

              {/* Selezione stile icone meteo: Attuali vs Meteocons */}
              <div className="space-y-2.5 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold">
                      Set Icone Condizioni Meteo
                    </div>
                    <div className="text-[11px] opacity-60">
                      Scegli tra le icone lineari attuali e le icone meteo colorate con sfumature Meteocons.
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold opacity-75">
                    {(appearance.weatherIconStyle ?? "classic") === "meteocons"
                      ? "Meteocons"
                      : "Lineari Attuali"}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {(
                    [
                      {
                        id: "classic" as WeatherIconStyle,
                        label: "Icone Lineari Attuali",
                        desc: "Tracciato minimale coerente con la barra",
                      },
                      {
                        id: "meteocons" as WeatherIconStyle,
                        label: "Meteocons",
                        desc: "Icone meteo colorate con sfumature giorno/notte",
                      },
                    ] as const
                  ).map((opt) => {
                    const selected =
                      (appearance.weatherIconStyle ?? "classic") === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateAppearance({ weatherIconStyle: opt.id })
                        }
                        style={
                          selected
                            ? {
                                borderColor: "var(--wdi-accent)",
                                backgroundColor: "var(--wdi-accent-soft)",
                              }
                            : undefined
                        }
                        className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition cursor-pointer ${
                          selected
                            ? "ring-1 ring-current/30"
                            : "border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/60"
                        }`}
                      >
                        <div className="mb-2 flex w-full items-center justify-around rounded-lg border border-zinc-200/80 bg-white/80 py-2 px-2 dark:border-zinc-800 dark:bg-zinc-900">
                          <WeatherConditionGraphic
                            condition="clear"
                            isDay
                            style={opt.id}
                            className="h-5 w-5"
                          />
                          <WeatherConditionGraphic
                            condition="partly-cloudy"
                            isDay
                            style={opt.id}
                            className="h-5 w-5"
                          />
                          <WeatherConditionGraphic
                            condition="rain"
                            isDay
                            style={opt.id}
                            className="h-5 w-5"
                          />
                          <WeatherConditionGraphic
                            condition="storm"
                            isDay
                            style={opt.id}
                            className="h-5 w-5"
                          />
                          <WeatherConditionGraphic
                            condition="clear"
                            isDay={false}
                            style={opt.id}
                            className="h-5 w-5"
                          />
                        </div>
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div className="text-[10.5px] opacity-60">
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

            </section>
          </div>
        )}

        {/* 11. WIDGET: TIMER POMODORO */}
        {activeSection === "pomodoro" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Timer Pomodoro</h1>
                <p className="text-xs opacity-65">
                  Personalizza la durata dei cicli di lavoro, delle pause e il segnale acustico.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("pomodoro")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <div className="mb-2 text-xs font-semibold">
                  Durata sessione Focus
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[15, 25, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        updatePomodoroPrefs({ focusMinutes: mins })
                      }
                      className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                        pomodoroPrefs.focusMinutes === mins
                          ? "bg-rose-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                      }`}
                    >
                      {mins} min
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="mb-2 text-xs font-semibold">Pausa Breve</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[5, 10].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() =>
                          updatePomodoroPrefs({ shortBreakMinutes: mins })
                        }
                        className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                          pomodoroPrefs.shortBreakMinutes === mins
                            ? "bg-rose-500 text-white shadow-sm"
                            : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-xs font-semibold">Pausa Lunga</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[15, 20, 30].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() =>
                          updatePomodoroPrefs({ longBreakMinutes: mins })
                        }
                        className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                          pomodoroPrefs.longBreakMinutes === mins
                            ? "bg-rose-500 text-white shadow-sm"
                            : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Segnale sonoro al termine del ciclo
                  </div>
                  <div className="text-[11px] opacity-60">
                    Riproduce un avviso acustico quando scade il timer.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updatePomodoroPrefs({
                      soundEnabled: !pomodoroPrefs.soundEnabled,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={pomodoroPrefs.soundEnabled} />
                </button>
              </div>
            </section>
          </div>
        )}

        {/* 12. WIDGET: RETE & VELOCITÀ LIVE */}
        {activeSection === "network" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Rete & Velocità Live</h1>
                <p className="text-xs opacity-65">
                  Configura il server di destinazione per il controllo Ping e la visualizzazione dei totali di sessione.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("network")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold">
                    Server destinazione Ping
                  </label>
                  <span className="text-[11px] font-mono opacity-60">
                    {network?.pingTarget ?? networkPrefs.pingHost}
                  </span>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!pingHostDraft.trim()) return;
                    updateNetworkPrefs({ pingHost: pingHostDraft.trim() });
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={pingHostDraft}
                    onChange={(e) => setPingHostDraft(e.target.value)}
                    placeholder="Es. 1.1.1.1 oppure 8.8.8.8"
                    className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-950"
                  />
                  <button
                    type="submit"
                    className="shrink-0 rounded-xl bg-blue-500 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-400 cursor-pointer"
                  >
                    Salva
                  </button>
                </form>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra totali traffico sessione nella tendina
                  </div>
                  <div className="text-[11px] opacity-60">
                    {network
                      ? `Attuale: ↓${formatBytesTotal(
                          network.sessionDownloadBytes
                        )} · ↑${formatBytesTotal(network.sessionUploadBytes)}`
                      : "Contatore cumulativo dall'avvio"}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={resetNetworkSession}
                    className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold opacity-80 hover:opacity-100 dark:border-zinc-700 cursor-pointer"
                  >
                    Azzera
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateNetworkPrefs({
                        showSessionTotals: !networkPrefs.showSessionTotals,
                      })
                    }
                    className="cursor-pointer"
                  >
                    <ToggleSwitch checked={networkPrefs.showSessionTotals} />
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* 13. WIDGET: BATTERIA & PROFILO ENERGETICO */}
        {activeSection === "battery" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">
                  Batteria & Profilo Energetico
                </h1>
                <p className="text-xs opacity-65">
                  Controlla lo stato della batteria e passa rapidamente tra i piani di alimentazione di Windows.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("battery")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-lime-500/30 bg-lime-500/10 p-3">
                  <div className="text-[10px] font-bold uppercase text-lime-700 dark:text-lime-300">
                    Stato Alimentazione
                  </div>
                  <div className="mt-1 text-lg font-bold tabular-nums">
                    {battery
                      ? battery.hasBattery
                        ? `${battery.percent}% ${
                            battery.isCharging ? "⚡" : ""
                          }`
                        : "Alimentazione CA"
                      : "--"}
                  </div>
                  <div className="text-[11px] opacity-70">
                    {battery
                      ? battery.hasBattery
                        ? battery.isCharging
                          ? "In carica"
                          : battery.isPluggedIn
                          ? "Collegato alla rete"
                          : "Uso a batteria"
                        : "PC Desktop senza batteria"
                      : "Lettura..."}
                  </div>
                </div>

                <div className="rounded-xl border border-lime-500/30 bg-lime-500/10 p-3">
                  <div className="text-[10px] font-bold uppercase text-lime-700 dark:text-lime-300">
                    Piano Attivo Windows
                  </div>
                  <div className="mt-1 text-base font-bold">
                    {battery ? battery.powerProfileLabel : "Bilanciato"}
                  </div>
                  <div className="text-[11px] opacity-70">
                    {battery?.batterySaverActive
                      ? "Risparmio batteria attivo"
                      : "Gestione energetica standard"}
                  </div>
                </div>
              </div>

              <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="mb-2 text-xs font-semibold">
                  Seleziona Profilo Energetico
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "power-saver", label: "Risparmio energia" },
                      { id: "balanced", label: "Bilanciato" },
                      { id: "high-performance", label: "Prestazioni elevate" },
                    ] as { id: PowerProfileId; label: string }[]
                  ).map((plan) => {
                    const active = battery?.powerProfile === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => selectPowerProfile(plan.id)}
                        className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? "bg-lime-600 text-white shadow-sm dark:bg-lime-500 dark:text-zinc-950"
                            : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                        }`}
                      >
                        {plan.label}
                      </button>
                    );
                  })}
                </div>
                {profileError && (
                  <div className="mt-2 text-xs text-rose-500">
                    {profileError}
                  </div>
                )}
              </div>

              <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold">Luminosità Monitor</span>
                  <span className="font-bold tabular-nums text-amber-600 dark:text-amber-400">
                    {battery?.brightnessPercent !== null &&
                    battery?.brightnessPercent !== undefined
                      ? `${battery.brightnessPercent}%`
                      : "Auto"}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={battery?.brightnessPercent ?? 70}
                  onChange={(e) => setBrightnessPercent(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-amber-500"
                />
                {brightnessError && (
                  <div className="mt-1 text-xs text-rose-500">
                    {brightnessError}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* 13B. WIDGET: CONTATTI (GOOGLE CONTACTS + NOTIFICHE WHATSAPP) */}
        {activeSection === "whatsapp" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Contatti</h1>
                <p className="text-xs opacity-65">
                  Griglia preferiti da Google Contacts con ricerca e riordino tramite trascinamento a sinistra, e notifiche WhatsApp a destra.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("whatsapp")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            {/* Card Google Contacts (sezione sinistra) */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                    Rubrica Preferiti (Sezione Sinistra)
                  </h2>
                  <p className="text-[11px] opacity-60">
                    {!google.authenticated
                      ? "Accedi con il pulsante globale in alto a sinistra per sincronizzare la rubrica."
                      : googleContacts.items.length === 0
                      ? isRefreshingContacts
                        ? "Sincronizzazione rubrica in corso..."
                        : "Nessun contatto caricato nella rubrica."
                      : `${googleContacts.items.length} contatti in rubrica (${googleContacts.items.filter((c) => c.isStarred).length} preferiti).`}
                  </p>
                </div>
                {google.authenticated && (
                  <button
                    type="button"
                    onClick={() => {
                      refreshContacts();
                    }}
                    disabled={isRefreshingContacts}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                  >
                    {isRefreshingContacts ? "Aggiorno..." : "Aggiorna"}
                  </button>
                )}
              </div>

              {google.authenticated &&
                (googleContacts.contactsError ||
                  !googleContacts.hasContactsAccess) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-900 dark:text-amber-200">
                    <span className="min-w-0 flex-1 break-words">
                      {googleContacts.contactsError ||
                        "Permesso Contatti mancante: apri il pulsante account in alto a sinistra e premi Ricollega."}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingOauth(false);
                        setShowGoogleModal(true);
                      }}
                      className="shrink-0 rounded-lg bg-amber-500/25 px-2 py-1 text-[10.5px] font-bold hover:bg-amber-500/40 cursor-pointer"
                    >
                      Apri account
                    </button>
                  </div>
                )}

              <div className="grid grid-cols-1 gap-3 border-t border-zinc-200 pt-3 sm:grid-cols-2 dark:border-zinc-800">
                <div>
                  <div className="mb-1.5 text-xs font-semibold">
                    Colonne griglia preferiti
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([3, 4] as const).map((cols) => {
                      const active = contactsPrefs.gridColumns === cols;
                      return (
                        <button
                          key={cols}
                          type="button"
                          onClick={() => updateContactsPrefs({ gridColumns: cols })}
                          style={
                            active
                              ? { backgroundColor: "var(--wdi-accent)" }
                              : undefined
                          }
                          className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                            active
                              ? "text-white shadow-xs"
                              : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                          }`}
                        >
                          {cols} colonne
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-semibold">
                    Azione al clic sul contatto
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "menu" as const, label: "Azioni" },
                      { id: "whatsapp" as const, label: "WhatsApp" },
                      { id: "email" as const, label: "Email" },
                    ].map((opt) => {
                      const active = contactsPrefs.defaultClickAction === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateContactsPrefs({ defaultClickAction: opt.id })
                          }
                          style={
                            active
                              ? { backgroundColor: "var(--wdi-accent)" }
                              : undefined
                          }
                          className={`rounded-xl py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                            active
                              ? "text-white shadow-xs"
                              : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra foto profilo
                  </div>
                  <div className="text-[11px] opacity-60">
                    Disattiva per usare sempre avatar monogramma ad alto contrasto.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateContactsPrefs({ showPhotos: !contactsPrefs.showPhotos })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={contactsPrefs.showPhotos} />
                </button>
              </div>

              <div className="flex items-center justify-end border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() =>
                    updateContactsPrefs({
                      orderedFavoriteIds: [],
                      addedFavoriteIds: [],
                      removedStarredIds: [],
                    })
                  }
                  className="shrink-0 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                >
                  Ripristina ordine e preferiti
                </button>
              </div>
            </section>

            {/* Card Notifiche WhatsApp (sezione destra) */}
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Notifiche WhatsApp (Sezione Destra)
                </h2>
                <p className="text-[11px] opacity-60">
                  Intercetta le notifiche di WhatsApp Desktop e Web da Windows nella colonna destra del widget Contatti.
                </p>
              </div>
              <div>
                <div className="mb-2 text-xs font-semibold">
                  Numero di messaggi mostrati nella linguetta
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {[3, 4, 5, 8, 10].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => updateWhatsAppPrefs({ maxItems: count })}
                      className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                        whatsappPrefs.maxItems === count
                          ? "bg-emerald-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                      }`}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra anteprima testo del messaggio
                  </div>
                  <div className="text-[11px] opacity-60">
                    Disattiva per mostrare solo il mittente e nascondere il contenuto del messaggio.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateWhatsAppPrefs({
                      showPreview: !whatsappPrefs.showPreview,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={whatsappPrefs.showPreview} />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="text-[11px] opacity-70">
                  {whatsapp.unreadCount > 0
                    ? `${whatsapp.unreadCount} messaggi non letti rilevati`
                    : "Nessun messaggio non letto"}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={refreshWhatsApp}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                  >
                    Aggiorna
                  </button>
                  {whatsapp.unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllWhatsAppRead}
                      className="rounded-xl bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300 cursor-pointer"
                    >
                      Segna letti
                    </button>
                  )}
                  {whatsapp.items.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAllWhatsApp}
                      className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400 cursor-pointer"
                    >
                      Svuota
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openWhatsApp(null)}
                    className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-400 cursor-pointer"
                  >
                    Apri WhatsApp
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* 13C. WIDGET: RICERCA SPOTLIGHT */}
        {activeSection === "spotlight" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Ricerca Spotlight</h1>
                <p className="text-xs opacity-65">
                  Ricerca istantanea unificata in Appunti, Note, File Recenti, Google Drive, Calendar, WhatsApp e comandi PC.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("spotlight")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold">
                    Scorciatoia globale di apertura rapida
                  </div>
                  <div className="text-[11px] opacity-60">
                    Richiama Spotlight da qualsiasi finestra Windows (personalizzabile in Automazioni & Scorciatoie).
                  </div>
                </div>
                <kbd className="rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1 font-mono text-xs font-bold dark:border-zinc-700 dark:bg-zinc-800">
                  {settings.hotkeyBindings?.spotlight ?? "Alt+Space"}
                </kbd>
              </div>
            </section>
          </div>
        )}

        {/* 13D. WIDGET: AZIONI RAPIDE & CONNETTIVITÀ */}
        {activeSection === "quickactions" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Azioni Rapide & Connettività</h1>
                <p className="text-xs opacity-65">
                  Controlla Bluetooth, spegnimento display, blocco PC, sospensione, riavvio e svuotamento del Cestino.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("quickactions")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold">Adattatore Bluetooth</div>
                  <div className="text-[11px] opacity-60">
                    {!quickActions.bluetoothAvailable
                      ? "Nessun adattatore Bluetooth rilevato"
                      : quickActions.bluetoothEnabled
                      ? "Attivo"
                      : "Disattivato"}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!quickActions.bluetoothAvailable || quickBusyAction === "bluetooth"}
                  onClick={toggleBluetooth}
                  className="cursor-pointer disabled:opacity-40"
                >
                  <ToggleSwitch checked={quickActions.bluetoothEnabled} />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">Cestino di Windows</div>
                  <div className="text-[11px] opacity-60">
                    {quickActions.recycleBinItems === 0
                      ? "Il Cestino è vuoto"
                      : `${quickActions.recycleBinItems} elementi (${quickActions.recycleBinSizeMb.toFixed(1)} MB)`}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={quickActions.recycleBinItems === 0 || quickBusyAction === "recycle"}
                  onClick={emptyRecycleBin}
                  className="rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/25 disabled:opacity-40 dark:text-emerald-300 cursor-pointer"
                >
                  Svuota Cestino
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <span className="text-xs font-semibold">Comandi immediati</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => runSystemAction("display_off")}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                  >
                    Spegni Display
                  </button>
                  <button
                    type="button"
                    onClick={() => runSystemAction("lock")}
                    className="rounded-xl bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-500/25 dark:text-indigo-300 cursor-pointer"
                  >
                    Blocca PC
                  </button>
                </div>
              </div>

              {quickActionError && (
                <div className="text-xs text-rose-500">{quickActionError}</div>
              )}
            </section>
          </div>
        )}

        {/* 3C. SEZIONE: ABOUT & GUIDA ALL'UTILIZZO */}
        {activeSection === "about" && (
          <AboutSection
            hotkeyBindings={settings.hotkeyBindings}
            onNavigateSection={(sec) => handleSelectSection(sec as SettingsSection)}
            onOpenExternalUrl={openUrl}
          />
        )}

        {/* 14. WIDGET: MONITORAGGIO CPU/RAM */}
        {activeSection === "sysmon" && selectedPluginObj && (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold">Monitoraggio CPU/RAM</h1>
                <p className="text-xs opacity-65">
                  Configura le metriche hardware e la visualizzazione dello spazio disco nella linguetta.
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePlugin("sysmon")}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
              >
                <span>Mostra icona</span>
                <ToggleSwitch checked={selectedPluginObj.enabled} />
              </button>
            </div>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold">
                    Monitoraggio attivo della CPU
                  </div>
                  <div className="text-[11px] opacity-60">
                    Mostra il carico percentuale del processore nella linguetta.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateSysMonPrefs({
                      showCpuCompact: !sysMonPrefs.showCpuCompact,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={sysMonPrefs.showCpuCompact} />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Monitoraggio attivo della RAM
                  </div>
                  <div className="text-[11px] opacity-60">
                    Mostra la memoria RAM in uso e il grafico live nella linguetta.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateSysMonPrefs({
                      showRamCompact: !sysMonPrefs.showRamCompact,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={sysMonPrefs.showRamCompact} />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra unità disco collegate (usato / residuo)
                  </div>
                  <div className="text-[11px] opacity-60">
                    Visualizza lo spazio usato e libero per tutti i dischi fissi ed esterni collegati.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateSysMonPrefs({
                      showDiskSection: !sysMonPrefs.showDiskSection,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={sysMonPrefs.showDiskSection} />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-semibold">
                    Mostra Top 3 processi (CPU / RAM)
                  </div>
                  <div className="text-[11px] opacity-60">
                    Elenca i 3 processi con maggior consumo di CPU o RAM con chiusura rapida.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateSysMonPrefs({
                      showTopProcesses: !sysMonPrefs.showTopProcesses,
                    })
                  }
                  className="cursor-pointer"
                >
                  <ToggleSwitch checked={sysMonPrefs.showTopProcesses} />
                </button>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Modale centralizzato di gestione account / credenziali Google */}
      {showGoogleModal && (
        <div
          onClick={() => setShowGoogleModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {google.authenticated ? (
                  google.pictureUrl && !profileImgFailed ? (
                    <img
                      src={google.pictureUrl}
                      alt={google.displayName ?? google.email ?? "Profilo Google"}
                      referrerPolicy="no-referrer"
                      onError={() => setProfileImgFailed(true)}
                      className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-emerald-500/30"
                    />
                  ) : (
                    <span
                      style={{ backgroundColor: "var(--wdi-accent)" }}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-bold text-white"
                    >
                      {(
                        google.displayName?.trim()[0] ||
                        google.email?.trim()[0] ||
                        "G"
                      ).toUpperCase()}
                    </span>
                  )
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800">
                    <GoogleBrandIcon className="h-6 w-6" />
                  </div>
                )}

                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold">
                    {google.authenticated
                      ? google.displayName || "Account Google"
                      : "Accesso servizi Google"}
                  </h2>
                  <p className="truncate text-[11px] opacity-65">
                    {google.authenticated
                      ? google.email || "Accesso eseguito"
                      : "Condiviso per Calendar, Drive e Contatti"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGoogleModal(false)}
                aria-label="Chiudi"
                className="rounded-lg px-2 py-1 text-sm font-bold opacity-60 transition hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10 cursor-pointer"
              >
                ×
              </button>
            </div>

            {/* Riepilogo sempre visibile di Progetto Google Cloud e Sorgente del Client ID */}
            {(() => {
              const hasProjectMismatch =
                google.authenticated &&
                Boolean(google.tokenProjectNumber) &&
                Boolean(google.configuredProjectNumber) &&
                google.tokenProjectNumber !== google.configuredProjectNumber;

              return (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/90 p-3 text-[11px] space-y-1.5 dark:border-zinc-800 dark:bg-zinc-950/70">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold opacity-70">Progetto Google</span>
                    <span className="font-mono font-bold tabular-nums">
                      {google.hasClientCredentials
                        ? google.configuredProjectNumber ?? "Non rilevato"
                        : "Non configurato"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold opacity-70">Sorgente Client ID</span>
                    <span
                      className={`max-w-[230px] truncate rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                        google.credentialsSource === "local_file"
                          ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                          : google.hasClientCredentials
                          ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                          : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      }`}
                      title={google.credentialsSourceLabel ?? "Nessuna credenziale"}
                    >
                      {google.credentialsSourceLabel ?? "Nessuna credenziale"}
                    </span>
                  </div>

                  {google.configuredClientIdPreview && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold opacity-70">Client ID</span>
                      <span className="font-mono text-[10.5px] opacity-85">
                        {google.configuredClientIdPreview}
                      </span>
                    </div>
                  )}

                  {google.authenticated && (
                    <div className="flex items-center justify-between gap-2 border-t border-zinc-200/80 pt-1.5 dark:border-zinc-800">
                      <span className="font-semibold opacity-70">Progetto token</span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          hasProjectMismatch
                            ? "text-rose-600 dark:text-rose-400"
                            : "opacity-90"
                        }`}
                      >
                        {google.tokenProjectNumber ?? "Legacy (non registrato)"}
                      </span>
                    </div>
                  )}

                  {google.hasLocalOverride && (
                    <div className="flex items-center justify-end border-t border-zinc-200/80 pt-1.5 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => {
                          resetLocalCredentials();
                          setEditingOauth(false);
                        }}
                        className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-800 transition hover:bg-amber-500/20 dark:text-amber-300 cursor-pointer"
                      >
                        Rimuovi file locale
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {google.lastError && (
              <div className="break-words rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] text-rose-600 dark:text-rose-300">
                {google.lastError}
              </div>
            )}

            {google.authenticated && googleContacts.contactsError && (
              <div className="break-words rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-300">
                {googleContacts.contactsError}
              </div>
            )}

            {google.authenticated && (
              <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    refreshGoogle();
                    refreshContacts();
                  }}
                  style={{ backgroundColor: "var(--wdi-accent-soft)", color: "var(--wdi-accent)" }}
                  className="rounded-xl px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 cursor-pointer"
                >
                  {isGoogleSyncing || isRefreshingContacts
                    ? "Sincronizzo..."
                    : "Sincronizza tutto"}
                </button>
                <button
                  type="button"
                  disabled={google.authInProgress}
                  onClick={() => {
                    connectGoogle();
                  }}
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                >
                  Ricollega
                </button>
                <button
                  type="button"
                  onClick={() => {
                    disconnectGoogle();
                    setShowGoogleModal(false);
                  }}
                  className="ml-auto rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-600 cursor-pointer"
                >
                  Disconnetti
                </button>
              </div>
            )}

            {!google.authenticated && google.hasClientCredentials && !editingOauth && (
              <div className="flex items-center justify-end border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <button
                  type="button"
                  disabled={google.authInProgress}
                  onClick={() => {
                    connectGoogle();
                    setShowGoogleModal(false);
                  }}
                  style={{ backgroundColor: "var(--wdi-accent)" }}
                  className="shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  Accedi ora
                </button>
              </div>
            )}

            {!google.hasClientCredentials || editingOauth ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!oauthClientId.trim()) return;
                  saveCredentialsAndConnect(
                    oauthClientId.trim(),
                    oauthClientSecret.trim()
                  );
                  setEditingOauth(false);
                  setShowGoogleModal(false);
                }}
                className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950"
              >
                <div className="text-[11px] font-semibold">
                  Credenziali OAuth2 (App desktop Google Cloud)
                </div>
                <p className="text-[10.5px] opacity-60">
                  Abilita Google Calendar API, Google Drive API e People API nel progetto Google Cloud.
                </p>
                <input
                  type="text"
                  value={oauthClientId}
                  onChange={(e) => setOauthClientId(e.target.value)}
                  placeholder="Client ID (...apps.googleusercontent.com)"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-900"
                />
                <input
                  type="password"
                  value={oauthClientSecret}
                  onChange={(e) => setOauthClientSecret(e.target.value)}
                  placeholder="Client Secret (GOCSPX-...)"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-900"
                />
                <div className="flex justify-end gap-2">
                  {google.hasClientCredentials && (
                    <button
                      type="button"
                      onClick={() => setEditingOauth(false)}
                      className="rounded-lg px-2.5 py-1 text-xs opacity-70 hover:opacity-100 cursor-pointer"
                    >
                      Annulla
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={!oauthClientId.trim()}
                    style={{ backgroundColor: "var(--wdi-accent)" }}
                    className="rounded-lg px-3 py-1 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40 cursor-pointer"
                  >
                    Salva e accedi
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setEditingOauth(true)}
                className="text-[11px] font-semibold opacity-70 hover:opacity-100 hover:underline cursor-pointer"
              >
                Modifica Client ID / Secret OAuth2
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
