export type PluginId =
  | "dashboard"
  | "spotlight"
  | "media"
  | "sysmon"
  | "volume"
  | "weather"
  | "meetings"
  | "calendar"
  | "drive"
  | "filetools"
  | "screenshot"
  | "clipboard"
  | "quickactions"
  | "notes"
  | "translator"
  | "news"
  | "whatsapp";

export type DashboardProfile = "work" | "personal";

export type CustomLauncherKind = "app" | "file" | "folder" | "url";

export interface CustomLauncherItem {
  id: string;
  label: string;
  path: string;
  kind: CustomLauncherKind;
}

export interface SuggestedLauncherApp {
  id: string;
  label: string;
  path: string;
  kind: "app" | "folder";
  category: string;
}

export interface DashboardPreferences {
  activeProfile: DashboardProfile;
  workStartHour: number;
  workEndHour: number;
  personalStartHour: number;
  personalEndHour: number;
  customLauncherItems?: CustomLauncherItem[];
}

export interface BarBehaviorPreferences {
  maxVisibleBarIcons: 0 | 6 | 7 | 8 | 10;
  autoHideMeetingsWhenIdle: boolean;
  wheelToggleUltraCompact?: boolean;
}

export type ThemeMode = "light" | "dark" | "system";

export type BarSurfaceTheme =
  | "adaptive"
  | "notch-oled"
  | "frosted-glass"
  | "space-titanium"
  | "midnight"
  | "silver-aqua"
  | "liquid-glass";

export type AccentColorId =
  | "sky"
  | "indigo"
  | "graphite"
  | "emerald"
  | "amber"
  | "rose";

export type MotionPreset =
  | "elastic"
  | "bouncy"
  | "smooth"
  | "snappy"
  | "gentle"
  | "crisp"
  | "silk"
  | "pop";

export interface HotkeyBindings {
  spotlight: string;
  clipboard: string;
  notes: string;
  screenshot: string;
  ultraCompact: string;
}

