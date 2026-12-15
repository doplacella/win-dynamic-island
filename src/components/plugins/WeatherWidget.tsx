import React, { useState } from "react";
import { WeatherCondition, WeatherPayload, WeatherPreferences } from "../../types/plugins";

function formatTemp(tempC: number, unit: "C" | "F"): number {
  if (unit === "F") {
    return Math.round((tempC * 9) / 5 + 32);
  }
  return Math.round(tempC);
}

const WeatherIcon: React.FC<{
  condition: WeatherCondition;
  isDay: boolean;
  className?: string;
}> = ({ condition, isDay, className = "h-4 w-4" }) => {
  switch (condition) {
    case "clear":
      return isDay ? (
        <svg className={`${className} text-amber-400`} fill="currentColor" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="5" />
          <path d="M12 1v2m0 18v2M4.22 4.22l1.42 1.42m12.72 12.72 1.42 1.42M1 12h2m18 0h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ) : (
        <svg className={`${className} text-indigo-300`} fill="currentColor" viewBox="0 0 24 24">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      );
    case "partly-cloudy":
      return (
        <svg className={`${className} text-amber-300`} fill="currentColor" viewBox="0 0 24 24">
          <circle cx="9" cy="9" r="4" />
          <path className="text-zinc-300 dark:text-zinc-200" d="M17.5 19H9a5 5 0 1 1 .9-9.9A6 6 0 0 1 21 12a4.5 4.5 0 0 1-3.5 7z" />
        </svg>
      );
    case "rain":
      return (
        <svg className={`${className} text-sky-400`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" d="M17.5 15H9a4.5 4.5 0 1 1 .9-8.9A5.5 5.5 0 0 1 20.5 9a4 4 0 0 1-3 6z" />
          <path strokeLinecap="round" d="M9 18l-1 3m4-3-1 3m4-3-1 3" />
        </svg>
      );
    case "snow":
      return (
        <svg className={`${className} text-cyan-200`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" d="M12 2v20M2 12h20m-2.93-7.07L4.93 19.07m0-14.14 14.14 14.14" />
        </svg>
      );
    case "storm":
      return (
        <svg className={`${className} text-yellow-400`} fill="currentColor" viewBox="0 0 24 24">
          <path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" />
        </svg>
      );
    case "fog":
    case "cloudy":
    default:
      return (
        <svg className={`${className} text-zinc-400 dark:text-zinc-300`} fill="currentColor" viewBox="0 0 24 24">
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
    return <span className="text-[11px] opacity-60">--°</span>;
  }

  return (
    <div className="flex items-center gap-1 font-semibold tabular-nums">
      <WeatherIcon
        condition={weather.condition}
        isDay={weather.isDay}
        className="h-3.5 w-3.5"
      />
      <span>{formatTemp(weather.tempC, prefs.unit)}°</span>
    </div>
  );
};

interface WeatherExpandedCardProps {
  weather: WeatherPayload | null;
  prefs: WeatherPreferences;
  onSetCity: (city: string | null) => void;
  onRefresh: () => void;
}

export const WeatherExpandedCard: React.FC<WeatherExpandedCardProps> = ({
  weather,
  prefs,
  onSetCity,
  onRefresh,
}) => {
  const [editingCity, setEditingCity] = useState(false);
  const [cityInput, setCityInput] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSetCity(cityInput.trim() || null);
    setEditingCity(false);
  };

  const hasFooterItems = prefs.showMinMax || prefs.showHumidity || prefs.showWind;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl border-[1.5px] border-amber-500/65 bg-gradient-to-br from-white via-white to-amber-50/80 p-3 shadow-sm shadow-amber-500/10
                 dark:border-amber-400/70 dark:from-zinc-800/95 dark:via-zinc-800/90 dark:to-amber-950/55"
    >
      <div className="flex items-center justify-between gap-2">
        {editingCity ? (
          <form onSubmit={handleSubmit} className="flex w-full items-center gap-1.5">
            <input
              type="text"
              autoFocus
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder="Città (vuoto = Auto)"
              className="w-full rounded-lg border border-amber-400/50 bg-white px-2 py-0.5 text-xs outline-none dark:bg-zinc-900"
            />
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white"
            >
              OK
            </button>
          </form>
        ) : (
          <>
            <button
              onClick={() => {
                setCityInput(weather?.city ?? "");
                setEditingCity(true);
              }}
              title="Clicca per cambiare città"
              className="truncate text-[11px] font-bold uppercase tracking-wider text-amber-700 hover:opacity-100 dark:text-amber-300"
            >
              {weather ? `${weather.city} ✎` : "Meteo · Caricamento..."}
            </button>

            <button
              onClick={onRefresh}
              title="Aggiorna meteo"
              className="rounded-full p-1 opacity-70 transition hover:bg-amber-500/15 hover:opacity-100"
            >
              <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0 0 19.95 13M18.36 5.64A9 9 0 0 0 4.05 11" />
              </svg>
            </button>
          </>
        )}
      </div>

      <div className="my-1.5 flex items-center justify-between">
        <div>
          <div className="text-xl font-bold leading-none">
            {weather ? `${formatTemp(weather.tempC, prefs.unit)}°${prefs.unit}` : "--°"}
          </div>
          <div className="mt-1 text-[11px] opacity-80">
            {weather ? weather.conditionLabel : "Open-Meteo"}
          </div>
        </div>

        {weather && (
          <WeatherIcon
            condition={weather.condition}
            isDay={weather.isDay}
            className="h-9 w-9"
          />
        )}
      </div>

      {hasFooterItems && (
        <div className="flex flex-wrap items-center justify-between gap-1 border-t border-amber-500/20 pt-1 text-[10px] opacity-75">
          {prefs.showMinMax && (
            <span>
              {weather
                ? `Max ${formatTemp(weather.maxTempC, prefs.unit)}° · Min ${formatTemp(
                    weather.minTempC,
                    prefs.unit
                  )}°`
                : "Max --° · Min --°"}
            </span>
          )}
          {(prefs.showHumidity || prefs.showWind) && weather && (
            <span>
              {prefs.showHumidity ? `💧 ${weather.humidity}%` : ""}
              {prefs.showHumidity && prefs.showWind ? " · " : ""}
              {prefs.showWind ? `💨 ${Math.round(weather.windKmh)} km/h` : ""}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
