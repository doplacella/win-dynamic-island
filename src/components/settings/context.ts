import React from "react";
import type {
  AppearancePreferences,
  BarBehaviorPreferences,
  BatteryPayload,
  BatteryPreferences,
  CalendarPreferences,
  ClipboardPreferences,
  ClipboardStatePayload,
  CompactIndicatorsPreferences,
  ContactsPreferences,
  DetectedMediaApp,
  DrivePreferences,
  DropShelfPreferences,
  DropShelfStatePayload,
  FileToolsPreferences,
  GoogleContactsPayload,
  GoogleWorkspacePayload,
  HotkeyBindings,
  LiveActivityPreferences,
  MediaPayload,
  MediaPreferences,
  MeetingsStatePayload,
  NetworkPayload,
  NetworkPreferences,
  NotesPreferences,
  NotesStatePayload,
  PluginConfig,
  PluginId,
  PomodoroPreferences,
  PomodoroState,
  PowerProfileId,
  QuickActionsPayload,
  QuickActionsPreferences,
  RecentFilesPreferences,
  RecentFilesStatePayload,
  ScreenshotPreferences,
  ScreenshotStatePayload,
  SysMonPayload,
  SysMonPreferences,
  VolumePreferences,
  VolumePayload,
  WeatherPayload,
  WeatherPreferences,
  WhatsAppPreferences,
  WhatsAppStatePayload,
} from "../../types/plugins";
import type { SystemSettingsPayload } from "../../hooks/useSystemSettings";
import type { SettingsSection } from "./shared";

