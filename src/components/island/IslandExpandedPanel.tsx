import React from "react";
import { motion } from "motion/react";
import type { PluginId } from "../../types/plugins";
import type { getContentMotionProps } from "../../utils/motionPresets";
import { DashboardExpandedCard } from "../plugins/DashboardWidget";
import { MediaExpandedCard } from "../plugins/MediaWidget";
import { SystemTelemetryExpandedCard } from "../plugins/SystemTelemetryWidget";
import { VolumeExpandedCard } from "../plugins/VolumeWidget";
import { WeatherExpandedCard } from "../plugins/WeatherWidget";
import { MeetingsExpandedCard } from "../plugins/MeetingsWidget";
import { ContactsExpandedCard } from "../plugins/WhatsAppWidget";
import { CalendarExpandedCard } from "../plugins/CalendarWidget";
import { DriveExpandedCard } from "../plugins/DriveWidget";
import { FileToolsExpandedCard } from "../plugins/FileToolsWidget";
import { ScreenshotExpandedCard } from "../plugins/ScreenshotWidget";
import { ClipboardDropShelfExpandedCard } from "../plugins/ClipboardDropShelfWidget";
import { QuickActionsExpandedCard } from "../plugins/QuickActionsWidget";
import { SpotlightExpandedCard } from "../plugins/SpotlightWidget";
import { FocusExpandedCard } from "../plugins/FocusWidget";
import { TranslatorExpandedCard } from "../plugins/TranslatorWidget";
import { NewsExpandedCard } from "../plugins/NewsWidget";

export interface IslandExpandedPanelProps {
  activePlugin: PluginId;
  contentMotion: ReturnType<typeof getContentMotionProps>;
  setExpandedInnerEl: (el: HTMLDivElement | null) => void;
  dashboardProps: React.ComponentProps<typeof DashboardExpandedCard>;
  mediaProps: React.ComponentProps<typeof MediaExpandedCard>;
  spotlightProps: React.ComponentProps<typeof SpotlightExpandedCard>;
  volumeProps: React.ComponentProps<typeof VolumeExpandedCard>;
  meetingsProps: React.ComponentProps<typeof MeetingsExpandedCard>;
  calendarProps: React.ComponentProps<typeof CalendarExpandedCard>;
  fileToolsProps: React.ComponentProps<typeof FileToolsExpandedCard>;
  driveProps: React.ComponentProps<typeof DriveExpandedCard>;
  screenshotProps: React.ComponentProps<typeof ScreenshotExpandedCard>;
  clipboardProps: React.ComponentProps<typeof ClipboardDropShelfExpandedCard>;
  notesProps: React.ComponentProps<typeof FocusExpandedCard>;
  translatorProps: React.ComponentProps<typeof TranslatorExpandedCard>;
  newsProps: React.ComponentProps<typeof NewsExpandedCard>;
  weatherProps: React.ComponentProps<typeof WeatherExpandedCard>;
  contactsProps: React.ComponentProps<typeof ContactsExpandedCard>;
  quickActionsProps: React.ComponentProps<typeof QuickActionsExpandedCard>;
  telemetryProps: React.ComponentProps<typeof SystemTelemetryExpandedCard>;
}

export const IslandExpandedPanel: React.FC<IslandExpandedPanelProps> = ({
  activePlugin,
  contentMotion,
  setExpandedInnerEl,
  dashboardProps,
  mediaProps,
  spotlightProps,
  volumeProps,
  meetingsProps,
  calendarProps,
  fileToolsProps,
  driveProps,
  screenshotProps,
  clipboardProps,
  notesProps,
  translatorProps,
  newsProps,
  weatherProps,
  contactsProps,
  quickActionsProps,
  telemetryProps,
}) => {
  return (
    <motion.div
      key={activePlugin}
      ref={setExpandedInnerEl}
      initial={contentMotion.initial}
      animate={contentMotion.animate}
      transition={contentMotion.transition}
      className="w-full px-3.5 pb-3.5 pt-0.5"
    >
      <div className="mb-2 h-px w-full bg-black/10 dark:bg-white/10" />

      {activePlugin === "dashboard" && <DashboardExpandedCard {...dashboardProps} />}
      {activePlugin === "media" && <MediaExpandedCard {...mediaProps} />}
      {activePlugin === "spotlight" && <SpotlightExpandedCard {...spotlightProps} />}
      {activePlugin === "volume" && <VolumeExpandedCard {...volumeProps} />}
      {activePlugin === "meetings" && <MeetingsExpandedCard {...meetingsProps} />}
      {activePlugin === "calendar" && <CalendarExpandedCard {...calendarProps} />}
      {activePlugin === "filetools" && <FileToolsExpandedCard {...fileToolsProps} />}
      {activePlugin === "drive" && <DriveExpandedCard {...driveProps} />}
      {activePlugin === "screenshot" && <ScreenshotExpandedCard {...screenshotProps} />}
      {activePlugin === "clipboard" && <ClipboardDropShelfExpandedCard {...clipboardProps} />}
      {activePlugin === "notes" && <FocusExpandedCard {...notesProps} />}
      {activePlugin === "translator" && <TranslatorExpandedCard {...translatorProps} />}
      {activePlugin === "news" && <NewsExpandedCard {...newsProps} />}
      {activePlugin === "weather" && <WeatherExpandedCard {...weatherProps} />}
      {activePlugin === "whatsapp" && <ContactsExpandedCard {...contactsProps} />}
      {activePlugin === "quickactions" && <QuickActionsExpandedCard {...quickActionsProps} />}
      {activePlugin === "sysmon" && <SystemTelemetryExpandedCard {...telemetryProps} />}
    </motion.div>
  );
};
