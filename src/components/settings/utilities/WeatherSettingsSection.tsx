import React from "react";
import { WeatherIconStyle } from "../../../types/plugins";
import { WeatherConditionGraphic } from "../../WeatherConditionGraphic";
import { ToggleSwitch } from "../shared";
import type { SettingsSectionsContext } from "../context";

{/* 10. WIDGET: METEO LOCALE */}
export const WeatherSettingsSection: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    activeSection,
    selectedPluginObj,
    appearance,
    updateAppearance,
    weather,
    weatherPrefs,
    updateWeatherPrefs,
    cityDraft,
    setCityDraft,
    refreshWeather,
  } = ctx;

  if (activeSection !== "weather" || !selectedPluginObj) return null;

  return (
    <div className="w-full space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold">Meteo Locale</h1>
          <p className="text-xs opacity-65">
            Configura la località, l'unità di misura, il set icone e le informazioni mostrati nella tendina Meteo.
          </p>
        </div>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold">Località</label>
            <span className="text-[11px] font-medium wdi-accent-text">
              Attiva:{" "}
              {weather
                ? weather.city
                : weatherPrefs.city || "Automatica (IP)"}
            </span>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateWeatherPrefs({ city: cityDraft.trim() });
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={cityDraft}
              onChange={(e) => setCityDraft(e.target.value)}
              placeholder="Inserisci città (es. Torino, Milano) o lascia vuoto per Auto"
              className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none wdi-accent-border-focus dark:border-zinc-700 dark:bg-zinc-950"
            />
            <button
              type="submit"
              className="shrink-0 rounded-xl wdi-accent-solid px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer"
            >
              Salva
            </button>
            <button
              type="button"
              onClick={() => {
                setCityDraft("");
                updateWeatherPrefs({ city: "" });
                refreshWeather();
              }}
              className="shrink-0 rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Auto (IP)
            </button>
          </form>
        </div>

        <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold">
                Città preferite rapide (max 3)
              </div>
              <div className="text-[11px] opacity-60">
                Mostrate come pillole cliccabili nel pannello Meteo Locale.
              </div>
            </div>
            <button
              type="button"
              disabled={
                !cityDraft.trim() ||
                (weatherPrefs.savedCities ?? []).length >= 3 ||
                (weatherPrefs.savedCities ?? []).some(
                  (c) => c.toLowerCase() === cityDraft.trim().toLowerCase()
                )
              }
              onClick={() => {
                const clean = cityDraft.trim();
                if (!clean) return;
                updateWeatherPrefs({
                  savedCities: [...(weatherPrefs.savedCities ?? []), clean].slice(0, 3),
                });
              }}
              className="shrink-0 rounded-lg wdi-accent-chip wdi-accent-chip-hover px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-40 cursor-pointer"
            >
              + Salva attuale
            </button>
          </div>
          {(weatherPrefs.savedCities ?? []).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {(weatherPrefs.savedCities ?? []).map((cityItem) => (
                <div
                  key={cityItem}
                  className="flex items-center gap-1 rounded-lg border wdi-accent-tile border px-2 py-1 text-xs font-semibold transition"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setCityDraft(cityItem);
                      updateWeatherPrefs({ city: cityItem });
                    }}
                    className="cursor-pointer hover:underline"
                  >
                    {cityItem}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateWeatherPrefs({
                        savedCities: (weatherPrefs.savedCities ?? []).filter(
                          (c) => c !== cityItem
                        ),
                      })
                    }
                    className="ml-0.5 text-rose-500 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div className="mb-2 text-xs font-semibold">
            Unità di temperatura
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(["C", "F"] as const).map((unit) => (
              <button
                key={unit}
                type="button"
                onClick={() => updateWeatherPrefs({ unit })}
                className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                  weatherPrefs.unit === unit
                    ? "wdi-accent-solid shadow-sm"
                    : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                }`}
              >
                {unit === "C" ? "Celsius (°C)" : "Fahrenheit (°F)"}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div className="text-xs font-semibold">
            Dettagli visibili nella tendina del plugin
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs">Temperatura Massima / Minima</span>
            <button
              type="button"
              onClick={() =>
                updateWeatherPrefs({
                  showMinMax: !weatherPrefs.showMinMax,
                })
              }
              className="cursor-pointer"
            >
              <ToggleSwitch checked={weatherPrefs.showMinMax} />
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs">Percentuale Umidità</span>
            <button
              type="button"
              onClick={() =>
                updateWeatherPrefs({
                  showHumidity: !weatherPrefs.showHumidity,
                })
              }
              className="cursor-pointer"
            >
              <ToggleSwitch checked={weatherPrefs.showHumidity} />
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs">Velocità Vento</span>
            <button
              type="button"
              onClick={() =>
                updateWeatherPrefs({ showWind: !weatherPrefs.showWind })
              }
              className="cursor-pointer"
            >
              <ToggleSwitch checked={weatherPrefs.showWind} />
            </button>
          </div>
        </div>

        {/* Selezione stile icone meteo: Attuali vs Meteocons */}
        <div className="space-y-2.5 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold">
                Set Icone Condizioni Meteo
              </div>
              <div className="text-[11px] opacity-60">
                Scegli fra 5 stili grafici per barra, Dashboard, pannello Meteo e pillola Ultra-compatta.
              </div>
            </div>
            <span className="text-[11px] font-semibold opacity-75">
              {(
                {
                  classic: "Lineari",
                  meteocons: "Meteocons",
                  filled: "Pieni (Flat)",
                  duotone: "Bicolore (Vetro)",
                  minimal: "Minimal Bold",
                } as Record<WeatherIconStyle, string>
              )[appearance.weatherIconStyle ?? "classic"]}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {(
              [
                {
                  id: "classic" as WeatherIconStyle,
                  label: "Lineari",
                  desc: "Tracciato pulito coerente con la barra",
                },
                {
                  id: "meteocons" as WeatherIconStyle,
                  label: "Meteocons",
                  desc: "Colorate con sfumature giorno/notte",
                },
                {
                  id: "filled" as WeatherIconStyle,
                  label: "Pieni (Flat)",
                  desc: "Sagome compatte e colori vividi",
                },
                {
                  id: "duotone" as WeatherIconStyle,
                  label: "Bicolore",
                  desc: "Riempimento traslucido e contorno",
                },
                {
                  id: "minimal" as WeatherIconStyle,
                  label: "Minimal Bold",
                  desc: "Geometriche spesse ad alto contrasto",
                },
              ] as const
            ).map((opt) => {
              const selected =
                (appearance.weatherIconStyle ?? "classic") === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    updateAppearance({ weatherIconStyle: opt.id })
                  }
                  style={
                    selected
                      ? {
                          borderColor: "var(--wdi-accent)",
                          backgroundColor: "var(--wdi-accent-soft)",
                        }
                      : undefined
                  }
                  className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition cursor-pointer ${
                    selected
                      ? "ring-1 ring-current/30"
                      : "border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/60"
                  }`}
                >
                  <div className="mb-2 flex w-full items-center justify-around rounded-lg border border-zinc-200/80 bg-white/80 py-2 px-2 dark:border-zinc-800 dark:bg-zinc-900">
                    <WeatherConditionGraphic
                      condition="clear"
                      isDay
                      style={opt.id}
                      animated={false}
                      className="h-5 w-5"
                    />
                    <WeatherConditionGraphic
                      condition="partly-cloudy"
                      isDay
                      style={opt.id}
                      animated={false}
                      className="h-5 w-5"
                    />
                    <WeatherConditionGraphic
                      condition="rain"
                      isDay
                      style={opt.id}
                      animated={false}
                      className="h-5 w-5"
                    />
                    <WeatherConditionGraphic
                      condition="storm"
                      isDay
                      style={opt.id}
                      animated={false}
                      className="h-5 w-5"
                    />
                    <WeatherConditionGraphic
                      condition="clear"
                      isDay={false}
                      style={opt.id}
                      animated={false}
                      className="h-5 w-5"
                    />
                  </div>
                  <div className="text-xs font-bold">{opt.label}</div>
                  <div className="text-[10.5px] opacity-60">
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

      </section>
    </div>
  );
};
