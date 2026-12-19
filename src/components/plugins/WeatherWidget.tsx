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

// Sfondo dinamico della sezione sinistra in base alle condizioni meteo attuali
const WeatherConditionBackdrop: React.FC<{
  condition: WeatherCondition;
  isDay: boolean;
  dynamicCanvasEffects?: boolean;
  animationsEnabled?: boolean;
}> = ({
  condition,
  isDay,
  dynamicCanvasEffects = true,
  animationsEnabled = true,
}) => {
  if (dynamicCanvasEffects) {
    return (
      <WeatherShaderCanvas
        condition={condition}
        isDay={isDay}
        animationsEnabled={animationsEnabled}
      />
    );
  }

  if (condition === "clear" && isDay) {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl bg-gradient-to-br from-sky-400/28 via-amber-300/22 to-orange-400/28 dark:from-sky-500/25 dark:via-amber-500/20 dark:to-orange-500/22">
        <motion.div
          animate={{ scale: [1, 1.16, 1], opacity: [0.55, 0.85, 0.55] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -top-6 -right-6 h-24 w-24 rounded-full bg-amber-400/35 blur-xl"
        />
      </div>
    );
  }

  if (condition === "clear" && !isDay) {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl bg-gradient-to-br from-indigo-950/75 via-slate-900/70 to-blue-950/75">
        {[
          { top: "18%", left: "22%", delay: 0 },
          { top: "30%", left: "68%", delay: 0.9 },
          { top: "62%", left: "78%", delay: 1.7 },
          { top: "72%", left: "34%", delay: 0.5 },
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
        className={`pointer-events-none absolute inset-0 overflow-hidden rounded-xl ${
          condition === "storm"
            ? "bg-gradient-to-br from-slate-800/55 via-purple-950/45 to-slate-900/60"
            : "bg-gradient-to-br from-slate-500/28 via-sky-700/25 to-blue-900/30"
        }`}
      >
        {[14, 32, 52, 70, 86].map((leftPct, idx) => (
          <motion.span
            key={idx}
            animate={{ y: [-18, 128], opacity: [0, 0.75, 0] }}
            transition={{
              duration: 1.05 + (idx % 3) * 0.2,
              repeat: Infinity,
              delay: idx * 0.22,
              ease: "linear",
            }}
            style={{ left: `${leftPct}%`, top: 0 }}
            className="absolute h-3.5 w-[1.5px] -rotate-12 rounded-full bg-sky-300/75"
          />
        ))}
        {condition === "storm" && (
          <motion.div
            animate={{ opacity: [0, 0, 0.35, 0, 0.2, 0] }}
            transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
            className="absolute inset-0 bg-amber-200/30"
          />
        )}
      </div>
    );
  }

  if (condition === "snow") {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl bg-gradient-to-br from-sky-300/30 via-cyan-200/22 to-indigo-300/28 dark:from-sky-900/45 dark:via-cyan-900/35 dark:to-indigo-950/45">
        {[16, 38, 60, 80].map((leftPct, idx) => (
          <motion.span
            key={idx}
            animate={{
              y: [-10, 122],
              x: [0, idx % 2 === 0 ? 6 : -6, 0],
              opacity: [0, 0.9, 0],
            }}
            transition={{
              duration: 2.8 + idx * 0.35,
              repeat: Infinity,
              delay: idx * 0.45,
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
      className={`pointer-events-none absolute inset-0 overflow-hidden rounded-xl ${
        condition === "partly-cloudy" && isDay
          ? "bg-gradient-to-br from-sky-400/24 via-slate-300/22 to-amber-300/20 dark:from-sky-900/35 dark:via-slate-800/45 dark:to-amber-900/20"
          : "bg-gradient-to-br from-slate-400/25 via-zinc-400/20 to-slate-500/28 dark:from-slate-800/55 dark:via-zinc-800/50 dark:to-slate-900/60"
      }`}
    >
      <motion.div
        animate={{ x: [-12, 14, -12] }}
        transition={{ duration: 7.5, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -top-3 left-2 h-14 w-28 rounded-full bg-white/25 blur-lg dark:bg-white/10"
      />
      <motion.div
        animate={{ x: [12, -10, 12] }}
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        className="absolute bottom-1 right-1 h-12 w-24 rounded-full bg-white/20 blur-lg dark:bg-white/8"
      />
    </div>
  );
};

interface DayPhaseStyle {
  label: string;
  gradientClass: string;
  isNightSky: boolean;
}

function resolveTimeOfDayStyle(
  nowMins: number,
  sunriseMins: number,
  sunsetMins: number
): DayPhaseStyle {
  const dawnStart = Math.max(0, sunriseMins - 45);
  const dawnEnd = sunriseMins + 45;
  const duskStart = Math.max(0, sunsetMins - 45);
  const duskEnd = Math.min(1439, sunsetMins + 45);
  const solarNoon = Math.round((sunriseMins + sunsetMins) / 2);

  if (nowMins >= dawnStart && nowMins <= dawnEnd) {
    return {
      label: "Alba",
      gradientClass:
        "bg-gradient-to-br from-[#2d1e46] via-[#a34e6d] to-[#f4a261] text-white",
      isNightSky: false,
    };
  }
  if (nowMins > dawnEnd && nowMins < solarNoon - 45) {
    return {
      label: "Mattina",
      gradientClass:
        "bg-gradient-to-br from-[#1b6ca8] via-[#4ea8de] to-[#90e0ef] text-white",
      isNightSky: false,
    };
  }
  if (nowMins >= solarNoon - 45 && nowMins < duskStart) {
    return {
      label: "Pomeriggio",
      gradientClass:
        "bg-gradient-to-br from-[#0284c7] via-[#38bdf8] to-[#7dd3fc] text-white",
      isNightSky: false,
    };
  }
  if (nowMins >= duskStart && nowMins <= duskEnd) {
    return {
      label: "Tramonto",
      gradientClass:
        "bg-gradient-to-br from-[#231942] via-[#be4b66] to-[#f77f00] text-white",
      isNightSky: false,
    };
  }
  if (nowMins > duskEnd && nowMins <= Math.min(1439, duskEnd + 55)) {
    return {
      label: "Crepuscolo",
      gradientClass:
        "bg-gradient-to-br from-[#121636] via-[#27295c] to-[#4a306d] text-white",
      isNightSky: true,
    };
  }
  return {
    label: "Notte",
    gradientClass:
      "bg-gradient-to-br from-[#070b1e] via-[#10183b] to-[#1b2252] text-white",
    isNightSky: true,
  };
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
  const dailyList = (weather?.daily ?? []).slice(0, 7);
  const hasFooterItems =
    prefs.showMinMax || prefs.showHumidity || prefs.showWind;

  const condition = weather?.condition ?? "partly-cloudy";
  const isDay = weather?.isDay ?? true;
  const isNightClearLeft = condition === "clear" && !isDay;

  const sunriseMins = weather?.sunriseMinutes ?? 6 * 60 + 30;
  const sunsetMins = weather?.sunsetMinutes ?? 18 * 60 + 30;
  const nowMins = weather?.cityTimeMinutes ?? 12 * 60;

  const dayPhase = useMemo(
    () => resolveTimeOfDayStyle(nowMins, sunriseMins, sunsetMins),
    [nowMins, sunriseMins, sunsetMins]
  );

  const weekTempRange = useMemo(() => {
    if (dailyList.length === 0) {
      return { min: 0, span: 1 };
    }
    const min = Math.min(...dailyList.map((d) => d.minTempC));
    const max = Math.max(...dailyList.map((d) => d.maxTempC));
    return { min, span: Math.max(1, max - min) };
  }, [dailyList]);

  // Calcolo posizione del Sole lungo l'arco diurno (0 = Alba a sinistra, 0.5 = Zenit, 1 = Tramonto a destra)
  const sunArcGeometry = useMemo(() => {
    const daySpan = Math.max(60, sunsetMins - sunriseMins);
    const isSunAboveHorizon = nowMins >= sunriseMins && nowMins <= sunsetMins;

    // Parametro t in [0..1] lungo l'arco superiore
    const t = isSunAboveHorizon
      ? (nowMins - sunriseMins) / daySpan
      : nowMins < sunriseMins
      ? 0
      : 1;

    // Coordinate SVG su viewBox 0 0 180 76
    // Arco semicircolare da (20, 62) a (160, 62) con vertice a (90, 14)
    const cx = 90;
    const cy = 62;
    const rx = 70;
    const ry = 48;
    const theta = Math.PI * (1 - t); // PI -> 0
    const sunX = cx + rx * Math.cos(theta);
    const sunY = cy - ry * Math.sin(theta);

    // Arco percorso dall'alba fino alla posizione attuale del sole
    const steps = 24;
    const maxStep = Math.max(1, Math.round(t * steps));
    const pathPts: string[] = [];
    for (let s = 0; s <= maxStep; s++) {
      const frac = (s / steps) * t;
      const a = Math.PI * (1 - frac);
      const px = (cx + rx * Math.cos(a)).toFixed(1);
      const py = (cy - ry * Math.sin(a)).toFixed(1);
      pathPts.push(`${s === 0 ? "M" : "L"} ${px} ${py}`);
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

  const headerBtnClass = isNightClearLeft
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
                active
                  ? "bg-amber-500 text-zinc-950 shadow-2xs"
                  : headerBtnClass
              }`}
            >
              {cityName}
            </button>
          );
        })}
      </div>
    ) : null;

  if (viewMode === "7days") {
    return (
      <div onClick={(e) => e.stopPropagation()}>
        <div
          className={`relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-black/10 p-2.5 dark:border-white/12 ${
            isNightClearLeft ? "text-white" : "text-zinc-950 dark:text-white"
          }`}
        >
          <WeatherConditionBackdrop condition={condition} isDay={isDay} dynamicCanvasEffects={dynamicCanvasEffects} animationsEnabled={animationsEnabled} />

          {/* Intestazione previsioni 7 giorni */}
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className={`truncate text-[9.5px] font-bold uppercase tracking-wider ${
                  isNightClearLeft
                    ? "text-indigo-200"
                    : "text-zinc-800 dark:text-zinc-200"
                }`}
              >
                {weather ? weather.city : "Meteo..."}
              </span>
              <span
                className={`shrink-0 rounded px-1.5 py-0.2 text-[8px] font-bold uppercase tracking-wide ${
                  isNightClearLeft
                    ? "bg-white/15 text-indigo-100"
                    : "bg-black/10 text-zinc-700 dark:bg-white/15 dark:text-zinc-200"
                }`}
              >
                7 giorni
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode("today")}
                title="Torna al meteo di oggi"
                className={`flex items-center gap-1 rounded-lg px-2 py-0.5 text-[9px] font-bold transition cursor-pointer ${headerBtnClass}`}
              >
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
              </button>

              <button
                type="button"
                onClick={onRefresh}
                title="Aggiorna meteo"
                className={`rounded-full p-1 opacity-80 transition hover:opacity-100 cursor-pointer ${
                  isNightClearLeft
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
          </div>

          {cityChips}

          {/* Elenco previsioni a 7 giorni con barra termica relativa */}
          {dailyList.length === 0 ? (
            <div className="relative z-10 my-4 rounded-xl border border-dashed border-current/20 px-3 py-4 text-center text-[10px] font-medium opacity-80">
              Previsioni a 7 giorni non ancora disponibili. Premi Aggiorna.
            </div>
          ) : (
            <div className="relative z-10 mt-2 space-y-1">
              {dailyList.map((d, idx) => {
                const startPct = Math.max(
                  0,
                  Math.min(100, ((d.minTempC - weekTempRange.min) / weekTempRange.span) * 100)
                );
                const rawWidthPct =
                  ((d.maxTempC - d.minTempC) / weekTempRange.span) * 100;
                const widthPct = Math.min(100 - startPct, Math.max(8, rawWidthPct));

                return (
                  <div
                    key={d.dateIso}
                    className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-[9.5px] ${
                      isNightClearLeft
                        ? idx === 0
                          ? "bg-white/18"
                          : "bg-white/10"
                        : idx === 0
                        ? "bg-black/10 dark:bg-white/14"
                        : "bg-black/[0.05] dark:bg-white/[0.08]"
                    }`}
                  >
                    <div className="flex w-[80px] shrink-0 items-baseline gap-1 truncate">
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
                      className="h-5 w-5 shrink-0"
                    />

                    <span className="min-w-0 flex-1 truncate text-[9px] opacity-85">
                      {d.conditionLabel}
                    </span>

                    <span className="w-7 shrink-0 text-right font-semibold tabular-nums opacity-70">
                      {formatTemp(d.minTempC, prefs.unit)}°
                    </span>

                    <div
                      className={`relative h-1.5 w-16 shrink-0 overflow-hidden rounded-full ${
                        isNightClearLeft
                          ? "bg-white/15"
                          : "bg-black/12 dark:bg-white/15"
                      }`}
                    >
                      <div
                        className="absolute top-0 h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-orange-500"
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
    <div
      onClick={(e) => e.stopPropagation()}
      className="grid grid-cols-2 items-stretch gap-2.5"
    >
      {/* SEZIONE DI SINISTRA: Informazioni meteo attuali + sfondo dinamico condizioni meteo */}
      <div
        className={`relative flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-black/10 p-2.5 dark:border-white/12 ${
          isNightClearLeft
            ? "text-white"
            : "text-zinc-950 dark:text-white"
        }`}
      >
        <WeatherConditionBackdrop condition={condition} isDay={isDay} dynamicCanvasEffects={dynamicCanvasEffects} animationsEnabled={animationsEnabled} />

        {/* Intestazione città + pulsante 7 giorni + aggiorna */}
        <div className="relative z-10 flex items-center justify-between gap-1">
          <span
            className={`truncate text-[9.5px] font-bold uppercase tracking-wider ${
              isNightClearLeft
                ? "text-indigo-200"
                : "text-zinc-800 dark:text-zinc-200"
            }`}
          >
            {weather ? weather.city : "Meteo..."}
          </span>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setViewMode("7days")}
              title="Mostra previsioni a 7 giorni"
              className={`flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[8.5px] font-bold transition cursor-pointer ${headerBtnClass}`}
            >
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
            </button>

            <button
              type="button"
              onClick={onRefresh}
              title="Aggiorna meteo"
              className={`rounded-full p-1 opacity-75 transition hover:opacity-100 cursor-pointer ${
                isNightClearLeft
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
        </div>

        {cityChips}

        {/* Temperatura principale + icona + descrizione */}
        <div className="relative z-10 my-1.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-2xl font-extrabold leading-none tracking-tight tabular-nums">
              {weather
                ? `${formatTemp(weather.tempC, prefs.unit)}°${prefs.unit}`
                : "--°"}
            </div>
            <div className="mt-1 truncate text-[10.5px] font-semibold opacity-85">
              {weather ? weather.conditionLabel : "Open-Meteo"}
            </div>
          </div>

          {weather && (
            <WeatherConditionGraphic
              condition={weather.condition}
              isDay={weather.isDay}
              style={iconStyle}
              className={`${
                iconStyle === "meteocons" ? "h-10 w-10" : "h-9 w-9"
              } shrink-0 drop-shadow-sm`}
            />
          )}
        </div>

        {/* Dettagli inferiori (Max/Min, Umidità, Vento) */}
        {hasFooterItems && (
          <div className="relative z-10 flex items-center justify-between gap-1 border-t border-current/15 pt-1.5 text-[9.5px] font-semibold tabular-nums opacity-85">
            {prefs.showMinMax && (
              <span>
                {weather
                  ? `↑${formatTemp(weather.maxTempC, prefs.unit)}° ↓${formatTemp(
                      weather.minTempC,
                      prefs.unit
                    )}°`
                  : "↑--° ↓--°"}
              </span>
            )}
            {(prefs.showHumidity || prefs.showWind) && weather && (
              <span>
                {prefs.showHumidity ? `💧${weather.humidity}%` : ""}
                {prefs.showHumidity && prefs.showWind ? " · " : ""}
                {prefs.showWind ? `💨${Math.round(weather.windKmh)}km/h` : ""}
              </span>
            )}
          </div>
        )}
      </div>

      {/* SEZIONE DI DESTRA: Arco diurno Alba/Tramonto + sfondo dinamico momento del giorno */}
      <div
        className={`relative flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-white/15 p-2.5 shadow-inner ${dayPhase.gradientClass}`}
      >
        {/* Stelle notturne sottili quando il momento del giorno è Notte / Crepuscolo */}
        {dayPhase.isNightSky && (
          <div className="pointer-events-none absolute inset-0">
            {[
              { top: "18%", left: "16%" },
              { top: "24%", left: "78%" },
              { top: "40%", left: "48%" },
              { top: "14%", left: "54%" },
            ].map((s, i) => (
              <span
                key={i}
                style={{ top: s.top, left: s.left }}
                className="absolute h-1 w-1 rounded-full bg-white/65"
              />
            ))}
          </div>
        )}

        {/* Intestazione fase del giorno e ora locale */}
        <div className="relative z-10 flex items-center justify-between text-[9.5px] font-bold">
          <span className="uppercase tracking-wider text-white/90">
            {dayPhase.label}
          </span>
          <span className="rounded bg-black/20 px-1.5 py-0.2 tabular-nums text-white/95 backdrop-blur-xs">
            {weather?.updatedAt ?? "--:--"}
          </span>
        </div>

        {/* Grafico SVG Arco Diurno Alba -> Tramonto */}
        <div className="relative z-10 my-0.5 flex items-center justify-center">
          <svg viewBox="0 0 180 74" className="h-[68px] w-full overflow-visible">
            <defs>
              <radialGradient id="sunHaloGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fde047" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#fde047" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Linea dell'orizzonte */}
            <line
              x1="10"
              y1="62"
              x2="170"
              y2="62"
              stroke="rgba(255,255,255,0.35)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />

            {/* Arco completo Alba -> Tramonto (traccia base) */}
            <path
              d="M 20 62 A 70 48 0 0 1 160 62"
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="2"
              strokeLinecap="round"
            />

            {/* Arco percorso dall'alba fino all'ora attuale */}
            {sunArcGeometry.isSunAboveHorizon && sunArcGeometry.t > 0.01 && (
              <path
                d={sunArcGeometry.traversedPath}
                fill="none"
                stroke="#fde047"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            )}

            {/* Punti di Alba (sinistra) e Tramonto (destra) sull'orizzonte */}
            <circle cx="20" cy="62" r="2.5" fill="rgba(255,255,255,0.85)" />
            <circle cx="160" cy="62" r="2.5" fill="rgba(255,255,255,0.85)" />

            {/* Astro attivo: Sole lungo l'arco diurno oppure Luna sotto/sull'orizzonte di notte */}
            {sunArcGeometry.isSunAboveHorizon ? (
              <g>
                <circle
                  cx={sunArcGeometry.sunX}
                  cy={sunArcGeometry.sunY}
                  r="11"
                  fill="url(#sunHaloGrad)"
                />
                <circle
                  cx={sunArcGeometry.sunX}
                  cy={sunArcGeometry.sunY}
                  r="4.8"
                  fill="#fef08a"
                  stroke="#ffffff"
                  strokeWidth="1.2"
                />
              </g>
            ) : (
              <g>
                <circle
                  cx="90"
                  cy="34"
                  r="9"
                  fill="rgba(199, 210, 254, 0.18)"
                />
                <path
                  d="M 93 28.5 A 6 6 0 1 0 95.5 38.5 A 4.8 4.8 0 1 1 93 28.5 Z"
                  fill="#e0e7ff"
                />
              </g>
            )}
          </svg>
        </div>

        {/* Footer orari Alba e Tramonto */}
        <div className="relative z-10 flex items-center justify-between border-t border-white/20 pt-1 text-[9.5px] font-bold tabular-nums text-white">
          <div className="flex flex-col items-start leading-tight">
            <span className="text-[8px] font-semibold uppercase text-white/75">
              Alba
            </span>
            <span>{weather?.sunrise ?? "06:30"}</span>
          </div>

          <span className="rounded-full bg-black/20 px-1.5 py-0.5 text-[8.5px] font-semibold text-white/90">
            {sunArcGeometry.daylightText}
          </span>

          <div className="flex flex-col items-end leading-tight">
            <span className="text-[8px] font-semibold uppercase text-white/75">
              Tramonto
            </span>
            <span>{weather?.sunset ?? "18:30"}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
