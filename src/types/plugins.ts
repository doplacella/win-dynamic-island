export type PluginId = "media" | "weather" | "calendar" | "drive";

export interface PluginConfig {
  id: PluginId;
  label: string;
  enabled: boolean;
}

export interface MediaPayload {
  title: string;
  artist: string;
  album: string;
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
  thumbnail: string | null;
}

export type WeatherCondition =
  | "clear"
  | "partly-cloudy"
  | "cloudy"
  | "fog"
  | "rain"
  | "snow"
  | "storm";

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
  meetLink: string | null;
  htmlLink: string | null;
}

export interface DriveFileItem {
  id: string;
  name: string;
  fileType: "folder" | "doc" | "sheet" | "slide" | "pdf" | "file";
  modifiedLabel: string;
  modifiedBy: string | null;
  webViewLink: string | null;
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
