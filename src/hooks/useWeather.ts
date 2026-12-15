import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { WeatherPayload } from "../types/plugins";

export function useWeather(initialCity: string) {
  const [weather, setWeather] = useState<WeatherPayload | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    if (initialCity.trim()) {
      invoke("set_weather_city", { city: initialCity.trim() }).catch(console.error);
    }

    invoke<WeatherPayload | null>("get_weather_state")
      .then(setWeather)
      .catch(console.error);

    listen<WeatherPayload | null>("weather:update", (event) => {
      setWeather(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const setCity = useCallback((city: string | null) => {
    invoke("set_weather_city", { city }).catch(console.error);
  }, []);

  const refresh = useCallback(() => {
    invoke("refresh_weather").catch(console.error);
  }, []);

  return { weather, setCity, refresh };
}
