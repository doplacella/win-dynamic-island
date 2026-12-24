import { DEFAULT_NEWS_PREFS_VALUE } from "./newsCore";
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
  NewsPreferences,
  NotesPreferences,
  PluginConfig,
  PomodoroPreferences,
  QuickActionsPreferences,
  RecentFilesPreferences,
  ScreenshotPreferences,
  SysMonPreferences,
  TranslatorPreferences,
  VolumePreferences,
  WeatherPreferences,
  WhatsAppPreferences,
} from "../types/plugins";

export const DEFAULT_PLUGINS: PluginConfig[] = [
  { id: "dashboard", label: "Dashboard", enabled: true },
  { id: "spotlight", label: "Ricerca Spotlight", enabled: true },
  { id: "translator", label: "Traduttore", enabled: true },
  { id: "news", label: "News & GR", enabled: true },
  { id: "media", label: "Media Player", enabled: true },
  { id: "volume", label: "Controlli Volume", enabled: true },
  { id: "meetings", label: "Riunioni & Privacy", enabled: true },
  { id: "calendar", label: "Google Calendar", enabled: true },
  { id: "drive", label: "File Recenti & Drive", enabled: true },
  { id: "clipboard", label: "Appunti & Area di Appoggio", enabled: true },
  { id: "filetools", label: "Strumenti File", enabled: true },
  { id: "whatsapp", label: "Contatti", enabled: true },
  { id: "screenshot", label: "Screenshot", enabled: true },
  { id: "notes", label: "Focus (Note & Timer)", enabled: true },
  { id: "weather", label: "Meteo Locale", enabled: true },
  { id: "quickactions", label: "Azioni Rapide & Connettività", enabled: true },
  { id: "sysmon", label: "Sistema & Telemetria", enabled: true },
];

export const PLUGIN_STORAGE_KEY = "wdi_plugins_config_v1";
export const BAR_BEHAVIOR_PREFS_KEY = "wdi_bar_behavior_prefs";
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
export const DASHBOARD_PREFS_KEY = "wdi_dashboard_prefs";
export const QUICKACTIONS_PREFS_KEY = "wdi_quickactions_prefs";
export const TRANSLATOR_PREFS_KEY = "wdi_translator_prefs";
export const NEWS_PREFS_KEY = "wdi_news_prefs";

export const DEFAULT_DASHBOARD_PREFS: DashboardPreferences = {
  activeProfile: "work",
  workStartHour: 9,
  workEndHour: 18,
  personalStartHour: 8,
  personalEndHour: 23,
};

export const DEFAULT_BAR_BEHAVIOR_PREFS: BarBehaviorPreferences = {
  maxVisibleBarIcons: 0,
  autoHideMeetingsWhenIdle: false,
  wheelToggleUltraCompact: true,
};

export const DEFAULT_COMPACT_INDICATORS_PREFS: CompactIndicatorsPreferences = {
  enabled: true,
  showPrivacyLeds: true,
  showMedia: true,
  showPomodoro: true,
  showWeather: true,
  showUnreadMail: true,
  showWhatsApp: false,
  showCalendarEvent: false,
  showBattery: false,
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
  barZoom: 1.0,
  barZoomAuto: false,
  barShadowIntensity: 35,
  barShadowBlur: 12,
  glassEffects: true,
  nativeAcrylic: true,
  dynamicCanvasEffects: true,
  dynamicMediaBackground: true,
  liquidMorph: true,
  adaptiveIconVisibility: true,
  settingsVibrancy: "mica",
};

export const DEFAULT_MEDIA_PREFS: MediaPreferences = {
  showLyrics: true,
  showRadio: true,
  karaokeHighlightMode: "fill",
  karaokeFontSize: "md",
  lyricsOffsetMs: 0,
};

export const DEFAULT_WEATHER_PREFS: WeatherPreferences = {
  city: "",
  savedCities: [],
  unit: "C",
  showMinMax: true,
  showHumidity: true,
  showWind: true,
};

export const DEFAULT_CALENDAR_PREFS: CalendarPreferences = {
  showPastEvents: false,
  maxItems: 4,
  reminderMinutes: 2,
  enabledCalendarIds: null,
};

export const DEFAULT_RECENT_FILES_PREFS: RecentFilesPreferences = {
  maxItems: 4,
};

export const DEFAULT_DROPSHELF_PREFS: DropShelfPreferences = {
  autoOpenOnDrag: true,
  clearOnExit: false,
};

export const DEFAULT_FILETOOLS_PREFS: FileToolsPreferences = {
  defaultScalePercent: 50,
  defaultQualityPercent: 80,
  defaultConvertToJpeg: false,
  defaultPdfPageMode: "a4",
  presets: [
    {
      id: "email",
      label: "Foto Email",
      scalePercent: 50,
      qualityPercent: 75,
      convertToJpeg: true,
    },
    {
      id: "web",
      label: "Web Leggero",
      scalePercent: 75,
      qualityPercent: 70,
      convertToJpeg: true,
    },
  ],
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
  autoClearSensitiveMinutes: 0,
};

