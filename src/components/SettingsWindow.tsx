import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { listen } from "@tauri-apps/api/event";
import {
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
  HotkeyBindings,
  LiveActivityPreferences,
  MediaPreferences,
  NetworkPreferences,
  NotesPreferences,
  PluginConfig,
  PluginId,
  PomodoroPreferences,
  QuickActionsPreferences,
  RecentFilesPreferences,
  ScreenshotPreferences,
  SysMonPreferences,
  TranslatorConfigStatus,
  TranslatorPreferences,
  VolumePreferences,
  WeatherPreferences,
  WhatsAppPreferences,
} from "../types/plugins";
import {
  BAR_BEHAVIOR_PREFS_KEY,
  BATTERY_PREFS_KEY,
  CALENDAR_PREFS_KEY,
  CLIPBOARD_PREFS_KEY,
  COMPACT_INDICATORS_PREFS_KEY,
  CONTACTS_PREFS_KEY,
  DASHBOARD_PREFS_KEY,
  DEFAULT_BAR_BEHAVIOR_PREFS,
  DEFAULT_BATTERY_PREFS,
  DEFAULT_CALENDAR_PREFS,
  DEFAULT_CLIPBOARD_PREFS,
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
  DEFAULT_PLUGINS,
  DEFAULT_POMODORO_PREFS,
  DEFAULT_QUICKACTIONS_PREFS,
  DEFAULT_RECENT_FILES_PREFS,
  DEFAULT_SCREENSHOT_PREFS,
  DEFAULT_SYSMON_PREFS,
  DEFAULT_TRANSLATOR_PREFS,
  DEFAULT_VOLUME_PREFS,
  DEFAULT_WEATHER_PREFS,
  DEFAULT_WHATSAPP_PREFS,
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
} from "../utils/preferences";
import { useWindowsTheme } from "../hooks/useWindowsTheme";
import { useSmtcMedia } from "../hooks/useSmtcMedia";
import { useVolume } from "../hooks/useVolume";
import { useWeather } from "../hooks/useWeather";
import { useWhatsApp } from "../hooks/useWhatsApp";
import { useGoogleWorkspace } from "../hooks/useGoogleWorkspace";
import { useGoogleContacts } from "../hooks/useGoogleContacts";
import { useRecentFiles } from "../hooks/useRecentFiles";
import { useDropShelf } from "../hooks/useDropShelf";
import { useSystemSettings } from "../hooks/useSystemSettings";
import { useQuickActions } from "../hooks/useQuickActions";
import { useMeetings } from "../hooks/useMeetings";
import { useScreenshots } from "../hooks/useScreenshots";
import { useClipboard } from "../hooks/useClipboard";
import { useNetwork } from "../hooks/useNetwork";
import { useNotes } from "../hooks/useNotes";
import { AboutSection } from "./AboutSection";
import { AppBrandIcon } from "./AppBrandIcon";
import { GuideSection } from "./GuideSection";
import {
  GoogleBrandIcon,
  SettingsSection,
  SidebarStaticPluginIcon,
  SystemSectionId,
  ToggleSwitch,
  WIDGET_GROUPS,
} from "./settings/shared";
import type { SettingsSectionsContext } from "./settings/context";
import { BarSettingsSection } from "./settings/BarSettingsSection";
import { PillsSettingsSection } from "./settings/PillsSettingsSection";
import { AppearanceSettingsSection } from "./settings/AppearanceSettingsSection";
import { AutomationSettingsSection } from "./settings/AutomationSettingsSection";
import { SystemSettingsSection } from "./settings/SystemSettingsSection";
import { MediaProductivitySettings } from "./settings/MediaProductivitySettings";
import { RadioSettingsSection } from "./settings/RadioSettingsSection";
import { UtilitiesSystemSettings } from "./settings/UtilitiesSystemSettings";
import { TelemetrySettingsSection } from "./settings/TelemetrySettingsSection";
import { GoogleAccountModal } from "./settings/GoogleAccountModal";

