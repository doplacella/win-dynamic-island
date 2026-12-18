import { emit } from "@tauri-apps/api/event";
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
  RecentFilesPreferences,
  ScreenshotPreferences,
  SysMonPreferences,
  VolumePreferences,
  WeatherPreferences,
  WhatsAppPreferences,
} from "../types/plugins";

export const DEFAULT_PLUGINS: PluginConfig[] = [
  { id: "spotlight", label: "Ricerca Spotlight", enabled: true },
  { id: "media", label: "Media Control (SMTC)", enabled: true },
  { id: "volume", label: "Controlli Volume", enabled: true },
  { id: "meetings", label: "Riunioni & Privacy", enabled: true },
  { id: "calendar", label: "Google Calendar", enabled: true },
  { id: "drive", label: "File Recenti & Drive", enabled: true },
  { id: "dropshelf", label: "Area di Appoggio File", enabled: true },
  { id: "filetools", label: "Strumenti File", enabled: true },
  { id: "whatsapp", label: "Contatti", enabled: true },
  { id: "screenshot", label: "Screenshot", enabled: true },
  { id: "clipboard", label: "Cronologia Appunti", enabled: true },
  { id: "notes", label: "Note Rapide / To-Do", enabled: true },
  { id: "weather", label: "Meteo Locale", enabled: true },
  { id: "pomodoro", label: "Timer Pomodoro", enabled: true },
  { id: "network", label: "Rete & Velocità Live", enabled: true },
  { id: "battery", label: "Batteria & Profilo Energetico", enabled: true },
  { id: "quickactions", label: "Azioni Rapide & Connettività", enabled: true },
  { id: "sysmon", label: "Monitoraggio CPU/RAM", enabled: true },
];

export const PLUGIN_STORAGE_KEY = "wdi_plugins_config_v1";
export const COMPACT_INDICATORS_PREFS_KEY = "wdi_compact_indicators_prefs";
export const APPEARANCE_PREFS_KEY = "wdi_appearance_prefs";
export const LIVE_ACTIVITY_PREFS_KEY = "wdi_live_activity_prefs";
export const MEDIA_PREFS_KEY = "wdi_media_prefs";
export const WEATHER_PREFS_KEY = "wdi_weather_prefs";
export const CALENDAR_PREFS_KEY = "wdi_calendar_prefs";
export const DRIVE_PREFS_KEY = "wdi_drive_prefs";
export const DROPSHELF_PREFS_KEY = "wdi_dropshelf_prefs";
export const FILETOOLS_PREFS_KEY = "wdi_filetools_prefs";
export const RECENT_FILES_PREFS_KEY = "wdi_recent_files_prefs";
export const SCREENSHOT_PREFS_KEY = "wdi_screenshot_prefs";
export const CLIPBOARD_PREFS_KEY = "wdi_clipboard_prefs";
export const NETWORK_PREFS_KEY = "wdi_network_prefs";
export const BATTERY_PREFS_KEY = "wdi_battery_prefs";
export const NOTES_PREFS_KEY = "wdi_notes_prefs";
export const SYSMON_PREFS_KEY = "wdi_sysmon_prefs";
export const VOLUME_PREFS_KEY = "wdi_volume_prefs";
export const POMODORO_PREFS_KEY = "wdi_pomodoro_prefs";
export const WHATSAPP_PREFS_KEY = "wdi_whatsapp_prefs";
export const CONTACTS_PREFS_KEY = "wdi_contacts_prefs_v1";

export const DEFAULT_COMPACT_INDICATORS_PREFS: CompactIndicatorsPreferences = {
  enabled: true,
  showPrivacyLeds: true,
  showMedia: true,
  showPomodoro: true,
  showWeather: true,
};

export const DEFAULT_LIVE_ACTIVITY_PREFS: LiveActivityPreferences = {
  enabled: true,
  calendarAlert: true,
  whatsappAlert: true,
  pomodoroComplete: true,
  mediaTrackChange: true,
  batteryLow: true,
  autoCloseSeconds: 6,
};

export const DEFAULT_APPEARANCE_PREFS: AppearancePreferences = {
  themeMode: "system",
  surfaceTheme: "adaptive",
  accentColor: "sky",
  weatherIconStyle: "classic",
  compactTypography: true,
  animationsEnabled: true,
  motionPreset: "elastic",
  barOpacity: 100,
};

