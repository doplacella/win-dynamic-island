import React, { useEffect, useState } from "react";
import { WebRadioStation } from "../types/plugins";

interface StationIconProps {
  station: WebRadioStation;
  sizeClass?: string;
  textClass?: string;
}

export const StationIcon: React.FC<StationIconProps> = ({
  station,
  sizeClass = "h-6 w-6",
  textClass = "text-[8px]",
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [station.iconUrl]);

  const showImg = Boolean(station.iconUrl && station.iconUrl.trim() && !failed);

  if (showImg) {
    return (
      <div
        className={`${sizeClass} shrink-0 overflow-hidden rounded-lg bg-white p-0.5 ring-1 ring-black/10 dark:bg-zinc-900 dark:ring-white/15`}
      >
        <img
          src={station.iconUrl!}
          alt={station.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      style={{ backgroundColor: station.accentHex || "#0ea5e9" }}
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-lg font-extrabold tracking-tight text-white shadow-2xs ${textClass}`}
    >
      {station.shortCode.slice(0, 3)}
    </div>
  );
};