function resolveInitialSettingsSection(): SettingsSection {
  try {
    const sec = new URLSearchParams(window.location.search).get("section");
    if (sec === "general") return "bar";
    if (sec === "drive:google") return "drive";
    if (sec === "dropshelf") return "clipboard";
    if (sec === "pomodoro") return "notes";
    if (sec === "network" || sec === "battery") return "sysmon";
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
  const [barBehaviorPrefs, setBarBehaviorPrefs] = useState<BarBehaviorPreferences>(() =>
    loadSavedJson(BAR_BEHAVIOR_PREFS_KEY, DEFAULT_BAR_BEHAVIOR_PREFS)
  );
  const [dashboardPrefs, setDashboardPrefs] = useState<DashboardPreferences>(() =>
    loadSavedJson(DASHBOARD_PREFS_KEY, DEFAULT_DASHBOARD_PREFS)
  );
  const [quickActionsPrefs, setQuickActionsPrefs] = useState<QuickActionsPreferences>(() =>
    loadSavedJson(QUICKACTIONS_PREFS_KEY, DEFAULT_QUICKACTIONS_PREFS)
  );
  const [translatorPrefs, setTranslatorPrefs] = useState<TranslatorPreferences>(() =>
    loadSavedJson(TRANSLATOR_PREFS_KEY, DEFAULT_TRANSLATOR_PREFS)
  );
  const [translatorConfig, setTranslatorConfig] =
    useState<TranslatorConfigStatus | null>(null);
  const [batteryPrefs, setBatteryPrefs] = useState<BatteryPreferences>(() =>
    loadSavedJson(BATTERY_PREFS_KEY, DEFAULT_BATTERY_PREFS)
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

  const { detectedApps, refreshDetectedApps, toggleAppAllowed } =
    useSmtcMedia({ positionTickMs: 0, skipLyrics: true });
  const { network, setPingTarget, resetSession: resetNetworkSession } =
    useNetwork(networkPrefs.pingHost);
  const {
    notes,
    addItem: addNoteItem,
    toggleDone: toggleNoteDone,
    togglePin: toggleNotePin,
    deleteItem: deleteNoteItem,
    clearCompleted: clearCompletedNotes,
  } = useNotes();
  const { volume, setVolumePercent, toggleMute } = useVolume();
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
    syncCalendarFilter,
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
    openRecentFolder,
  } = useRecentFiles();
  const {
    screenshots,
    folderError,
    refreshScreenshots,
    setCustomFolder,
    captureNow,
    openFolder: openScreenshotsFolder,
  } = useScreenshots();
  const {
    clipboard,
    setTracking: setClipboardTracking,
    setSaveImages: setClipboardSaveImages,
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
    toggleWifi,
    toggleAirplaneMode,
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
        refreshGoogle();
      } else if (rawTarget === "general") {
        setActiveSection("bar");
      } else if (rawTarget === "dropshelf") {
        setActiveSection("clipboard");
      } else if (rawTarget === "pomodoro") {
        setActiveSection("notes");
      } else if (rawTarget === "network" || rawTarget === "battery") {
        setActiveSection("sysmon");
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
      setBarBehaviorPrefs(loadSavedJson(BAR_BEHAVIOR_PREFS_KEY, DEFAULT_BAR_BEHAVIOR_PREFS));
      setDashboardPrefs(loadSavedJson(DASHBOARD_PREFS_KEY, DEFAULT_DASHBOARD_PREFS));
      setQuickActionsPrefs(loadSavedJson(QUICKACTIONS_PREFS_KEY, DEFAULT_QUICKACTIONS_PREFS));
      setBatteryPrefs(loadSavedJson(BATTERY_PREFS_KEY, DEFAULT_BATTERY_PREFS));
      setTranslatorPrefs(loadSavedJson(TRANSLATOR_PREFS_KEY, DEFAULT_TRANSLATOR_PREFS));
      setMediaPrefs(loadSavedJson(MEDIA_PREFS_KEY, DEFAULT_MEDIA_PREFS));
      setDropShelfPrefs(loadSavedJson(DROPSHELF_PREFS_KEY, DEFAULT_DROPSHELF_PREFS));
      setFileToolsPrefs(loadSavedJson(FILETOOLS_PREFS_KEY, DEFAULT_FILETOOLS_PREFS));
    }).then((fn) => {
      unlistenPrefs = fn;
    });

    invoke<TranslatorConfigStatus>("get_translator_config_status")
      .then(setTranslatorConfig)
      .catch(() => {});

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
    if (sec === "translator") {
      invoke<TranslatorConfigStatus>("get_translator_config_status")
        .then(setTranslatorConfig)
        .catch(() => {});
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

  const updateMediaPrefs = (patch: Partial<MediaPreferences>) => {
    setMediaPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(MEDIA_PREFS_KEY, next);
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

  const toggleSingleCalendar = (calendarId: string) => {
    const allCals = google.calendars ?? [];
    if (allCals.length === 0) return;
    const defaultIds = allCals
      .filter((c) => c.selected || c.primary)
      .map((c) => (c.primary ? "primary" : c.id));
    const currentSet = new Set(
      google.enabledCalendarIds === null || google.enabledCalendarIds === undefined
        ? defaultIds.length > 0
          ? defaultIds
          : [allCals[0].primary ? "primary" : allCals[0].id]
        : google.enabledCalendarIds
    );
    if (currentSet.has(calendarId)) {
      if (currentSet.size <= 1) return;
      currentSet.delete(calendarId);
    } else {
      currentSet.add(calendarId);
    }
    const nextIds = Array.from(currentSet);
    syncCalendarFilter(nextIds);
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

  const handleExportBackup = async () => {
    try {
      let appVersion = "0.77.2";
      try {
        const runtimeVer = await getVersion();
        if (runtimeVer && runtimeVer.trim()) {
          appVersion = runtimeVer.trim();
        }
      } catch {
        // Fallback alla versione del build corrente
      }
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
        version: appVersion,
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
        !parsed.localStorage ||
        typeof parsed.localStorage !== "object" ||
        Array.isArray(parsed.localStorage)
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
      const importedWeather = loadSavedJson(
        WEATHER_PREFS_KEY,
        DEFAULT_WEATHER_PREFS
      );
      setWeatherPrefs(importedWeather);
      setCityDraft(importedWeather.city);
      setCity(importedWeather.city.trim() || null);
      setCalendarPrefs(loadSavedJson(CALENDAR_PREFS_KEY, DEFAULT_CALENDAR_PREFS));
      setMediaPrefs(loadSavedJson(MEDIA_PREFS_KEY, DEFAULT_MEDIA_PREFS));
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
      setDropShelfPrefs(
        loadSavedJson(DROPSHELF_PREFS_KEY, DEFAULT_DROPSHELF_PREFS)
      );
      setFileToolsPrefs(
        loadSavedJson(FILETOOLS_PREFS_KEY, DEFAULT_FILETOOLS_PREFS)
      );
      setScreenshotPrefs(
        loadSavedJson(SCREENSHOT_PREFS_KEY, DEFAULT_SCREENSHOT_PREFS)
      );
      setClipboardPrefs(
        loadSavedJson(CLIPBOARD_PREFS_KEY, DEFAULT_CLIPBOARD_PREFS)
      );
      const importedNetwork = loadSavedJson(
        NETWORK_PREFS_KEY,
        DEFAULT_NETWORK_PREFS
      );
      setNetworkPrefs(importedNetwork);
      setPingHostDraft(importedNetwork.pingHost);
      if (importedNetwork.pingHost.trim()) {
        setPingTarget(importedNetwork.pingHost.trim());
      }
      const importedNotes = loadSavedJson(NOTES_PREFS_KEY, DEFAULT_NOTES_PREFS);
      setNotesPrefs(importedNotes);
      setNewNoteIsTodo(importedNotes.defaultIsTodo);
      setSysMonPrefs(loadSavedJson(SYSMON_PREFS_KEY, DEFAULT_SYSMON_PREFS));
      setVolumePrefs(loadSavedJson(VOLUME_PREFS_KEY, DEFAULT_VOLUME_PREFS));
      setPomodoroPrefs(loadSavedJson(POMODORO_PREFS_KEY, DEFAULT_POMODORO_PREFS));
      setWhatsappPrefs(loadSavedJson(WHATSAPP_PREFS_KEY, DEFAULT_WHATSAPP_PREFS));
      setContactsPrefs(loadSavedJson(CONTACTS_PREFS_KEY, DEFAULT_CONTACTS_PREFS));
      setBarBehaviorPrefs(loadSavedJson(BAR_BEHAVIOR_PREFS_KEY, DEFAULT_BAR_BEHAVIOR_PREFS));
      setDashboardPrefs(loadSavedJson(DASHBOARD_PREFS_KEY, DEFAULT_DASHBOARD_PREFS));
      setQuickActionsPrefs(loadSavedJson(QUICKACTIONS_PREFS_KEY, DEFAULT_QUICKACTIONS_PREFS));
      setBatteryPrefs(loadSavedJson(BATTERY_PREFS_KEY, DEFAULT_BATTERY_PREFS));
      setCompactPrefs(
        loadSavedJson(
          COMPACT_INDICATORS_PREFS_KEY,
          DEFAULT_COMPACT_INDICATORS_PREFS
        )
      );
      setTranslatorPrefs(loadSavedJson(TRANSLATOR_PREFS_KEY, DEFAULT_TRANSLATOR_PREFS));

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

  const updateBarBehaviorPrefs = (patch: Partial<BarBehaviorPreferences>) => {
    setBarBehaviorPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(BAR_BEHAVIOR_PREFS_KEY, next);
      return next;
    });
  };

  const updateDashboardPrefs = (patch: Partial<DashboardPreferences>) => {
    setDashboardPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(DASHBOARD_PREFS_KEY, next);
      return next;
    });
  };

  const updateQuickActionsPrefs = (patch: Partial<QuickActionsPreferences>) => {
    setQuickActionsPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(QUICKACTIONS_PREFS_KEY, next);
      return next;
    });
  };

  const updateTranslatorPrefs = (patch: Partial<TranslatorPreferences>) => {
    setTranslatorPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(TRANSLATOR_PREFS_KEY, next);
      return next;
    });
  };

  const updateBatteryPrefs = (patch: Partial<BatteryPreferences>) => {
    setBatteryPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefJson(BATTERY_PREFS_KEY, next);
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
    sec === "pills" ||
    sec === "radio" ||
    sec === "appearance" ||
    sec === "automation" ||
    sec === "system" ||
    sec === "about" ||
    sec === "guide";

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

  const sectionsCtx: SettingsSectionsContext = {
    activeSection,
    selectedPluginObj,
    plugins,
    activeWidgetsCount,
    togglePlugin,
    enableAllPlugins,
    resetPluginOrder,
    draggingTileId,
    tileRefs,
    tileDragSessionRef,
    settings,
    selectMonitor,
    setHideInFullscreen,
    setAutostart,
    setStartInUltraCompact,
    setGlobalHotkeys,
    updateHotkeyBindings,
    recordingHotkey,
    setRecordingHotkey,
    handleCaptureHotkey,
    backupStatus,
    handleExportBackup,
    handleImportBackup,
    barBehaviorPrefs,
    updateBarBehaviorPrefs,
    compactPrefs,
    updateCompactPrefs,
    appearance,
    updateAppearance,
    effectiveTheme,
    osTheme,
    previewExpanded,
    setPreviewExpanded,
    liveActivityPrefs,
    updateLiveActivityPrefs,
    mediaPrefs,
    updateMediaPrefs,
    detectedApps,
    refreshDetectedApps,
    toggleAppAllowed,
    volume,
    volumePrefs,
    updateVolumePrefs,
    setVolumePercent,
    toggleMute,
    meetings,
    toggleMicMute,
    launchMeetingPlatform,
    calendarPrefs,
    updateCalendarPrefs,
    toggleSingleCalendar,
    drivePrefs,
    updateDrivePrefs,
    recentFiles,
    recentFilesPrefs,
    updateRecentFilesPrefs,
    isRefreshingRecentFiles,
    refreshRecentFiles,
    openRecentFolder,
    filesSubmenu,
    setFilesSubmenu,
    toggleSingleSharedDrive,
    fileToolsPrefs,
    updateFileToolsPrefs,
    screenshots,
    screenshotPrefs,
    updateScreenshotPrefs,
    folderError,
    folderDraft,
    setFolderDraft,
    setCustomFolder,
    captureNow,
    openScreenshotsFolder,
    clipboard,
    clipboardPrefs,
    updateClipboardPrefs,
    setClipboardTracking,
    setClipboardSaveImages,
    setClipboardMaxItems,
    dropShelf,
    dropShelfPrefs,
    updateDropShelfPrefs,
    clearDropShelf,
    notes,
    notesPrefs,
    updateNotesPrefs,
    newNoteDraft,
    setNewNoteDraft,
    newNoteIsTodo,
    setNewNoteIsTodo,
    addNoteItem,
    toggleNoteDone,
    toggleNotePin,
    deleteNoteItem,
    clearCompletedNotes,
    pomodoroPrefs,
    updatePomodoroPrefs,
    weather,
    weatherPrefs,
    updateWeatherPrefs,
    cityDraft,
    setCityDraft,
    refreshWeather,
    google,
    googleContacts,
    isGoogleSyncing,
    isRefreshingContacts,
    refreshGoogle,
    refreshContacts,
    connectGoogle,
    disconnectGoogle,
    resetLocalCredentials,
    saveCredentialsAndConnect,
    openUrl,
    showGoogleModal,
    setShowGoogleModal,
    profileImgFailed,
    setProfileImgFailed,
    oauthClientId,
    setOauthClientId,
    oauthClientSecret,
    setOauthClientSecret,
    editingOauth,
    setEditingOauth,
    whatsapp,
    whatsappPrefs,
    updateWhatsAppPrefs,
    refreshWhatsApp,
    markAllWhatsAppRead,
    clearAllWhatsApp,
    openWhatsApp,
    contactsPrefs,
    updateContactsPrefs,
    quickActions,
    quickActionsPrefs,
    updateQuickActionsPrefs,
    quickActionError,
    quickBusyAction,
    toggleBluetooth,
    toggleWifi,
    toggleAirplaneMode,
    emptyRecycleBin,
    runSystemAction,
    sysMonPrefs,
    updateSysMonPrefs,
    network,
    networkPrefs,
    updateNetworkPrefs,
    pingHostDraft,
    setPingHostDraft,
    resetNetworkSession,
    batteryPrefs,
    updateBatteryPrefs,
    dashboardPrefs,
    updateDashboardPrefs,
    translatorPrefs,
    updateTranslatorPrefs,
    translatorConfig,
    setTranslatorConfig,
    handleSelectSection,
  };

  return (
    <div className="wdi-settings-root flex h-screen w-screen overflow-hidden text-zinc-900 dark:text-zinc-100">
      {/* MENU LATERALE SINISTRO RIORGANIZZATO PER CATEGORIE LOGICHE (ICONE STATICHE E MONOCROMATICHE) */}
      <aside className="wdi-settings-sidebar flex w-56 shrink-0 flex-col justify-between border-r p-3 md:w-64">
        <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
          {/* Intestazione App */}
          <div className="mb-2.5 flex items-center gap-2.5 px-2 pt-1">
            <AppBrandIcon className="h-8 w-8 shrink-0" />
            <div>
              <div className="text-xs font-bold leading-tight">Dynamic Island</div>
              <div className="text-[11px] opacity-60">Impostazioni</div>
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
                  <span className="wdi-accent-spinner h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-zinc-400" />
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

          {/* GRUPPO 1: SISTEMA */}
          <div className="px-2 pb-1 text-[10px] font-bold tracking-wider uppercase opacity-50">
            Sistema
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
              "pills",
              "Pillole Ultra-compatta",
              <svg
                className="h-4 w-4 shrink-0 text-current"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <rect x="2" y="7" width="20" height="10" rx="5" />
                <circle cx="8" cy="12" r="1.5" fill="currentColor" />
                <circle cx="13" cy="12" r="1.5" fill="currentColor" />
                <path strokeLinecap="round" d="M17 12h1.5" />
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
              "guide",
              "Guida",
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
                  d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5V5.5A2.5 2.5 0 0 1 6.5 3H20v14H6.5A2.5 2.5 0 0 0 4 19.5z"
                />
              </svg>
            )}

            {renderSidebarSystemItem(
              "about",
              "About",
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
                    <React.Fragment key={plugin.id}>
                      <div
                        className={`relative flex w-full items-center gap-1 rounded-xl pr-2 transition-colors ${
                          isSelected
                            ? "bg-white text-zinc-950 shadow-sm ring-1 ring-black/10 dark:bg-zinc-800 dark:text-white dark:ring-white/15"
                            : plugin.enabled
                            ? "text-zinc-600 hover:bg-black/5 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-zinc-100"
                            : "text-zinc-500/65 hover:bg-black/5 hover:text-zinc-800 dark:text-zinc-500 dark:hover:bg-white/5 dark:hover:text-zinc-200"
                        }`}
                      >
                        {isSelected && (
                          <span
                            style={{ backgroundColor: "var(--wdi-accent)" }}
                            className="pointer-events-none absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => handleSelectSection(plugin.id)}
                          className={`flex min-w-0 flex-1 items-center gap-2.5 py-1.5 pl-3 pr-1 text-left text-xs cursor-pointer ${
                            isSelected ? "font-semibold" : "font-medium"
                          } ${plugin.enabled ? "" : "opacity-65"}`}
                        >
                          <SidebarStaticPluginIcon id={plugin.id} />
                          <span className="min-w-0 flex-1 truncate">
                            {plugin.label}
                          </span>
                        </button>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={plugin.enabled}
                          aria-label={`Attiva o disattiva ${plugin.label}`}
                          title={
                            plugin.enabled
                              ? `Disattiva ${plugin.label}`
                              : `Attiva ${plugin.label}`
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            togglePlugin(plugin.id);
                          }}
                          className="shrink-0 rounded-full p-0.5 cursor-pointer"
                        >
                          <ToggleSwitch size="sm" checked={plugin.enabled} />
                        </button>
                      </div>

                      {group.title === "Multimedia & Audio" &&
                        plugin.id === "media" &&
                        renderSidebarSystemItem(
                          "radio",
                          "Web Radio",
                          <svg
                            className="h-4 w-4 shrink-0 text-current"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.75"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5M19.1 4.9c3.9 3.9 3.9 10.3 0 14.2M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"
                            />
                            <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
                          </svg>
                        )}
                    </React.Fragment>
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

      <main className="wdi-settings-main flex-1 overflow-y-auto p-4 md:p-6 lg:p-7">
        <BarSettingsSection ctx={sectionsCtx} />
        <PillsSettingsSection ctx={sectionsCtx} />
        <AppearanceSettingsSection ctx={sectionsCtx} />
        <AutomationSettingsSection ctx={sectionsCtx} />
        <SystemSettingsSection ctx={sectionsCtx} />
        <RadioSettingsSection ctx={sectionsCtx} />
        {selectedPluginObj && !selectedPluginObj.enabled ? (
          <div className="flex h-full min-h-60 w-full flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300/80 bg-white/60 p-8 text-center dark:border-zinc-700/80 dark:bg-zinc-900/50">
            <SidebarStaticPluginIcon
              id={selectedPluginObj.id}
              className="mb-3 h-7 w-7 opacity-45"
            />
            <h2 className="text-sm font-bold opacity-80">
              {selectedPluginObj.label} disattivato
            </h2>
            <p className="mt-1 max-w-sm text-xs opacity-60">
              Attiva la levetta accanto a{" "}
              <span className="font-semibold">{selectedPluginObj.label}</span>{" "}
              nella barra laterale per mostrare l'icona e accedere alle impostazioni.
            </p>
          </div>
        ) : (
          <>
            <MediaProductivitySettings ctx={sectionsCtx} />
            <UtilitiesSystemSettings ctx={sectionsCtx} />
            <TelemetrySettingsSection ctx={sectionsCtx} />
          </>
        )}
        {activeSection === "guide" && (
          <GuideSection
            hotkeyBindings={settings.hotkeyBindings}
            onNavigateSection={(sec) => handleSelectSection(sec as SettingsSection)}
          />
        )}
        {activeSection === "about" && (
          <AboutSection
            onNavigateSection={(sec) => handleSelectSection(sec as SettingsSection)}
            onOpenExternalUrl={(url) => openUrl(url)}
          />
        )}
      </main>

      <GoogleAccountModal ctx={sectionsCtx} />
    </div>
  );
};
