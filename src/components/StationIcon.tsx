import React, { useEffect, useState } from "react";
import { WebRadioStation } from "../types/plugins";

interface StationIconProps {
  station: WebRadioStation;
  sizeClass?: string;
  textClass?: string;
  roundedClass?: string;
  fit?: "cover" | "contain";
  surfaceClassName?: string;
}

export const StationIcon: React.FC<StationIconProps> = ({
  station,
  sizeClass = "h-6 w-6",
  textClass = "text-[8px]",
  roundedClass = "rounded-lg",
  fit = "cover",
  surfaceClassName = "bg-black/5 dark:bg-white/8",
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [station.iconUrl]);

  const showImg = Boolean(station.iconUrl && station.iconUrl.trim() && !failed);
  const fitClass = fit === "contain" ? "object-contain" : "object-cover";

  if (showImg) {
    return (
      <div
        className={`${sizeClass} isolate shrink-0 overflow-hidden ${roundedClass} ${surfaceClassName}`}
      >
        <img
          src={station.iconUrl!}
          alt={station.name}
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`block h-full w-full ${roundedClass} ${fitClass}`}
        />
      </div>
    );
  }

  return (
    <div
      style={{ backgroundColor: station.accentHex || "#0ea5e9" }}
      className={`${sizeClass} flex shrink-0 items-center justify-center ${roundedClass} font-extrabold tracking-tight text-white ${textClass}`}
    >
      {station.shortCode.slice(0, 3)}
    </div>
  );
};