export interface CompactIndicatorsPreferences {
  enabled: boolean;
  showPrivacyLeds: boolean;
  showMedia: boolean;
  showPomodoro: boolean;
  showWeather: boolean;
  showUnreadMail?: boolean;
  showWhatsApp?: boolean;
  showCalendarEvent?: boolean;
  showBattery?: boolean;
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

export type WeatherIconStyle = "classic" | "meteocons" | "filled" | "duotone" | "minimal";
export type SettingsVibrancyMode = "mica" | "acrylic" | "solid";

export interface AppearancePreferences {
  themeMode: ThemeMode;
  surfaceTheme: BarSurfaceTheme;
  accentColor: AccentColorId;
  weatherIconStyle: WeatherIconStyle;
  compactTypography: boolean;
  animationsEnabled: boolean;
  motionPreset: MotionPreset;
  barOpacity: number;
  barZoom?: number;
  barZoomAuto?: boolean;
  barShadowIntensity?: number;
  barShadowBlur?: number;
  glassEffects?: boolean;
  nativeAcrylic?: boolean;
  dynamicCanvasEffects?: boolean;
  dynamicMediaBackground?: boolean;
  liquidMorph?: boolean;
  adaptiveIconVisibility?: boolean;
  /** Campo legacy opzionale mantenuto per retrocompatibilità dei backup JSON. */
  settingsVibrancy?: SettingsVibrancyMode;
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

export interface LyricWord {
  timeMs: number;
  text: string;
}

export interface LyricLine {
  timeMs: number;
  endTimeMs: number;
  text: string;
  words: LyricWord[];
}

export interface LyricsPayload {
  trackKey: string;
  status: "idle" | "loading" | "synced" | "plain" | "not_found";
  instrumental: boolean;
  sourceTitle?: string | null;
  sourceArtist?: string | null;
  lines: LyricLine[];
}

export type KaraokeHighlightMode = "fill" | "glow";
export type KaraokeFontSize = "sm" | "md" | "lg";

export interface MediaPreferences {
  showLyrics: boolean;
  showRadio: boolean;
  karaokeHighlightMode: KaraokeHighlightMode;
  karaokeFontSize: KaraokeFontSize;
  lyricsOffsetMs: number;
}

export interface WebRadioStation {
  id: string;
  name: string;
  shortCode: string;
  accentHex: string;
  streamUrl: string;
  fallbackUrls?: string[];
  iconUrl: string | null;
  enabled: boolean;
  aliases: string[];
  isCustom?: boolean;
  isCustomStream?: boolean;
}

export interface WebRadioPreferences {
  volumePercent: number;
  stations: WebRadioStation[];
}

export interface TvItaliaIconEntry {
  name: string;
  path: string;
  url: string;
}

export interface TvItaliaIconsCache {
  repo: string;
  branch: string;
  updatedAtUnix: number;
  icons: TvItaliaIconEntry[];
  lastError: string | null;
}

export interface RadioStreamMatch {
  stationId: string;
  name: string;
  urlResolved: string;
  fallbackUrls?: string[];
  codec: string;
  bitrate: number;
}

export interface RadioBrowserCatalogCacheInfo {
  updatedAtUnix: number;
  mirror: string;
  stationCount: number;
  isFresh: boolean;
  ttlHours: number;
}

export interface RadioBrowserCatalogItem {
  name: string;
  streamUrl: string;
  codec: string;
  bitrate: number;
  isHls: boolean;
  countryCode: string;
  favicon: string | null;
  tags: string;
  votes: number;
}

export interface RadioBrowserSearchPayload {
  cache: RadioBrowserCatalogCacheInfo;
  items: RadioBrowserCatalogItem[];
  usedLiveQuery: boolean;
}

export interface RadioNowPlayingPayload {
  stationId?: string | null;
  streamUrl: string;
  rawTitle: string | null;
  title: string | null;
  artist: string | null;
  supportsIcy: boolean;
  icyName: string | null;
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

export type PomodoroFocusTarget =
  | { kind: "auto" }
  | { kind: "none" }
  | { kind: "todo"; id: string }
  | { kind: "event"; id: string; title: string; timeRange: string };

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
  savedCities?: string[];
  unit: "C" | "F";
  showMinMax: boolean;
  showHumidity: boolean;
  showWind: boolean;
}

export interface HourlyForecastItem {
  timeIso: string;
  hourLabel: string;
  tempC: number;
  precipitationProb: number;
  condition: WeatherCondition;
  conditionLabel: string;
  isDay: boolean;
}

export interface DailyForecastItem {
  dateIso: string;
  dayLabel: string;
  minTempC: number;
  maxTempC: number;
  condition: WeatherCondition;
  conditionLabel: string;
}

export type WeatherLocationSource = "windows" | "ip" | "manual";

export interface WeatherPayload {
  city: string;
  locationSource?: WeatherLocationSource;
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
  hourly?: HourlyForecastItem[];
  daily?: DailyForecastItem[];
}

export interface CalendarListItem {
  id: string;
  summary: string;
  backgroundColor: string | null;
  primary: boolean;
  accessRole: string;
  selected: boolean;
}

export interface CalendarEventItem {
  id: string;
  calendarId?: string;
  calendarName?: string | null;
  calendarColor?: string | null;
  title: string;
  dateIso: string;
  endDateIso: string;
  timeRange: string;
  startsInMinutes: number | null;
  isAllDay: boolean;
  isPast: boolean;
  location?: string | null;
  meetLink: string | null;
  htmlLink: string | null;
}

export interface CalendarPreferences {
  showPastEvents: boolean;
  maxItems: number;
  reminderMinutes?: 2 | 5 | 10 | 15;
  enabledCalendarIds?: string[] | null;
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

export interface CreateCalendarEventInput {
  calendarId?: string | null;
  title: string;
  dateIso: string;
  startTime: string | null;
  durationMinutes: number;
  isAllDay: boolean;
  addGoogleMeet: boolean;
  location?: string | null;
}

export interface UpdateCalendarEventInput {
  eventId: string;
  calendarId?: string | null;
  destinationCalendarId?: string | null;
  title: string;
  dateIso: string;
  startTime: string | null;
  durationMinutes: number;
  isAllDay: boolean;
  location?: string | null;
}

export interface GoogleWorkspacePayload {
  authenticated: boolean;
  canWriteCalendar: boolean;
  hasClientCredentials: boolean;
  configuredClientIdPreview: string | null;
  configuredProjectNumber: string | null;
  credentialsSource: "local_file" | "env" | "build_secret" | null;
  credentialsSourceLabel: string | null;
  hasLocalOverride: boolean;
  tokenProjectNumber: string | null;
  email: string | null;
  pictureUrl: string | null;
  displayName: string | null;
  authInProgress: boolean;
  lastError: string | null;
  events: CalendarEventItem[];
  calendars?: CalendarListItem[];
  enabledCalendarIds?: string[] | null;
  hasCalendarListAccess?: boolean;
  recentFiles: DriveFileItem[];
  driveError?: string | null;
  sharedDrives: SharedDriveItem[];
  sharedDrivesCount: number;
  sharedDrivesError?: string | null;
  unreadMailCount?: number;
  hasGmailAccess?: boolean;
  gmailError?: string | null;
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

export interface OcrExtractResult {
  filePath: string;
  text: string;
  lineCount: number;
  copiedToClipboard: boolean;
}

export type BluetoothDeviceKind =
  | "headphones"
  | "mouse"
  | "keyboard"
  | "controller"
  | "other";

export interface BluetoothBatteryDevice {
  id: string;
  name: string;
  percent: number;
  deviceKind: BluetoothDeviceKind;
}

export interface ClipboardItem {
  id: string;
  itemType?: "text" | "image";
  text: string;
  preview: string;
  charCount: number;
  isMultiline: boolean;
  isUrl: boolean;
  imageDataUrl?: string | null;
  imageFilePath?: string | null;
  imageWidth?: number | null;
  imageHeight?: number | null;
  imageHash?: string | null;
  pinned: boolean;
  copiedAtUnix: number;
  timeLabel: string;
}

export interface ClipboardStatePayload {
  trackingEnabled: boolean;
  saveImages?: boolean;
  maxItems: number;
  items: ClipboardItem[];
}

export interface ClipboardPreferences {
  autoPasteOnClick: boolean;
  autoClearSensitiveMinutes?: 0 | 2 | 5 | 15;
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
  autoSwitchProfiles?: boolean;
  preferredAcProfile?: PowerProfileId | null;
  preferredBatteryProfile?: PowerProfileId | null;
}

export type QuickActionTileId =
  | "bluetooth"
  | "wifi"
  | "airplane"
  | "display_off"
  | "lock"
  | "recycle"
  | "sleep"
  | "restart"
  | "terminal"
  | "settings_sound"
  | "settings_focus";

export interface QuickActionsPreferences {
  enabledActions: QuickActionTileId[];
}

export interface QuickActionsPayload {
  bluetoothAvailable: boolean;
  bluetoothEnabled: boolean;
  wifiAvailable?: boolean;
  wifiEnabled?: boolean;
  airplaneModeActive?: boolean;
  airplaneRestoreHint?: string | null;
  recycleBinItems: number;
  recycleBinSizeMb: number;
}

export type NoteTag = "none" | "lavoro" | "personale" | "urgente";

export interface NoteItem {
  id: string;
  text: string;
  isTodo: boolean;
  done: boolean;
  pinned: boolean;
  tag?: NoteTag;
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

export interface GoogleContactItem {
  resourceName: string;
  displayName: string;
  displayNameLastFirst?: string | null;
  givenName?: string | null;
  familyName?: string | null;
  email: string | null;
  phone: string | null;
  photoUrl: string | null;
  isStarred: boolean;
}

export interface GoogleContactsPayload {
  authenticated: boolean;
  hasContactsAccess: boolean;
  contactsError: string | null;
  lastSyncUnix: number;
  items: GoogleContactItem[];
  truncated?: boolean;
}

export type ContactDefaultClickAction = "menu" | "whatsapp" | "email";
export type ContactNameFormat = "lastFirst" | "firstLast";

export interface ContactsPreferences {
  orderedFavoriteIds: string[];
  addedFavoriteIds: string[];
  removedStarredIds: string[];
  recentIds?: string[];
  gridColumns: 3 | 4;
  defaultClickAction: ContactDefaultClickAction;
  nameFormat?: ContactNameFormat;
  showPhotos: boolean;
}

export interface DropShelfItem {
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
    | "folder"
    | "file";
  sizeBytes: number;
  sizeLabel: string;
  isDir: boolean;
  addedAtUnix: number;
}

export interface DropShelfStatePayload {
  items: DropShelfItem[];
  totalSizeBytes: number;
  totalSizeLabel: string;
}

export interface DropShelfPreferences {
  autoOpenOnDrag: boolean;
  clearOnExit?: boolean;
}

export interface LanShareStatusPayload {
  active: boolean;
  url: string | null;
  localIp: string | null;
  port: number | null;
  tokenPreview: string | null;
  expiresAtUnix: number | null;
  receivedCount: number;
  sentCount: number;
  sharedFileCount: number;
  lastEvent: string | null;
}

export interface MeetingsStatePayload {
  micInUse: boolean;
  micApps: string[];
  cameraInUse: boolean;
  cameraApps: string[];
  micAvailable: boolean;
  micMuted: boolean;
  micVolumePercent: number;
}

export type FileToolId = "resize" | "convert" | "img2pdf" | "pdf" | "rename" | "archive";

export interface FileToolProgressPayload {
  tool: FileToolId;
  current: number;
  total: number;
  fileName: string;
  percent: number;
}

export interface FileToolResult {
  processedCount: number;
  failedCount: number;
  outputPaths: string[];
  outputDir: string | null;
  totalBeforeBytes: number;
  totalAfterBytes: number;
  savingsPercent: number;
  message: string;
  errors: string[];
}

export interface PdfInfoPayload {
  filePath: string;
  pageCount: number;
}

export interface BatchRenameOptions {
  prefix: string;
  suffix: string;
  addDatePrefix: boolean;
  findText: string;
  replaceText: string;
  useNumbering: boolean;
  startNumber: number;
  keepOriginalName: boolean;
}

export interface FileToolsPreset {
  id: string;
  label: string;
  scalePercent: number;
  qualityPercent: number;
  convertToJpeg: boolean;
}

export interface FileToolsPreferences {
  defaultScalePercent: number;
  defaultQualityPercent: number;
  defaultConvertToJpeg: boolean;
  defaultPdfPageMode: "a4" | "fit";
  presets?: FileToolsPreset[];
}

export type TranslatorEngine = "mymemory" | "deepl";

export interface TranslatorPreferences {
  engine: TranslatorEngine;
  sourceLang: string;
  targetLang: string;
  fallbackTargetLang: string;
  autoTranslate: boolean;
  autoFlip: boolean;
}

export interface TranslatorConfigStatus {
  hasDeeplKey: boolean;
  deeplKeyPreview: string;
  deeplIsFreeTier: boolean;
  mymemoryEmail: string;
  systemLocale: string;
  defaultTargetLang: string;
}

export interface TranslateResult {
  translatedText: string;
  detectedSourceLang: string | null;
  effectiveSourceLang: string;
  effectiveTargetLang: string;
  autoFlipped: boolean;
  engineUsed: TranslatorEngine;
  fromCache: boolean;
  warning: string | null;
}

export interface DetectLangResult {
  code: string | null;
  confidence: number;
}

export interface TranslatorHistoryEntry {
  id: string;
  sourceText: string;
  translatedText: string;
  effectiveSourceLang: string;
  effectiveTargetLang: string;
  autoFlipped: boolean;
  engineUsed: TranslatorEngine;
  createdAt: number;
}

export interface NewsFeedSource {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
}

export type NewsAudioSourceKind = "podcast" | "live";

export interface NewsAudioSource {
  id: string;
  name: string;
  shortLabel: string;
  kind: NewsAudioSourceKind;
  url: string;
  accentHex: string;
  enabled: boolean;
}

export interface NewsPreferences {
  feeds: NewsFeedSource[];
  audioSources: NewsAudioSource[];
  maxItemsPerFeed: number;
  showExcerpt: boolean;
}

export interface NewsArticleItem {
  id: string;
  sourceId: string;
  sourceName: string;
  title: string;
  link: string;
  summary: string;
  publishedUnix: number;
}

export interface NewsAudioEpisode {
  sourceId: string;
  sourceName: string;
  title: string;
  audioUrl: string;
  durationSecs: number | null;
  publishedUnix: number;
  mimeType: string;
  imageUrl?: string | null;
}

export interface NewsBundlePayload {
  articles: NewsArticleItem[];
  episodes: Record<string, NewsAudioEpisode>;
  errors: Record<string, string>;
  fetchedAtUnix: number;
}
