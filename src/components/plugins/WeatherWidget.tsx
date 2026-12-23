import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  WeatherCondition,
  WeatherIconStyle,
  WeatherPayload,
  WeatherPreferences,
} from "../../types/plugins";
import { WeatherConditionGraphic } from "../WeatherConditionGraphic";
import { WeatherShaderCanvas } from "./weather/WeatherShaderCanvas";

function formatTemp(tempC: number, unit: "C" | "F"): number {
  if (unit === "F") {
    return Math.round((tempC * 9) / 5 + 32);
  }
  return Math.round(tempC);
}

function formatDurationMinutes(totalMins: number): string {
  const safe = Math.max(0, Math.round(totalMins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${m < 10 ? "0" : ""}${m}m`;
}

function formatShortDate(dateIso: string): string {
  const parts = dateIso.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}`;
  }
  return dateIso;
}

function formatHourShort(hourLabel: string, idx: number): string {
  if (idx === 0) return "Ora";
  const hh = hourLabel.split(":")[0];
  return hh || hourLabel;
}

const WeatherIcon: React.FC<{
  condition: WeatherCondition;
  isDay: boolean;
  className?: string;
}> = ({ condition, isDay, className = "h-4 w-4" }) => {
  switch (condition) {
    case "clear":
      return isDay ? (
        <svg
          className={`${className} text-amber-400`}
          fill="currentColor"
          viewBox="0 0 24 24"
        >
          <circle cx="12" cy="12" r="5" />
          <path
            d="M12 1v2m0 18v2M4.22 4.22l1.42 1.42m12.72 12.72 1.42 1.42M1 12h2m18 0h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg
          className={`${className} text-indigo-300`}
          fill="currentColor"
          viewBox="0 0 24 24"
        >
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      );
    case "partly-cloudy":
      return (
        <svg
          className={`${className} text-amber-300`}
          fill="currentColor"
          viewBox="0 0 24 24"
        >
          <circle cx="9" cy="9" r="4" />
          <path
            className="text-zinc-300 dark:text-zinc-200"
            d="M17.5 19H9a5 5 0 1 1 .9-9.9A6 6 0 0 1 21 12a4.5 4.5 0 0 1-3.5 7z"
          />
        </svg>
      );
    case "rain":
      return (
        <svg
          className={`${className} text-sky-400`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            d="M17.5 15H9a4.5 4.5 0 1 1 .9-8.9A5.5 5.5 0 0 1 20.5 9a4 4 0 0 1-3 6z"
          />
          <path strokeLinecap="round" d="M9 18l-1 3m4-3-1 3m4-3-1 3" />
        </svg>
      );
    case "snow":
      return (
        <svg
          className={`${className} text-cyan-200`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            d="M12 2v20M2 12h20m-2.93-7.07L4.93 19.07m0-14.14 14.14 14.14"
          />
        </svg>
      );
    case "storm":
      return (
        <svg
          className={`${className} text-yellow-400`}
          fill="currentColor"
          viewBox="0 0 24 24"
        >
          <path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" />
        </svg>
      );
    case "fog":
    case "cloudy":
    default:
      return (
        <svg
          className={`${className} text-zinc-400 dark:text-zinc-300`}
          fill="currentColor"
          viewBox="0 0 24 24"
        >
          <path d="M17.5 19H7a5 5 0 0 1-.5-9.97A6.5 6.5 0 0 1 19 10.5a4.5 4.5 0 0 1-1.5 8.5z" />
        </svg>
      );
  }
};

export const WeatherCompact: React.FC<{
  weather: WeatherPayload | null;
  prefs: WeatherPreferences;
}> = ({ weather, prefs }) => {
  if (!weather) {
    return <span className="text-[10.5px] opacity-75">--°</span>;
  }

  return (
    <div className="flex items-center gap-1 font-semibold tabular-nums">
      <WeatherIcon
        condition={weather.condition}
        isDay={weather.isDay}
        className="h-3 w-3"
      />
      <span>{formatTemp(weather.tempC, prefs.unit)}°</span>
    </div>
  );
};

// Sfondo dinamico full-bleed in base alle condizioni meteo attuali
const WeatherConditionBackdrop: React.FC<{
  condition: WeatherCondition;
  isDay: boolean;
  dynamicCanvasEffects?: boolean;
  animationsEnabled?: boolean;
  roundedClassName?: string;
}> = ({
  condition,
  isDay,
  dynamicCanvasEffects = true,
  animationsEnabled = true,
  roundedClassName = "rounded-[20px]",
}) => {
  if (dynamicCanvasEffects) {
    return (
      <WeatherShaderCanvas
        condition={condition}
        isDay={isDay}
        animationsEnabled={animationsEnabled}
        roundedClassName={roundedClassName}
      />
    );
  }

  if (condition === "clear" && isDay) {
    return (
      <div
        className={`pointer-events-none absolute inset-0 overflow-hidden ${roundedClassName} bg-linear-to-br from-sky-400/28 via-amber-300/22 to-orange-400/28 dark:from-sky-500/25 dark:via-amber-500/20 dark:to-orange-500/22`}
      >
        <motion.div
          animate={{ scale: [1, 1.16, 1], opacity: [0.55, 0.85, 0.55] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -top-6 -right-6 h-28 w-28 rounded-full bg-amber-400/35 blur-2xl"
        />
      </div>
    );
  }

  if (condition === "clear" && !isDay) {
    return (
      <div
        className={`pointer-events-none absolute inset-0 overflow-hidden ${roundedClassName} bg-linear-to-br from-indigo-950/82 via-slate-900/78 to-blue-950/82`}
      >
        {[
          { top: "18%", left: "16%", delay: 0 },
          { top: "28%", left: "66%", delay: 0.9 },
          { top: "22%", left: "82%", delay: 1.4 },
          { top: "58%", left: "74%", delay: 1.7 },
          { top: "70%", left: "28%", delay: 0.5 },
        ].map((st, idx) => (
          <motion.span
            key={idx}
            animate={{ opacity: [0.25, 0.95, 0.25] }}
            transition={{
              duration: 2.6,
              repeat: Infinity,
              delay: st.delay,
              ease: "easeInOut",
            }}
            style={{ top: st.top, left: st.left }}
            className="absolute h-1 w-1 rounded-full bg-white"
          />
        ))}
      </div>
    );
  }

  if (condition === "rain" || condition === "storm") {
    return (
      <div
        className={`pointer-events-none absolute inset-0 overflow-hidden ${roundedClassName} ${
          condition === "storm"
            ? "bg-linear-to-br from-slate-800/60 via-purple-950/50 to-slate-900/65"
            : "bg-linear-to-br from-slate-500/28 via-sky-700/25 to-blue-900/30"
        }`}
      >
        {[10, 26, 44, 62, 78, 90].map((leftPct, idx) => (
          <motion.span
            key={idx}
            animate={{ y: [-18, 190], opacity: [0, 0.72, 0] }}
            transition={{
              duration: 1.05 + (idx % 3) * 0.2,
              repeat: Infinity,
              delay: idx * 0.2,
              ease: "linear",
            }}
            style={{ left: `${leftPct}%`, top: 0 }}
            className="absolute h-3.5 w-[1.5px] -rotate-12 rounded-full bg-sky-300/75"
          />
        ))}
        {condition === "storm" && (
          <motion.div
            animate={{ opacity: [0, 0, 0.3, 0, 0.16, 0] }}
            transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
            className="absolute inset-0 bg-amber-200/25"
          />
        )}
      </div>
    );
  }

  if (condition === "snow") {
    return (
      <div
        className={`pointer-events-none absolute inset-0 overflow-hidden ${roundedClassName} bg-linear-to-br from-sky-300/30 via-cyan-200/22 to-indigo-300/28 dark:from-sky-900/45 dark:via-cyan-900/35 dark:to-indigo-950/45`}
      >
        {[12, 30, 50, 68, 86].map((leftPct, idx) => (
          <motion.span
            key={idx}
            animate={{
              y: [-10, 185],
              x: [0, idx % 2 === 0 ? 7 : -7, 0],
              opacity: [0, 0.9, 0],
            }}
            transition={{
              duration: 2.8 + idx * 0.35,
              repeat: Infinity,
              delay: idx * 0.4,
              ease: "easeInOut",
            }}
            style={{ left: `${leftPct}%`, top: 0 }}
            className="absolute h-1.5 w-1.5 rounded-full bg-white shadow-xs"
          />
        ))}
      </div>
    );
  }

  // Nuvoloso / Poco nuvoloso / Nebbia
  return (
    <div
      className={`pointer-events-none absolute inset-0 overflow-hidden ${roundedClassName} ${
        condition === "partly-cloudy" && isDay
          ? "bg-linear-to-br from-sky-400/26 via-slate-300/20 to-amber-300/22 dark:from-sky-900/40 dark:via-slate-800/45 dark:to-amber-900/22"
          : "bg-linear-to-br from-slate-400/25 via-zinc-400/20 to-slate-500/28 dark:from-slate-800/55 dark:via-zinc-800/50 dark:to-slate-900/60"
      }`}
    >
      <motion.div
        animate={{ x: [-14, 18, -14] }}
        transition={{ duration: 7.5, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -top-4 left-6 h-16 w-44 rounded-full bg-white/25 blur-xl dark:bg-white/10"
      />
      <motion.div
        animate={{ x: [14, -14, 14] }}
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        className="absolute bottom-2 right-8 h-14 w-36 rounded-full bg-white/20 blur-xl dark:bg-white/8"
      />
    </div>
  );
};

function resolveDayPhaseLabel(
  nowMins: number,
  sunriseMins: number,
  sunsetMins: number
): string {
  const dawnStart = Math.max(0, sunriseMins - 45);
  const dawnEnd = sunriseMins + 45;
  const duskStart = Math.max(0, sunsetMins - 45);
  const duskEnd = Math.min(1439, sunsetMins + 45);
  const solarNoon = Math.round((sunriseMins + sunsetMins) / 2);

  if (nowMins >= dawnStart && nowMins <= dawnEnd) return "Alba";
  if (nowMins > dawnEnd && nowMins < solarNoon - 45) return "Mattina";
  if (nowMins >= solarNoon - 45 && nowMins < duskStart) return "Pomeriggio";
  if (nowMins >= duskStart && nowMins <= duskEnd) return "Tramonto";
  if (nowMins > duskEnd && nowMins <= Math.min(1439, duskEnd + 55)) {
    return "Crepuscolo";
  }
  return "Notte";
}

interface WeatherExpandedCardProps {
  weather: WeatherPayload | null;
  prefs: WeatherPreferences;
  iconStyle?: WeatherIconStyle;
  dynamicCanvasEffects?: boolean;
  animationsEnabled?: boolean;
  onRefresh: () => void;
  onSelectCity?: (city: string) => void;
}

export const WeatherExpandedCard: React.FC<WeatherExpandedCardProps> = ({
  weather,
  prefs,
  iconStyle = "classic",
  dynamicCanvasEffects = true,
  animationsEnabled = true,
  onRefresh,
  onSelectCity,
}) => {
  const [viewMode, setViewMode] = useState<"today" | "7days">("today");
  const savedCities = (prefs.savedCities ?? []).slice(0, 3);
  const hourlyList = (weather?.hourly ?? []).slice(0, 12);
  const dailyList = (weather?.daily ?? []).slice(0, 7);

  const condition = weather?.condition ?? "partly-cloudy";
  const isDay = weather?.isDay ?? true;
  const isNightClear = condition === "clear" && !isDay;

  const sunriseMins = weather?.sunriseMinutes ?? 6 * 60 + 30;
  const sunsetMins = weather?.sunsetMinutes ?? 18 * 60 + 30;
  const nowMins = weather?.cityTimeMinutes ?? 12 * 60;

  const dayPhaseLabel = useMemo(
    () => resolveDayPhaseLabel(nowMins, sunriseMins, sunsetMins),
    [nowMins, sunriseMins, sunsetMins]
  );

  const currentPrecipProb = useMemo(() => {
    if (hourlyList.length === 0) return null;
    return Math.round(hourlyList[0].precipitationProb);
  }, [hourlyList]);

  const weekTempRange = useMemo(() => {
    if (dailyList.length === 0) {
      return { min: 0, span: 1 };
    }
    const min = Math.min(...dailyList.map((d) => d.minTempC));
    const max = Math.max(...dailyList.map((d) => d.maxTempC));
    return { min, span: Math.max(1, max - min) };
  }, [dailyList]);

  // Mini arco solare compatto integrato nell'hero (preserva Alba -> Tramonto senza spezzare la card)
  const sunArcGeometry = useMemo(() => {
    const daySpan = Math.max(60, sunsetMins - sunriseMins);
    const isSunAboveHorizon = nowMins >= sunriseMins && nowMins <= sunsetMins;
    const t = isSunAboveHorizon
      ? (nowMins - sunriseMins) / daySpan
      : nowMins < sunriseMins
      ? 0
      : 1;

    const cx = 58;
    const cy = 33;
    const rx = 44;
    const ry = 25;
    const theta = Math.PI * (1 - t);
    const sunX = cx + rx * Math.cos(theta);
    const sunY = cy - ry * Math.sin(theta);

    const steps = 18;
    const maxStep = Math.max(1, Math.round(t * steps));
    const pathPts: string[] = [];
    for (let s = 0; s <= maxStep; s++) {
      const frac = (s / steps) * t;
      const a = Math.PI * (1 - frac);
      pathPts.push(
        `${s === 0 ? "M" : "L"} ${(cx + rx * Math.cos(a)).toFixed(1)} ${(
          cy -
          ry * Math.sin(a)
        ).toFixed(1)}`
      );
    }

    return {
      isSunAboveHorizon,
      t,
      sunX,
      sunY,
      traversedPath: pathPts.join(" "),
      daylightText: formatDurationMinutes(daySpan),
    };
  }, [nowMins, sunriseMins, sunsetMins]);

  const subtleBtnClass = isNightClear
    ? "bg-white/15 text-white hover:bg-white/25"
    : "bg-black/10 text-zinc-900 hover:bg-black/15 dark:bg-white/15 dark:text-white dark:hover:bg-white/25";

  const cityChips =
    savedCities.length > 0 && onSelectCity ? (
      <div className="relative z-10 mt-1 flex flex-wrap items-center gap-1">
        {savedCities.map((cityName) => {
          const active =
            (prefs.city || "").trim().toLowerCase() ===
            cityName.trim().toLowerCase();
          return (
            <button
              key={cityName}
              type="button"
              onClick={() => onSelectCity(cityName)}
              className={`rounded-md px-1.5 py-0.2 text-[8px] font-bold transition cursor-pointer ${
                active ? "wdi-accent-solid shadow-2xs" : subtleBtnClass
              }`}
            >
              {cityName}
            </button>
          );
        })}
      </div>
    ) : null;

  const panelShellClass = `relative flex min-w-0 flex-col overflow-hidden rounded-[20px] p-3 ${
    isNightClear ? "text-white" : "text-zinc-950 dark:text-white"
  }`;

  const readabilityScrimClass = isNightClear
    ? "pointer-events-none absolute inset-0 rounded-[20px] bg-linear-to-b from-slate-950/10 via-slate-950/24 to-slate-950/42"
    : "pointer-events-none absolute inset-0 rounded-[20px] bg-linear-to-b from-white/14 via-white/24 to-white/38 dark:from-slate-950/10 dark:via-slate-950/24 dark:to-slate-950/42";

  const headerBar = (isSevenDays: boolean) => (
    <div className="relative z-10 flex items-center justify-between gap-2">
      {/* Sinistra: città, fase giorno (es. ALBA) + pulsanti 7 giorni e Aggiorna subito accanto */}
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="truncate text-[11.5px] font-bold tracking-tight">
          {weather ? weather.city : "Meteo..."}
        </span>
        <span
          className={`shrink-0 rounded-full px-1.5 py-0.2 text-[8px] font-bold uppercase tracking-wide ${
            isNightClear
              ? "bg-white/15 text-indigo-100"
              : "bg-black/10 text-zinc-700 dark:bg-white/14 dark:text-zinc-200"
          }`}
        >
          {isSevenDays ? "7 giorni" : dayPhaseLabel}
        </span>

        <button
          type="button"
          onClick={() => setViewMode(isSevenDays ? "today" : "7days")}
          title={
            isSevenDays
              ? "Torna al meteo di oggi e alle prossime 12 ore"
              : "Mostra previsioni a 7 giorni"
          }
          aria-label={
            isSevenDays
              ? "Torna al meteo di oggi"
              : "Mostra previsioni a 7 giorni"
          }
          className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[8.5px] font-bold transition cursor-pointer ${subtleBtnClass}`}
        >
          {isSevenDays ? (
            <>
              <svg
                className="h-2.5 w-2.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              <span>Oggi</span>
            </>
          ) : (
            <>
              <svg
                className="h-2.5 w-2.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                viewBox="0 0 24 24"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <path strokeLinecap="round" d="M16 2v4M8 2v4M3 10h18" />
              </svg>
              <span>7 giorni</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onRefresh}
          title="Aggiorna meteo"
          aria-label="Aggiorna meteo"
          className={`shrink-0 rounded-full p-1 opacity-80 transition hover:opacity-100 cursor-pointer ${
            isNightClear
              ? "hover:bg-white/15"
              : "hover:bg-black/10 dark:hover:bg-white/15"
          }`}
        >
          <svg
            className="h-3 w-3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0 0 19.95 13M18.36 5.64A9 9 0 0 0 4.05 11"
            />
          </svg>
        </button>
      </div>

      {/* Destra: indicatori Alba e Tramonto ingranditi con icone orizzonte dedicate */}
      <div
        title={`Durata luce diurna: ${sunArcGeometry.daylightText}`}
        className={`flex shrink-0 items-center gap-2 rounded-full px-2.5 py-1 backdrop-blur-xs ${
          isNightClear
            ? "bg-white/12 text-white"
            : "bg-black/7 text-zinc-900 dark:bg-white/12 dark:text-white"
        }`}
      >
        <div className="flex items-center gap-1.5">
          <svg
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-amber-500 drop-shadow-2xs dark:text-amber-300"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" d="M3 18h18" />
            <path
              fill="currentColor"
              fillOpacity="0.28"
              d="M7 18a5 5 0 0 1 10 0"
            />
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v5M9.5 6.5 12 4l2.5 2.5" />
            <path strokeLinecap="round" d="M5.2 12.2 6.6 13.6M18.8 12.2l-1.4 1.4" />
          </svg>
          <div className="leading-none">
            <div className="text-[7px] font-bold uppercase tracking-wider opacity-65">
              Alba
            </div>
            <div className="mt-0.5 text-[11px] font-extrabold tabular-nums">
              {weather?.sunrise ?? "06:30"}
            </div>
          </div>
        </div>

        <span
          aria-hidden="true"
          className={`h-5 w-px ${
            isNightClear ? "bg-white/20" : "bg-current/15"
          }`}
        />

        <div className="flex items-center gap-1.5">
          <svg
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-orange-500 drop-shadow-2xs dark:text-orange-300"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" d="M3 18h18" />
            <path
              fill="currentColor"
              fillOpacity="0.28"
              d="M7 18a5 5 0 0 1 10 0"
            />
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9V4M9.5 6.5 12 9l2.5-2.5" />
            <path strokeLinecap="round" d="M5.2 12.2 6.6 13.6M18.8 12.2l-1.4 1.4" />
          </svg>
          <div className="leading-none">
            <div className="text-[7px] font-bold uppercase tracking-wider opacity-65">
              Tramonto
            </div>
            <div className="mt-0.5 text-[11px] font-extrabold tabular-nums">
              {weather?.sunset ?? "18:30"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (viewMode === "7days") {
    return (
      <div onClick={(e) => e.stopPropagation()}>
        <div className={panelShellClass}>
          <WeatherConditionBackdrop
            condition={condition}
            isDay={isDay}
            dynamicCanvasEffects={dynamicCanvasEffects}
            animationsEnabled={animationsEnabled}
            roundedClassName="rounded-[20px]"
          />
          <div aria-hidden="true" className={readabilityScrimClass} />

          {headerBar(true)}
          {cityChips}

          {dailyList.length === 0 ? (
            <div className="relative z-10 my-4 rounded-xl border border-dashed border-current/20 px-3 py-4 text-center text-[10px] font-medium opacity-80">
              Previsioni a 7 giorni non ancora disponibili. Premi Aggiorna.
            </div>
          ) : (
            <div className="relative z-10 mt-2.5 divide-y divide-current/10">
              {dailyList.map((d, idx) => {
                const startPct = Math.max(
                  0,
                  Math.min(
                    100,
                    ((d.minTempC - weekTempRange.min) / weekTempRange.span) * 100
                  )
                );
                const rawWidthPct =
                  ((d.maxTempC - d.minTempC) / weekTempRange.span) * 100;
                const widthPct = Math.min(100 - startPct, Math.max(8, rawWidthPct));

                return (
                  <div
                    key={d.dateIso}
                    className={`flex items-center gap-2 px-1 py-1 text-[9.5px] ${
                      idx === 0 ? "font-semibold" : ""
                    }`}
                  >
                    <div className="flex w-21.5 shrink-0 items-baseline gap-1 truncate">
                      <span
                        className={`truncate ${
                          idx === 0 ? "font-extrabold" : "font-bold"
                        }`}
                      >
                        {d.dayLabel}
                      </span>
                      <span className="shrink-0 text-[8px] tabular-nums opacity-65">
                        {formatShortDate(d.dateIso)}
                      </span>
                    </div>

                    <WeatherConditionGraphic
                      condition={d.condition}
                      isDay
                      style={iconStyle}
                      animated={false}
                      className="h-5 w-5 shrink-0"
                    />

                    <span className="min-w-0 flex-1 truncate text-[9px] opacity-85">
                      {d.conditionLabel}
                    </span>

                    <span className="w-7 shrink-0 text-right font-semibold tabular-nums opacity-70">
                      {formatTemp(d.minTempC, prefs.unit)}°
                    </span>

                    <div
                      className={`relative h-1 w-20 shrink-0 overflow-hidden rounded-full ${
                        isNightClear
                          ? "bg-white/18"
                          : "bg-black/14 dark:bg-white/16"
                      }`}
                    >
                      <div
                        className="absolute top-0 h-full rounded-full bg-linear-to-r from-sky-400 via-amber-300 to-orange-500"
                        style={{
                          left: `${startPct.toFixed(1)}%`,
                          width: `${widthPct.toFixed(1)}%`,
                        }}
                      />
                    </div>

                    <span className="w-7 shrink-0 text-right font-extrabold tabular-nums">
                      {formatTemp(d.maxTempC, prefs.unit)}°
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div onClick={(e) => e.stopPropagation()}>
      <div className={panelShellClass}>
        <WeatherConditionBackdrop
          condition={condition}
          isDay={isDay}
          dynamicCanvasEffects={dynamicCanvasEffects}
          animationsEnabled={animationsEnabled}
          roundedClassName="rounded-[20px]"
        />
        <div aria-hidden="true" className={readabilityScrimClass} />

        {headerBar(false)}
        {cityChips}

        {/* HERO: temperatura + condizione a sinistra, metriche e arco solare a destra */}
        <div className="relative z-10 mt-2.5 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {weather && (
              <WeatherConditionGraphic
                condition={weather.condition}
                isDay={weather.isDay}
                style={iconStyle}
                className={`${
                  iconStyle === "meteocons" ? "h-12 w-12" : "h-11 w-11"
                } shrink-0 drop-shadow-sm`}
              />
            )}
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-[32px] font-extrabold leading-none tracking-tight tabular-nums">
                  {weather
                    ? `${formatTemp(weather.tempC, prefs.unit)}°${prefs.unit}`
                    : "--°"}
                </span>
                {weather && (
                  <span className="truncate text-[9.5px] font-semibold opacity-70 tabular-nums">
                    Percepita {formatTemp(weather.apparentTempC, prefs.unit)}°
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[10px] font-semibold opacity-85">
                <span>{weather ? weather.conditionLabel : "Open-Meteo"}</span>
                {prefs.showMinMax && weather && (
                  <span className="tabular-nums opacity-85">
                    Max {formatTemp(weather.maxTempC, prefs.unit)}° · Min{" "}
                    {formatTemp(weather.minTempC, prefs.unit)}°
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {/* Arco solare potenziato con gradiente caldo, alone morbido e ancore alba/tramonto */}
            <div
              title={`Alba ${weather?.sunrise ?? "06:30"} · Tramonto ${weather?.sunset ?? "18:30"} (${sunArcGeometry.daylightText})`}
              className="flex flex-col items-center"
            >
              <svg viewBox="0 0 116 42" className="h-10.5 w-28 overflow-visible">
                <defs>
                  <linearGradient id="wdi-weather-sun-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#fde047" />
                    <stop offset="52%" stopColor="#f59e0b" />
                    <stop offset="100%" stopColor="#f97316" />
                  </linearGradient>
                  <radialGradient id="wdi-weather-sun-glow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#fde047" stopOpacity="0.85" />
                    <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <line
                  x1="6"
                  y1="33"
                  x2="110"
                  y2="33"
                  stroke="currentColor"
                  strokeOpacity="0.28"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
                <path
                  d="M 14 33 A 44 25 0 0 1 102 33"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.24"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="14" cy="33" r="2.2" fill="#f59e0b" />
                <circle cx="102" cy="33" r="2.2" fill="#f97316" />
                {sunArcGeometry.isSunAboveHorizon && sunArcGeometry.t > 0.01 && (
                  <path
                    d={sunArcGeometry.traversedPath}
                    fill="none"
                    stroke="url(#wdi-weather-sun-grad)"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                )}
                {sunArcGeometry.isSunAboveHorizon ? (
                  <>
                    <circle
                      cx={sunArcGeometry.sunX}
                      cy={sunArcGeometry.sunY}
                      r="9.5"
                      fill="url(#wdi-weather-sun-glow)"
                    />
                    <circle
                      cx={sunArcGeometry.sunX}
                      cy={sunArcGeometry.sunY}
                      r="4.2"
                      fill="#fef08a"
                      stroke="#ffffff"
                      strokeWidth="1.2"
                    />
                  </>
                ) : (
                  <>
                    <circle cx="48" cy="14" r="0.9" fill="currentColor" fillOpacity="0.65" />
                    <circle cx="69" cy="12" r="0.7" fill="currentColor" fillOpacity="0.55" />
                    <path
                      d="M 60 11.5 A 5.4 5.4 0 1 0 62.5 20.5 A 4.4 4.4 0 1 1 60 11.5 Z"
                      fill="currentColor"
                      fillOpacity="0.88"
                    />
                  </>
                )}
              </svg>
              <span className="mt-0.5 text-[8.5px] font-bold tabular-nums opacity-75">
                {sunArcGeometry.daylightText} di luce
              </span>
            </div>

            {/* Stack metriche borderless */}
            {(prefs.showWind || prefs.showHumidity || currentPrecipProb !== null) &&
              weather && (
                <div className="flex flex-col items-end gap-0.5 text-[9.5px] font-bold tabular-nums opacity-90">
                  {prefs.showWind && (
                    <span className="flex items-center gap-1" title="Vento">
                      <svg
                        className="h-2.5 w-2.5 opacity-75"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.1"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          d="M9.6 4.6A2 2 0 1 1 11 8H2m10.6 11.4A2 2 0 1 0 14 16H2m15.7-8.3A2.5 2.5 0 1 1 19.5 12H2"
                        />
                      </svg>
                      <span>{Math.round(weather.windKmh)} km/h</span>
                    </span>
                  )}
                  {currentPrecipProb !== null && (
                    <span
                      className="flex items-center gap-1"
                      title="Probabilità di precipitazioni nell'ora corrente"
                    >
                      <svg
                        className="h-2.5 w-2.5 text-sky-600 dark:text-sky-300"
                        fill="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
                      </svg>
                      <span>{currentPrecipProb}%</span>
                    </span>
                  )}
                  {prefs.showHumidity && (
                    <span className="flex items-center gap-1" title="Umidità relativa">
                      <svg
                        className="h-2.5 w-2.5 opacity-75"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.1"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          d="M3 12c2-2.5 4-2.5 6 0s4 2.5 6 0 4-2.5 6 0"
                        />
                      </svg>
                      <span>{weather.humidity}%</span>
                    </span>
                  )}
                </div>
              )}
          </div>
        </div>

        {/* Striscia oraria prossime 12 ore */}
        <div className="relative z-10 mt-3 border-t border-current/12 pt-2">
          {hourlyList.length === 0 ? (
            <div className="py-1.5 text-center text-[9.5px] font-medium opacity-70">
              Previsioni orarie in aggiornamento...
            </div>
          ) : (
            <div className="grid grid-cols-12 gap-0.5 text-center">
              {hourlyList.map((item, idx) => {
                const showRain = item.precipitationProb > 0;
                return (
                  <div
                    key={item.timeIso}
                    title={`${item.hourLabel} · ${item.conditionLabel} · ${formatTemp(item.tempC, prefs.unit)}°${prefs.unit}${
                      showRain ? ` · Pioggia ${item.precipitationProb}%` : ""
                    }`}
                    className={`flex min-w-0 flex-col items-center gap-0.5 rounded-lg py-1 ${
                      idx === 0
                        ? isNightClear
                          ? "bg-white/14"
                          : "bg-black/7 dark:bg-white/11"
                        : ""
                    }`}
                  >
                    <span
                      className={`text-[8px] tabular-nums leading-none ${
                        idx === 0 ? "font-extrabold" : "font-semibold opacity-65"
                      }`}
                    >
                      {formatHourShort(item.hourLabel, idx)}
                    </span>
                    <WeatherConditionGraphic
                      condition={item.condition}
                      isDay={item.isDay}
                      style={iconStyle}
                      animated={false}
                      className={`${
                        iconStyle === "meteocons" ? "h-5 w-5" : "h-4 w-4"
                      } shrink-0`}
                    />
                    <span className="text-[9px] font-bold tabular-nums leading-none">
                      {formatTemp(item.tempC, prefs.unit)}°
                    </span>
                    <span
                      className={`text-[7.5px] font-bold tabular-nums leading-none ${
                        showRain
                          ? isNightClear
                            ? "text-sky-300"
                            : "text-sky-700 dark:text-sky-300"
                          : "opacity-0"
                      }`}
                    >
                      {item.precipitationProb}%
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
