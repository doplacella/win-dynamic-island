export type PluginId =
  | "media"
  | "sysmon"
  | "volume"
  | "pomodoro"
  | "weather"
  | "calendar"
  | "drive"
  | "screenshot"
  | "clipboard";

export type ThemeMode = "light" | "dark" | "system";

export interface AppearancePreferences {
  themeMode: ThemeMode;
}

export interface PluginConfig {
  id: PluginId;
  label: string;
  enabled: boolean;
}

export interface DetectedMediaApp {
  id: string;
  displayName: string;
  sourceDetail: string;
  enabled: boolean;
  isActiveSession: boolean;
}

export interface MediaPayload {
  appId: string;
  appName: string;
  title: string;
  artist: string;
  album: string;
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
  thumbnail: string | null;
}

export interface SysMonPayload {
  cpuPercent: number;
  ramPercent: number;
  ramUsedGb: number;
  ramTotalGb: number;
}

export interface SysMonPreferences {
  showCpuCompact: boolean;
  showRamCompact: boolean;
}

export interface VolumePayload {
  volumePercent: number;
  isMuted: boolean;
}

export interface VolumePreferences {
  wheelStep: number;
}

export type PomodoroPhase = "focus" | "shortBreak" | "longBreak";

export interface PomodoroPreferences {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  soundEnabled: boolean;
}

export interface PomodoroState {
  phase: PomodoroPhase;
  secondsLeft: number;
  totalSeconds: number;
  isRunning: boolean;
  completedSessions: number;
}

export type WeatherCondition =
  | "clear"
  | "partly-cloudy"
  | "cloudy"
  | "fog"
  | "rain"
  | "snow"
  | "storm";

export interface WeatherPreferences {
  city: string;
  unit: "C" | "F";
  showMinMax: boolean;
  showHumidity: boolean;
  showWind: boolean;
}

export interface WeatherPayload {
  city: string;
  tempC: number;
  apparentTempC: number;
  minTempC: number;
  maxTempC: number;
  humidity: number;
  windKmh: number;
  condition: WeatherCondition;
  conditionLabel: string;
  isDay: boolean;
  updatedAt: string;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  timeRange: string;
  startsInMinutes: number | null;
  isAllDay: boolean;
  isPast: boolean;
  meetLink: string | null;
  htmlLink: string | null;
}

export interface CalendarPreferences {
  showPastEvents: boolean;
}

export interface DriveFileItem {
  id: string;
  name: string;
  fileType: "folder" | "doc" | "sheet" | "slide" | "pdf" | "file";
  modifiedLabel: string;
  modifiedBy: string | null;
  webViewLink: string | null;
}

export interface DrivePreferences {
  maxItems: number;
}

export interface GoogleWorkspacePayload {
  authenticated: boolean;
  hasClientCredentials: boolean;
  configuredClientIdPreview: string | null;
  email: string | null;
  authInProgress: boolean;
  lastError: string | null;
  events: CalendarEventItem[];
  recentFiles: DriveFileItem[];
}

export interface ScreenshotItem {
  id: string;
  fileName: string;
  filePath: string;
  timeLabel: string;
  width: number;
  height: number;
  thumbnailDataUrl: string;
}

export interface ScreenshotStatePayload {
  folderPath: string;
  items: ScreenshotItem[];
}

export interface ScreenshotPreferences {
  maxItems: number;
  defaultCoverAction: "copy" | "open";
}

export interface ClipboardItem {
  id: string;
  text: string;
  preview: string;
  charCount: number;
  isMultiline: boolean;
  isUrl: boolean;
  pinned: boolean;
  copiedAtUnix: number;
  timeLabel: string;
}

export interface ClipboardStatePayload {
  trackingEnabled: boolean;
  maxItems: number;
  items: ClipboardItem[];
}

export interface ClipboardPreferences {
  autoPasteOnClick: boolean;
}
