import React from "react";
import { WebRadioSettingsCard } from "../WebRadioSettingsCard";
import type { SettingsSectionsContext } from "./context";

export const RadioSettingsSection: React.FC<{
  ctx: SettingsSectionsContext;
}> = ({ ctx }) => {
  if (ctx.activeSection !== "radio") return null;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <h1 className="text-lg font-bold">Radio</h1>
        <p className="text-xs opacity-65">
          Attiva, riordina e personalizza le stazioni Web Radio italiane, gli URL
          di streaming (MP3/AAC/OGG/HLS) e le icone TVITALIA mostrate nella vista
          Radio del widget Media.
        </p>
      </div>

      <WebRadioSettingsCard />
    </div>
  );
};
