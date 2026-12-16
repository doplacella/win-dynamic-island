export type PluginId =
  | "spotlight"
  | "media"
  | "sysmon"
  | "volume"
  | "pomodoro"
  | "weather"
  | "calendar"
  | "drive"
  | "screenshot"
  | "clipboard"
  | "network"
  | "battery"
  | "quickactions"
  | "notes"
  | "whatsapp";

export type ThemeMode = "light" | "dark" | "system";

export type MotionPreset =
  | "elastic"
  | "bouncy"
  | "smooth"
  | "snappy"
  | "gentle";

export interface HotkeyBindings {
  spotlight: string;
  clipboard: string;
  notes: string;
  screenshot: string;
  ultraCompact: string;
}

export interface CompactIndicatorsPreferences {
  enabled: boolean;
  showMedia: boolean;
  showPomodoro: boolean;
  showWeather: boolean;
}

export interface LiveActivityPreferences {
  enabled: boolean;
  calendarAlert: boolean;
  whatsappAlert: boolean;
  pomodoroComplete: boolean;
  mediaTrackChange: boolean;
  batteryLow: boolean;
  autoCloseSeconds: number;
}

export interface AppearancePreferences {
  themeMode: ThemeMode;
  animationsEnabled: boolean;
  motionPreset: MotionPreset;
  barOpacity: number;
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
  positionMs: number;
  durationMs: number;
  thumbnail: string | null;
}

export interface LyricLine {
  timeMs: number;
  text: string;
}

export interface LyricsPayload {
  trackKey: string;
  status: "idle" | "loading" | "synced" | "plain" | "not_found";
  instrumental: boolean;
  lines: LyricLine[];
}

export interface MediaPreferences {
  showLyrics: boolean;
}

export interface DiskVolumeInfo {
  drive: string;
  label: string;
  isRemovable: boolean;
  usedGb: number;
  freeGb: number;
  totalGb: number;
  percent: number;
}

export interface ProcessUsageInfo {
  pid: number;
  name: string;
  cpuPercent: number;
  ramMb: number;
}

export interface SysMonPayload {
  cpuPercent: number;
  ramPercent: number;
  ramUsedGb: number;
  ramTotalGb: number;
  disks: DiskVolumeInfo[];
  topCpuProcesses: ProcessUsageInfo[];
  topRamProcesses: ProcessUsageInfo[];
}

export interface SysMonPreferences {
  showCpuCompact: boolean;
  showRamCompact: boolean;
  showDiskSection: boolean;
  showTopProcesses: boolean;
}

export interface AudioOutputDevice {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface AppAudioSessionItem {
  pid: number;
  name: string;
  volumePercent: number;
  isMuted: boolean;
  isSystemSounds: boolean;
}

export interface VolumePayload {
  volumePercent: number;
  isMuted: boolean;
  activeDeviceId: string;
  activeDeviceName: string;
  outputDevices: AudioOutputDevice[];
  appSessions: AppAudioSessionItem[];
}

export interface VolumeSpectrumPayload {
  bands: number[];
  peakPercent: number;
  isActive: boolean;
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
  sunrise: string;
  sunset: string;
  sunriseMinutes: number;
  sunsetMinutes: number;
  cityTimeMinutes: number;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  dateIso: string;
  endDateIso: string;
  timeRange: string;
  startsInMinutes: number | null;
  isAllDay: boolean;
  isPast: boolean;
  meetLink: string | null;
  htmlLink: string | null;
}

export interface CalendarPreferences {
  showPastEvents: boolean;
  maxItems: number;
}

export interface SharedDriveItem {
  id: string;
  name: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  fileType: "folder" | "doc" | "sheet" | "slide" | "pdf" | "file";
  modifiedLabel: string;
  modifiedBy: string | null;
  webViewLink: string | null;
  isSharedDrive: boolean;
  sharedDriveId: string | null;
  sharedDriveName: string | null;
}

export interface DrivePreferences {
  maxItems: number;
  includeSharedDrives: boolean;
  enabledSharedDriveIds: string[] | null;
}

export interface RecentLocalFileItem {
  id: string;
  name: string;
  filePath: string;
  folderName: string;
  extension: string;
  fileType:
    | "doc"
    | "sheet"
    | "slide"
    | "pdf"
    | "image"
    | "video"
    | "audio"
    | "archive"
    | "code"
    | "file";
  modifiedLabel: string;
  accessedAtUnix: number;
}

export interface RecentFilesStatePayload {
  folderPath: string;
  items: RecentLocalFileItem[];
}

export interface RecentFilesPreferences {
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
  sharedDrives: SharedDriveItem[];
  sharedDrivesCount: number;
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

export interface NetworkPayload {
  isConnected: boolean;
  adapterName: string;
  connectionType: string;
  localIp: string | null;
  downloadBytesPerSec: number;
  uploadBytesPerSec: number;
  sessionDownloadBytes: number;
  sessionUploadBytes: number;
  pingMs: number | null;
  pingTarget: string;
}

export interface NetworkPreferences {
  pingHost: string;
  showSessionTotals: boolean;
}

export type PowerProfileId = "power-saver" | "balanced" | "high-performance" | "custom";

export interface BatteryPayload {
  hasBattery: boolean;
  percent: number;
  isCharging: boolean;
  isPluggedIn: boolean;
  batterySaverActive: boolean;
  remainingMinutes: number | null;
  powerProfile: PowerProfileId;
  powerProfileLabel: string;
  brightnessPercent: number | null;
}

export interface BatteryPreferences {
  lowBatteryThreshold: number;
}

export interface QuickActionsPayload {
  bluetoothAvailable: boolean;
  bluetoothEnabled: boolean;
  recycleBinItems: number;
  recycleBinSizeMb: number;
}

export interface NoteItem {
  id: string;
  text: string;
  isTodo: boolean;
  done: boolean;
  pinned: boolean;
  createdAtUnix: number;
  timeLabel: string;
}

export interface NotesStatePayload {
  items: NoteItem[];
}

export interface NotesPreferences {
  defaultIsTodo: boolean;
  showCompleted: boolean;
}

export interface WhatsAppMessageItem {
  id: string;
  sender: string;
  groupName: string | null;
  message: string;
  timeLabel: string;
  timestampUnix: number;
  unread: boolean;
  source: "desktop" | "web";
}

export interface WhatsAppStatePayload {
  unreadCount: number;
  totalCount: number;
  whatsappInstalled: boolean;
  isRunning: boolean;
  items: WhatsAppMessageItem[];
}

export interface WhatsAppPreferences {
  maxItems: number;
  showPreview: boolean;
}