export const DEFAULT_MEDIA_PREFS: MediaPreferences = {
  showLyrics: true,
  showRadio: true,
  karaokeHighlightMode: "fill",
  karaokeFontSize: "md",
  lyricsOffsetMs: 0,
  showCompactLyricLine: true,
};

export const DEFAULT_WEATHER_PREFS: WeatherPreferences = {
  city: "",
  unit: "C",
  showMinMax: true,
  showHumidity: true,
  showWind: true,
};

export const DEFAULT_CALENDAR_PREFS: CalendarPreferences = {
  showPastEvents: false,
  maxItems: 4,
};

export const DEFAULT_RECENT_FILES_PREFS: RecentFilesPreferences = {
  maxItems: 4,
};

export const DEFAULT_DROPSHELF_PREFS: DropShelfPreferences = {
  autoOpenOnDrag: true,
};

export const DEFAULT_FILETOOLS_PREFS: FileToolsPreferences = {
  defaultScalePercent: 50,
  defaultQualityPercent: 80,
  defaultConvertToJpeg: false,
  defaultPdfPageMode: "a4",
};

export const DEFAULT_DRIVE_PREFS: DrivePreferences = {
  maxItems: 4,
  includeSharedDrives: true,
  enabledSharedDriveIds: null,
};

export const DEFAULT_SCREENSHOT_PREFS: ScreenshotPreferences = {
  maxItems: 8,
  defaultCoverAction: "copy",
};

export const DEFAULT_CLIPBOARD_PREFS: ClipboardPreferences = {
  autoPasteOnClick: true,
};

export const DEFAULT_NETWORK_PREFS: NetworkPreferences = {
  pingHost: "1.1.1.1",
  showSessionTotals: true,
};

export const DEFAULT_BATTERY_PREFS: BatteryPreferences = {
  lowBatteryThreshold: 20,
};

export const DEFAULT_NOTES_PREFS: NotesPreferences = {
  defaultIsTodo: true,
  showCompleted: true,
};

export const DEFAULT_SYSMON_PREFS: SysMonPreferences = {
  showCpuCompact: true,
  showRamCompact: true,
  showDiskSection: true,
  showTopProcesses: true,
};

export const DEFAULT_VOLUME_PREFS: VolumePreferences = {
  wheelStep: 5,
};

export const DEFAULT_WHATSAPP_PREFS: WhatsAppPreferences = {
  maxItems: 5,
  showPreview: true,
};

export const DEFAULT_CONTACTS_PREFS: ContactsPreferences = {
  orderedFavoriteIds: [],
  addedFavoriteIds: [],
  removedStarredIds: [],
  gridColumns: 3,
  defaultClickAction: "menu",
  showPhotos: true,
};

export const DEFAULT_POMODORO_PREFS: PomodoroPreferences = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  soundEnabled: true,
};

export function loadSavedPlugins(): PluginConfig[] {
  try {
    const raw = localStorage.getItem(PLUGIN_STORAGE_KEY);
    if (!raw) return DEFAULT_PLUGINS;
    const saved: { id: PluginId; enabled: boolean }[] = JSON.parse(raw);
    const ordered: PluginConfig[] = [];
    for (const item of saved) {
      const def = DEFAULT_PLUGINS.find((d) => d.id === item.id);
      if (def && !ordered.some((o) => o.id === def.id)) {
        ordered.push({ ...def, enabled: item.enabled });
      }
    }
    for (const def of DEFAULT_PLUGINS) {
      if (!ordered.some((o) => o.id === def.id)) {
        ordered.push(def);
      }
    }
    return ordered;
  } catch {
    return DEFAULT_PLUGINS;
  }
}

export function savePluginsList(next: PluginConfig[]): void {
  localStorage.setItem(
    PLUGIN_STORAGE_KEY,
    JSON.stringify(next.map((p) => ({ id: p.id, enabled: p.enabled })))
  );
  emit("settings:prefs-updated", { key: PLUGIN_STORAGE_KEY }).catch(() => {});
}

export function loadSavedJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export function savePrefJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
  emit("settings:prefs-updated", { key }).catch(() => {});
}
