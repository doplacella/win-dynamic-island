import React from "react";
import { PluginId } from "../../types/plugins";

export type SystemSectionId = "bar" | "pills" | "radio" | "appearance" | "automation" | "system" | "about" | "guide";
export type SettingsSection = SystemSectionId | PluginId;

export const WIDGET_GROUPS: { title: string; ids: PluginId[] }[] = [
  {
    title: "Panoramica",
    ids: ["dashboard", "news"],
  },
  {
    title: "Multimedia & Audio",
    ids: ["media", "volume"],
  },
  {
    title: "Produttività & Cloud",
    ids: ["meetings", "calendar", "drive", "clipboard", "filetools", "whatsapp", "notes"],
  },
  {
    title: "Utilità & Cattura",
    ids: ["spotlight", "translator", "screenshot"],
  },
  {
    title: "Sistema & Ambiente",
    ids: ["weather", "quickactions", "sysmon"],
  },
];


export const GoogleBrandIcon: React.FC<{ className?: string }> = ({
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

export const ToggleSwitch: React.FC<{ checked: boolean; size?: "md" | "sm" }> = ({
  checked,
  size = "md",
}) => (
  <span
    className={`relative inline-flex shrink-0 items-center rounded-full transition-colors ${
      size === "sm" ? "h-4 w-7" : "h-5 w-9"
    } ${checked ? "wdi-accent-bg" : "bg-zinc-300 dark:bg-zinc-700"}`}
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

export const SidebarStaticPluginIcon: React.FC<{
  id: PluginId;
  className?: string;
}> = ({ id, className }) => {
  const cls = className ?? "h-4 w-4 shrink-0 text-current";
  switch (id) {
    case "dashboard":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="currentColor"
            fillOpacity="0.14"
            d="M3.34 19a10 10 0 1 1 17.32 0"
          />
          <path strokeLinecap="round" strokeLinejoin="round" d="m12 14 4-4" />
          <circle cx="12" cy="14" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      );
    case "media":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"
          />
        </svg>
      );
    case "volume":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"
          />
        </svg>
      );
    case "meetings":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 10l4.553-2.276A1 1 0 0 1 21 8.618v6.764a1 1 0 0 1-1.447.894L15 14v-4z"
          />
          <rect x="3" y="6" width="12" height="12" rx="2.5" fill="currentColor" fillOpacity="0.14" />
        </svg>
      );
    case "calendar":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <rect x="3" y="4" width="18" height="18" rx="3" fill="currentColor" fillOpacity="0.12" />
          <path strokeLinecap="round" d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      );
    case "filetools":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <rect x="3" y="3" width="8" height="8" rx="2" />
          <rect x="13" y="3" width="8" height="8" rx="2" />
          <rect x="3" y="13" width="8" height="8" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M17 13v8M13 17h8" />
        </svg>
      );
    case "drive":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"
          />
        </svg>
      );
    case "screenshot":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"
          />
          <circle cx="12" cy="13" r="4" fill="currentColor" fillOpacity="0.14" />
        </svg>
      );
    case "clipboard":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"
          />
          <rect x="8" y="2" width="8" height="4" rx="1" fill="currentColor" fillOpacity="0.16" />
          <path strokeLinecap="round" d="M8 12h8M8 16h5" />
        </svg>
      );
    case "notes":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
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
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M17.5 19H9a5 5 0 1 1 .9-9.9A6 6 0 0 1 21 12a4.5 4.5 0 0 1-3.5 7z"
          />
        </svg>
      );
    case "whatsapp":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"
          />
          <circle cx="9" cy="7" r="4" fill="currentColor" fillOpacity="0.14" />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"
          />
        </svg>
      );
    case "translator":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
          <path
            fill="currentColor"
            fillOpacity="0.12"
            d="M4 19.25V4.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2V17H6.25A2.25 2.25 0 0 0 4 19.25Z"
          />
          <path d="M4 19.25A2.25 2.25 0 0 0 6.25 21.5H20Q18.4 19.25 20 17" />
          <path d="M8 2.5V17" />
          <path d="M11.1 13.6 14 5.9l2.9 7.7M12 11.4h4" />
        </svg>
      );
    case "news":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
          <path
            fill="currentColor"
            fillOpacity="0.12"
            d="M4 5.5A1.5 1.5 0 0 1 5.5 4h11A1.5 1.5 0 0 1 18 5.5V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 19V5.5Z"
          />
          <path d="M18 8h1.5A1.5 1.5 0 0 1 21 9.5v8.5a2.5 2.5 0 0 1-2.5 2.5H16" />
          <path d="M7.5 8.5h7M7.5 12h7M7.5 15.5h4.5" />
        </svg>
      );
    case "spotlight":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="7" fill="currentColor" fillOpacity="0.12" />
          <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
        </svg>
      );
    case "quickactions":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"
          />
        </svg>
      );
    case "sysmon":
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <rect x="5" y="5" width="14" height="14" rx="2" />
          <rect x="9" y="9" width="6" height="6" rx="1" fill="currentColor" fillOpacity="0.16" />
          <path
            strokeLinecap="round"
            d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"
          />
        </svg>
      );
  }
};