export interface SettingsSectionsContext {
  activeSection: SettingsSection;
  selectedPluginObj: PluginConfig | null;
  plugins: PluginConfig[];
  activeWidgetsCount: number;
  togglePlugin: (id: PluginId) => void;
  enableAllPlugins: () => void;
  resetPluginOrder: () => void;
  draggingTileId: PluginId | null;
  tileRefs: React.MutableRefObject<Partial<Record<PluginId, HTMLDivElement | null>>>;
  tileDragSessionRef: React.MutableRefObject<{
    id: PluginId;
    startX: number;
    startY: number;
    activated: boolean;
    didReorder: boolean;
  } | null>;
  settings: SystemSettingsPayload;
  selectMonitor: (id: string) => void;
  setHideInFullscreen: (enabled: boolean) => void;
  setAutostart: (enabled: boolean) => void;
  setStartInUltraCompact: (enabled: boolean) => void;
  setGlobalHotkeys: (enabled: boolean) => void;
  updateHotkeyBindings: (next: HotkeyBindings) => void;
  recordingHotkey: keyof HotkeyBindings | null;
  setRecordingHotkey: React.Dispatch<React.SetStateAction<keyof HotkeyBindings | null>>;
  handleCaptureHotkey: (
    keyField: keyof HotkeyBindings,
    e: React.KeyboardEvent<HTMLButtonElement>
  ) => void;
  backupStatus: string | null;
  handleExportBackup: () => void | Promise<void>;
  handleImportBackup: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  barBehaviorPrefs: BarBehaviorPreferences;
  updateBarBehaviorPrefs: (patch: Partial<BarBehaviorPreferences>) => void;
  compactPrefs: CompactIndicatorsPreferences;
  updateCompactPrefs: (patch: Partial<CompactIndicatorsPreferences>) => void;
  appearance: AppearancePreferences;
  updateAppearance: (patch: Partial<AppearancePreferences>) => void;
  effectiveTheme: "light" | "dark";
  osTheme: "light" | "dark";
  previewExpanded: boolean;
  setPreviewExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  liveActivityPrefs: LiveActivityPreferences;
  updateLiveActivityPrefs: (patch: Partial<LiveActivityPreferences>) => void;
  media: MediaPayload | null;
  mediaPrefs: MediaPreferences;
  updateMediaPrefs: (patch: Partial<MediaPreferences>) => void;
  detectedApps: DetectedMediaApp[];
  refreshDetectedApps: () => void;
  toggleAppAllowed: (appId: string, enabled: boolean) => void;
  volume: VolumePayload | null;
  volumePrefs: VolumePreferences;
  updateVolumePrefs: (patch: Partial<VolumePreferences>) => void;
  setVolumePercent: (percent: number) => void;
  toggleMute: () => void;
  meetings: MeetingsStatePayload;
  toggleMicMute: () => void;
  launchMeetingPlatform: (
    platform: "zoom" | "meet" | "teams",
    customUrl?: string | null
  ) => void;
  calendarPrefs: CalendarPreferences;
  updateCalendarPrefs: (patch: Partial<CalendarPreferences>) => void;
  toggleSingleCalendar: (calendarId: string) => void;
  drivePrefs: DrivePreferences;
  updateDrivePrefs: (patch: Partial<DrivePreferences>) => void;
  recentFiles: RecentFilesStatePayload;
  recentFilesPrefs: RecentFilesPreferences;
  updateRecentFilesPrefs: (patch: Partial<RecentFilesPreferences>) => void;
  isRefreshingRecentFiles: boolean;
  refreshRecentFiles: () => void;
  openRecentLocalFile: (filePath: string) => void;
  openRecentLocalFileLocation: (filePath: string) => void;
  openRecentFolder: () => void;
  filesSubmenu: "local" | "drive";
  setFilesSubmenu: React.Dispatch<React.SetStateAction<"local" | "drive">>;
  toggleSingleSharedDrive: (driveId: string) => void;
  fileToolsPrefs: FileToolsPreferences;
  updateFileToolsPrefs: (patch: Partial<FileToolsPreferences>) => void;
  screenshots: ScreenshotStatePayload;
  screenshotPrefs: ScreenshotPreferences;
  updateScreenshotPrefs: (patch: Partial<ScreenshotPreferences>) => void;
  copiedId: string | null;
  folderError: string | null;
  folderDraft: string;
  setFolderDraft: React.Dispatch<React.SetStateAction<string>>;
  refreshScreenshots: () => void;
  setCustomFolder: (folder: string | null) => Promise<void>;
  captureNow: () => void;
  openScreenshotFile: (filePath: string) => void;
  openScreenshotsFolder: () => void;
  copyScreenshotToClipboard: (id: string, filePath: string) => Promise<void>;
  clipboard: ClipboardStatePayload;
  clipboardPrefs: ClipboardPreferences;
  updateClipboardPrefs: (patch: Partial<ClipboardPreferences>) => void;
  clipboardFeedbackId: string | null;
  triggerClipboardItem: (id: string, autoPaste: boolean) => void;
  togglePinClipboardItem: (id: string) => void;
  deleteClipboardItem: (id: string) => void;
  clearClipboardHistory: (includePinned: boolean) => void;
  setClipboardTracking: (enabled: boolean) => void;
  setClipboardSaveImages: (enabled: boolean) => void;
  setClipboardMaxItems: (maxItems: number) => void;
  dropShelf: DropShelfStatePayload;
  dropShelfPrefs: DropShelfPreferences;
  updateDropShelfPrefs: (patch: Partial<DropShelfPreferences>) => void;
  clearDropShelf: () => void;
  notes: NotesStatePayload;
  notesPrefs: NotesPreferences;
  updateNotesPrefs: (patch: Partial<NotesPreferences>) => void;
  newNoteDraft: string;
  setNewNoteDraft: React.Dispatch<React.SetStateAction<string>>;
  newNoteIsTodo: boolean;
  setNewNoteIsTodo: React.Dispatch<React.SetStateAction<boolean>>;
  addNoteItem: (text: string, isTodo: boolean) => void;
  toggleNoteDone: (id: string) => void;
  toggleNotePin: (id: string) => void;
  deleteNoteItem: (id: string) => void;
  clearCompletedNotes: () => void;
  pomodoro: PomodoroState;
  pomodoroPrefs: PomodoroPreferences;
  updatePomodoroPrefs: (patch: Partial<PomodoroPreferences>) => void;
  weather: WeatherPayload | null;
  weatherPrefs: WeatherPreferences;
  updateWeatherPrefs: (patch: Partial<WeatherPreferences>) => void;
  cityDraft: string;
  setCityDraft: React.Dispatch<React.SetStateAction<string>>;
  refreshWeather: () => void;
  google: GoogleWorkspacePayload;
  googleContacts: GoogleContactsPayload;
  isGoogleSyncing: boolean;
  isRefreshingContacts: boolean;
  refreshGoogle: () => void;
  refreshContacts: () => Promise<void>;
  connectGoogle: () => void;
  disconnectGoogle: () => void;
  resetLocalCredentials: () => Promise<void>;
  saveCredentialsAndConnect: (clientId: string, clientSecret: string) => Promise<void>;
  openUrl: (url: string | null) => void;
  showGoogleModal: boolean;
  setShowGoogleModal: React.Dispatch<React.SetStateAction<boolean>>;
  profileImgFailed: boolean;
  setProfileImgFailed: React.Dispatch<React.SetStateAction<boolean>>;
  oauthClientId: string;
  setOauthClientId: React.Dispatch<React.SetStateAction<string>>;
  oauthClientSecret: string;
  setOauthClientSecret: React.Dispatch<React.SetStateAction<string>>;
  editingOauth: boolean;
  setEditingOauth: React.Dispatch<React.SetStateAction<boolean>>;
  whatsapp: WhatsAppStatePayload;
  whatsappPrefs: WhatsAppPreferences;
  updateWhatsAppPrefs: (patch: Partial<WhatsAppPreferences>) => void;
  refreshWhatsApp: () => void;
  markAllWhatsAppRead: () => void;
  clearAllWhatsApp: () => void;
  openWhatsApp: (messageId?: string | null) => void;
  contactsPrefs: ContactsPreferences;
  updateContactsPrefs: (patch: Partial<ContactsPreferences>) => void;
  quickActions: QuickActionsPayload;
  quickActionsPrefs: QuickActionsPreferences;
  updateQuickActionsPrefs: (patch: Partial<QuickActionsPreferences>) => void;
  quickActionError: string | null;
  quickBusyAction: string | null;
  toggleBluetooth: () => Promise<void>;
  toggleWifi: () => Promise<void>;
  toggleAirplaneMode: () => Promise<void>;
  emptyRecycleBin: () => Promise<void>;
  runSystemAction: (action: string) => Promise<void>;
  sysmon: SysMonPayload | null;
  sysMonPrefs: SysMonPreferences;
  updateSysMonPrefs: (patch: Partial<SysMonPreferences>) => void;
  network: NetworkPayload | null;
  networkPrefs: NetworkPreferences;
  updateNetworkPrefs: (patch: Partial<NetworkPreferences>) => void;
  pingHostDraft: string;
  setPingHostDraft: React.Dispatch<React.SetStateAction<string>>;
  resetNetworkSession: () => void;
  battery: BatteryPayload | null;
  batteryPrefs: BatteryPreferences;
  updateBatteryPrefs: (patch: Partial<BatteryPreferences>) => void;
  profileError: string | null;
  brightnessError: string | null;
  selectPowerProfile: (profile: PowerProfileId) => Promise<void>;
  setBrightnessPercent: (percent: number) => Promise<void>;
  handleSelectSection: (sec: SettingsSection) => void;
}
