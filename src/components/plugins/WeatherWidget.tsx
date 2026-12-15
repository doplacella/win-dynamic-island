import React, { useState } from "react";
import { WeatherCondition, WeatherPayload } from "../../types/plugins";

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

export const WeatherCompact: React.FC<{ weather: WeatherPayload | null }> = ({
  weather,
}) => {
  if (!weather) {
    return <span className="text-[11px] opacity-50">--°</span>;
  }

  return (
    <div className="flex items-center gap-1 font-semibold tabular-nums">
      <WeatherIcon
        condition={weather.condition}
        isDay={weather.isDay}
        className="h-3.5 w-3.5"
      />
      <span>{Math.round(weather.tempC)}°</span>
    </div>
  );
};

interface WeatherExpandedCardProps {
  weather: WeatherPayload | null;
  onSetCity: (city: string | null) => void;
  onRefresh: () => void;
}

export const WeatherExpandedCard: React.FC<WeatherExpandedCardProps> = ({
  weather,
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

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between rounded-2xl border border-black/5 bg-black/[0.03] p-3 dark:border-white/10 dark:bg-white/[0.04]"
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
              className="w-full rounded-lg border border-black/15 bg-white/70 px-2 py-0.5 text-xs outline-none dark:border-white/15 dark:bg-zinc-900/80"
            />
            <button
              type="submit"
              className="rounded-lg bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400"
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
              className="truncate text-[11px] font-semibold uppercase tracking-wider opacity-65 hover:opacity-100"
            >
              {weather ? `${weather.city} ✎` : "Meteo · Caricamento..."}
            </button>

            <button
              onClick={onRefresh}
              title="Aggiorna meteo"
              className="rounded-full p-1 opacity-60 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10"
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
            {weather ? `${Math.round(weather.tempC)}°C` : "--°"}
          </div>
          <div className="mt-1 text-[11px] opacity-75">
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

      <div className="flex items-center justify-between border-t border-black/5 pt-1 text-[10px] opacity-65 dark:border-white/10">
        <span>
          {weather
            ? `Max ${Math.round(weather.maxTempC)}° · Min ${Math.round(weather.minTempC)}°`
            : "Max --° · Min --°"}
        </span>
        <span>
          {weather
            ? `💧 ${weather.humidity}% · 💨 ${Math.round(weather.windKmh)} km/h`
            : ""}
        </span>
      </div>
    </div>
  );
};
