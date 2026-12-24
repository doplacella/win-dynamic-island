import React from "react";
import type { SettingsSectionsContext } from "./context";
import { DashboardSettingsSection } from "./utilities/DashboardSettingsSection";
import { ScreenshotSettingsSection } from "./utilities/ScreenshotSettingsSection";
import { ClipboardDropShelfSettingsSection } from "./utilities/ClipboardDropShelfSettingsSection";
import { FocusSettingsSection } from "./utilities/FocusSettingsSection";
import { WeatherSettingsSection } from "./utilities/WeatherSettingsSection";
import { ContactsSettingsSection } from "./utilities/ContactsSettingsSection";
import { SpotlightSettingsSection } from "./utilities/SpotlightSettingsSection";
import { TranslatorSettingsSection } from "./utilities/TranslatorSettingsSection";
import { NewsSettingsSection } from "./utilities/NewsSettingsSection";
import { QuickActionsSettingsSection } from "./utilities/QuickActionsSettingsSection";

export const UtilitiesSystemSettings: React.FC<{ ctx: SettingsSectionsContext }> = ({
  ctx,
}) => {
  return (
    <>
      <DashboardSettingsSection ctx={ctx} />
      <ScreenshotSettingsSection ctx={ctx} />
      <ClipboardDropShelfSettingsSection ctx={ctx} />
      <FocusSettingsSection ctx={ctx} />
      <WeatherSettingsSection ctx={ctx} />
      <ContactsSettingsSection ctx={ctx} />
      <SpotlightSettingsSection ctx={ctx} />
      <TranslatorSettingsSection ctx={ctx} />
      <NewsSettingsSection ctx={ctx} />
      <QuickActionsSettingsSection ctx={ctx} />
    </>
  );
};