export const DEFAULT_NETWORK_PREFS: NetworkPreferences = {
  pingHost: "1.1.1.1",
  showSessionTotals: true,
};

export const DEFAULT_BATTERY_PREFS: BatteryPreferences = {
  lowBatteryThreshold: 20,
  autoSwitchProfiles: false,
  preferredAcProfile: "balanced",
  preferredBatteryProfile: "power-saver",
};

export const DEFAULT_QUICKACTIONS_PREFS: QuickActionsPreferences = {
  enabledActions: [
    "bluetooth",
    "wifi",
    "airplane",
    "display_off",
    "lock",
    "recycle",
    "sleep",
    "restart",
    "terminal",
  ],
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
  recentIds: [],
  gridColumns: 3,
  defaultClickAction: "menu",
  nameFormat: "lastFirst",
  showPhotos: true,
};

export const DEFAULT_POMODORO_PREFS: PomodoroPreferences = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  soundEnabled: true,
};

export const DEFAULT_TRANSLATOR_PREFS: TranslatorPreferences = {
  engine: "mymemory",
  sourceLang: "auto",
  targetLang: "",
  fallbackTargetLang: "en",
  autoTranslate: true,
  autoFlip: true,
};

export const DEFAULT_NEWS_PREFS: NewsPreferences = DEFAULT_NEWS_PREFS_VALUE;

const CLIP_LEGACY_GROUP = ["clipboard", "dropshelf"];
const FOCUS_LEGACY_GROUP = ["notes", "pomodoro"];
const SYS_LEGACY_GROUP = ["sysmon", "network", "battery"];

export interface SavedPluginEntry {
  id: string;
  enabled: boolean;
}

export function mapLegacyPluginId(rawId: string): string {
  if (rawId === "dropshelf") return "clipboard";
  if (rawId === "pomodoro") return "notes";
  if (rawId === "network" || rawId === "battery") return "sysmon";
  return rawId;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Normalizza e migra la lista di plugin salvata in `localStorage`:
 * - ignora payload non validi o voci malformate;
 * - fonde gli ID legacy (`dropshelf`→`clipboard`, `pomodoro`→`notes`,
 *   `network`/`battery`→`sysmon`) mantenendo attivo il gruppo se almeno uno era attivo;
 * - preserva l'ordine salvato, elimina duplicati e accoda i plugin predefiniti mancanti.
 */
export function mergeSavedPlugins(raw: unknown): PluginConfig[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_PLUGINS.map((def) => ({ ...def }));
  }

  const saved: SavedPluginEntry[] = [];
  for (const entry of raw) {
    if (
      isPlainRecord(entry) &&
      typeof entry.id === "string" &&
      typeof entry.enabled === "boolean"
    ) {
      saved.push({ id: entry.id, enabled: entry.enabled });
    }
  }

  const hasAnyLegacy = (ids: string[]) => saved.some((s) => ids.includes(s.id));
  const legacyGroupEnabled = (ids: string[]) =>
    saved.filter((s) => ids.includes(s.id)).some((s) => s.enabled);

  const ordered: PluginConfig[] = [];
  for (const item of saved) {
    const mappedId = mapLegacyPluginId(item.id);
    const def = DEFAULT_PLUGINS.find((d) => d.id === mappedId);
    if (def && !ordered.some((o) => o.id === def.id)) {
      let enabled = item.enabled;
      if (def.id === "clipboard" && hasAnyLegacy(CLIP_LEGACY_GROUP)) {
        enabled = legacyGroupEnabled(CLIP_LEGACY_GROUP);
      } else if (def.id === "notes" && hasAnyLegacy(FOCUS_LEGACY_GROUP)) {
        enabled = legacyGroupEnabled(FOCUS_LEGACY_GROUP);
      } else if (def.id === "sysmon" && hasAnyLegacy(SYS_LEGACY_GROUP)) {
        enabled = legacyGroupEnabled(SYS_LEGACY_GROUP);
      }
      ordered.push({ ...def, enabled });
    }
  }

  for (const def of DEFAULT_PLUGINS) {
    if (!ordered.some((o) => o.id === def.id)) {
      ordered.push({ ...def });
    }
  }

  return ordered;
}

/**
 * Unisce in modo sicuro un payload JSON deserializzato sopra i valori predefiniti,
 * ignorando `null`, valori primitivi e array.
 */
export function mergeSavedJson<T extends object>(raw: unknown, fallback: T): T {
  if (!isPlainRecord(raw)) {
    return fallback;
  }
  return { ...fallback, ...(raw as Partial<T>) } as T;
}
