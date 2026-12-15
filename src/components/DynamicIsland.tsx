import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { invoke } from "@tauri-apps/api/core";
import {
  CalendarPreferences,
  DrivePreferences,
  PluginConfig,
  PluginId,
  PomodoroPreferences,
  SysMonPreferences,
  VolumePreferences,
  WeatherPreferences,
} from "../types/plugins";
import { ContextMenu } from "./ContextMenu";
import { PluginIcon } from "./PluginIcon";
import { useSmtcMedia } from "../hooks/useSmtcMedia";
import { useSysMon } from "../hooks/useSysMon";
import { useVolume } from "../hooks/useVolume";
import { usePomodoro } from "../hooks/usePomodoro";
import { useWeather } from "../hooks/useWeather";
import { useGoogleWorkspace } from "../hooks/useGoogleWorkspace";
import { useSystemSettings } from "../hooks/useSystemSettings";
import { MediaExpandedCard } from "./plugins/MediaWidget";
import { SysMonExpandedCard } from "./plugins/SysMonWidget";
import { VolumeExpandedCard } from "./plugins/VolumeWidget";
import { PomodoroExpandedCard } from "./plugins/PomodoroWidget";
import { WeatherExpandedCard } from "./plugins/WeatherWidget";
import { CalendarExpandedCard } from "./plugins/CalendarWidget";
import { DriveExpandedCard } from "./plugins/DriveWidget";

const DEFAULT_PLUGINS: PluginConfig[] = [
  { id: "media", label: "Media Control (SMTC)", enabled: true },
  { id: "volume", label: "Controlli Volume", enabled: true },
  { id: "calendar", label: "Google Calendar", enabled: true },
  { id: "drive", label: "Google Drive", enabled: true },
  { id: "weather", label: "Meteo Locale", enabled: true },
  { id: "pomodoro", label: "Timer Pomodoro", enabled: true },
  { id: "sysmon", label: "Monitoraggio CPU/RAM", enabled: true },
];

const PLUGIN_STORAGE_KEY = "wdi_plugins_config_v1";

function loadSavedPlugins(): PluginConfig[] {
  try {
    const raw = localStorage.getItem(PLUGIN_STORAGE_KEY);
    if (!raw) return DEFAULT_PLUGINS;
    const saved: { id: PluginId; enabled: boolean }[] = JSON.parse(raw);
    const ordered: PluginConfig[] = [];
    for (const item of saved) {
      const def = DEFAULT_PLUGINS.find((d) => d.id === item.id);
      if (def && !ordered.some((o) => o.id === def.id)) {
        ordered.push({ ...def, enabled: item.enabled });
      }
    }
    for (const def of DEFAULT_PLUGINS) {
      if (!ordered.some((o) => o.id === def.id)) {
        ordered.push(def);
      }
    }
    return ordered;
  } catch {
    return DEFAULT_PLUGINS;
  }
}

function loadSavedJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

const DROPDOWN_WIDTH = 276;

export const DynamicIsland: React.FC = () => {
  const [plugins, setPlugins] = useState<PluginConfig[]>(loadSavedPlugins);
  const [hoveredPlugin, setHoveredPlugin] = useState<PluginId | null>(null);
  const [pinnedPlugin, setPinnedPlugin] = useState<PluginId | null>(null);
  const [dropdownCenterX, setDropdownCenterX] = useState<number>(480);

  const [menuState, setMenuState] = useState<{
    open: boolean;
    x: number;
    y: number;
  }>({ open: false, x: 0, y: 0 });

  const [weatherPrefs, setWeatherPrefs] = useState<WeatherPreferences>(() =>
    loadSavedJson("wdi_weather_prefs", {
      city: "",
      unit: "C",
      showMinMax: true,
      showHumidity: true,
      showWind: true,
    })
  );

  const [calendarPrefs, setCalendarPrefs] = useState<CalendarPreferences>(() =>
    loadSavedJson("wdi_calendar_prefs", {
      showPastEvents: false,
    })
  );

  const [drivePrefs, setDrivePrefs] = useState<DrivePreferences>(() =>
    loadSavedJson("wdi_drive_prefs", {
      maxItems: 2,
    })
  );

  const [sysMonPrefs, setSysMonPrefs] = useState<SysMonPreferences>(() =>
    loadSavedJson("wdi_sysmon_prefs", {
      showCpuCompact: true,
      showRamCompact: true,
    })
  );

  const [volumePrefs, setVolumePrefs] = useState<VolumePreferences>(() =>
    loadSavedJson("wdi_volume_prefs", {
      wheelStep: 5,
    })
  );

  const [pomodoroPrefs, setPomodoroPrefs] = useState<PomodoroPreferences>(() =>
    loadSavedJson("wdi_pomodoro_prefs", {
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      soundEnabled: true,
    })
  );

  const {
    media,
    detectedApps,
    refreshDetectedApps,
    toggleAppAllowed,
    togglePlayPause,
    nextTrack,
    prevTrack,
  } = useSmtcMedia();
  const { sysmon } = useSysMon();
  const { volume, setVolumePercent, toggleMute } = useVolume();
  const { pomodoro, toggleRunning, resetTimer, switchPhase } =
    usePomodoro(pomodoroPrefs);
  const { weather, setCity, refresh } = useWeather(weatherPrefs.city);
  const {
    google,
    saveCredentialsAndConnect,
    connectGoogle,
    disconnectGoogle,
    refreshGoogle,
    openUrl,
  } = useGoogleWorkspace();
  const { settings, setAutostart, selectMonitor, refreshSettings } =
    useSystemSettings();

  const persistPlugins = (next: PluginConfig[]) => {
    setPlugins(next);
    localStorage.setItem(
      PLUGIN_STORAGE_KEY,
      JSON.stringify(next.map((p) => ({ id: p.id, enabled: p.enabled })))
    );
  };

  const togglePlugin = (id: PluginId) => {
    const next = plugins.map((p) =>
      p.id === id ? { ...p, enabled: !p.enabled } : p
    );
    persistPlugins(next);
    if (hoveredPlugin === id) setHoveredPlugin(null);
    if (pinnedPlugin === id) setPinnedPlugin(null);
  };

  const movePlugin = (id: PluginId, direction: "up" | "down") => {
    const idx = plugins.findIndex((p) => p.id === id);
    if (idx === -1) return;
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= plugins.length) return;
    const copy = [...plugins];
    const [removed] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, removed);
    persistPlugins(copy);
  };

  const resetPluginOrder = () => {
    const reset = DEFAULT_PLUGINS.map((def) => {
      const existing = plugins.find((p) => p.id === def.id);
      return { ...def, enabled: existing ? existing.enabled : def.enabled };
    });
    persistPlugins(reset);
  };

  const updateWeatherPrefs = (patch: Partial<WeatherPreferences>) => {
    setWeatherPrefs((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem("wdi_weather_prefs", JSON.stringify(next));
      if (patch.city !== undefined) {
        setCity(patch.city.trim() || null);
      }
      return next;
    });
  };

  const updateCalendarPrefs = (patch: Partial<CalendarPreferences>) => {
    setCalendarPrefs((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem("wdi_calendar_prefs", JSON.stringify(next));
      return next;
    });
  };

  const updateDrivePrefs = (patch: Partial<DrivePreferences>) => {
    setDrivePrefs((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem("wdi_drive_prefs", JSON.stringify(next));
      return next;
    });
  };

  const updateSysMonPrefs = (patch: Partial<SysMonPreferences>) => {
    setSysMonPrefs((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem("wdi_sysmon_prefs", JSON.stringify(next));
      return next;
    });
  };

  const updateVolumePrefs = (patch: Partial<VolumePreferences>) => {
    setVolumePrefs((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem("wdi_volume_prefs", JSON.stringify(next));
      return next;
    });
  };

  const updatePomodoroPrefs = (patch: Partial<PomodoroPreferences>) => {
    setPomodoroPrefs((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem("wdi_pomodoro_prefs", JSON.stringify(next));
      return next;
    });
  };

  const pillRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const iconButtonRefs = useRef<Partial<Record<PluginId, HTMLButtonElement | null>>>({});
  const closeTimerRef = useRef<number | null>(null);

  const activePlugin: PluginId | null = menuState.open
    ? null
    : hoveredPlugin ?? pinnedPlugin;

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleCloseDropdown = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setHoveredPlugin(null);
    }, 140);
  };

  const handleIconEnter = (id: PluginId, el: HTMLButtonElement | null) => {
    clearCloseTimer();
    if (el) {
      const rect = el.getBoundingClientRect();
      setDropdownCenterX(rect.left + rect.width / 2);
    }
    setHoveredPlugin(id);
  };

  // Mantieni allineata la tendina se l'ordine dei plugin cambia mentre è aperta
  useEffect(() => {
    if (!activePlugin) return;
    const btn = iconButtonRefs.current[activePlugin];
    if (btn) {
      const rect = btn.getBoundingClientRect();
      setDropdownCenterX(rect.left + rect.width / 2);
    }
  }, [activePlugin, plugins]);

  // Sincronizzazione continua con Win32 hit-tester per click-through preciso
  useEffect(() => {
    const syncBounds = () => {
      if (!pillRef.current) return;
      const rect = pillRef.current.getBoundingClientRect();

      let minX = rect.left;
      let minY = 0;
      let maxX = rect.right;
      let maxY = rect.bottom;

      if (activePlugin) {
        const dropRect = dropdownRef.current?.getBoundingClientRect();
        if (dropRect) {
          minX = Math.min(minX, dropRect.left);
          maxX = Math.max(maxX, dropRect.right);
          maxY = Math.max(maxY, dropRect.bottom);
        } else {
          const fallbackLeft = Math.max(12, Math.min(960 - DROPDOWN_WIDTH - 12, dropdownCenterX - DROPDOWN_WIDTH / 2));
          minX = Math.min(minX, fallbackLeft);
          maxX = Math.max(maxX, fallbackLeft + DROPDOWN_WIDTH);
          maxY = Math.max(maxY, 210);
        }
      }

      if (menuState.open) {
        const menuRect = menuRef.current?.getBoundingClientRect();
        minX = Math.min(minX, menuRect ? menuRect.left : menuState.x);
        minY = Math.min(minY, menuRect ? menuRect.top : menuState.y);
        maxX = Math.max(maxX, menuRect ? menuRect.right : menuState.x + 320);
        maxY = Math.max(maxY, menuRect ? menuRect.bottom : menuState.y + 460);
      }

      invoke("update_interactive_bounds", {
        rect: {
          x: minX,
          y: minY,
          width: maxX - minX,
          height: maxY - minY,
        },
      }).catch(console.error);
    };

    syncBounds();
    const observer = new ResizeObserver(syncBounds);
    if (pillRef.current) observer.observe(pillRef.current);

    const interval = window.setInterval(syncBounds, 35);

    return () => {
      observer.disconnect();
      window.clearInterval(interval);
    };
  }, [activePlugin, dropdownCenterX, menuState]);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    clearCloseTimer();
    setHoveredPlugin(null);
    setPinnedPlugin(null);
    refreshSettings();
    const clampedX = Math.min(Math.max(e.clientX, 16), 960 - 336);
    const clampedY = Math.min(Math.max(e.clientY, 8), 560 - 460);
    setMenuState({ open: true, x: clampedX, y: clampedY });
  };

  const enabledPlugins = plugins.filter((p) => p.enabled);

  const calendarHasUpcoming =
    google.authenticated && google.events.some((e) => !e.isPast);

  const clampedDropdownLeft = Math.max(
    12,
    Math.min(960 - DROPDOWN_WIDTH - 12, dropdownCenterX - DROPDOWN_WIDTH / 2)
  );

  return (
    <div
      className="relative flex h-screen w-screen items-start justify-center pt-0 m-0"
      onClick={() => {
        if (menuState.open) setMenuState((s) => ({ ...s, open: false }));
        if (pinnedPlugin) setPinnedPlugin(null);
      }}
    >
      {/* BARRA SUPERIORE FISSA CON SOLE ICONE + TOOLTIP (NON SI ESPANDE MAI IN LARGHEZZA) */}
      <div
        ref={pillRef}
        onContextMenu={handleContextMenu}
        onClick={(e) => e.stopPropagation()}
        className="relative z-30 flex h-[34px] items-center gap-1 rounded-t-none rounded-b-[18px] border-x border-b border-t-0 px-2.5 shadow-xl backdrop-blur-2xl transition-colors
                   bg-zinc-100/94 border-zinc-300/90 text-zinc-900 shadow-black/15
                   dark:bg-zinc-950/95 dark:border-white/20 dark:text-zinc-50 dark:shadow-black/70"
      >
        {enabledPlugins.length === 0 ? (
          <span
            title="Fai clic con il tasto destro per attivare i moduli"
            className="px-2 text-[11px] font-semibold opacity-70 cursor-context-menu"
          >
            Dynamic Island
          </span>
        ) : (
          enabledPlugins.map((plugin) => {
            const isActive = activePlugin === plugin.id;
            const isPinned = pinnedPlugin === plugin.id;
            return (
              <button
                key={plugin.id}
                ref={(el) => {
                  iconButtonRefs.current[plugin.id] = el;
                }}
                type="button"
                title={plugin.label}
                aria-label={plugin.label}
                onMouseEnter={(e) => handleIconEnter(plugin.id, e.currentTarget)}
                onMouseLeave={scheduleCloseDropdown}
                onWheel={(e) => {
                  if (plugin.id === "volume" && volume) {
                    e.stopPropagation();
                    const delta = e.deltaY < 0 ? volumePrefs.wheelStep : -volumePrefs.wheelStep;
                    setVolumePercent(volume.volumePercent + delta);
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (menuState.open) {
                    setMenuState((s) => ({ ...s, open: false }));
                  }
                  setPinnedPlugin((prev) => (prev === plugin.id ? null : plugin.id));
                }}
                className={`group relative flex h-7 w-7 items-center justify-center rounded-xl transition-all cursor-pointer
                  ${
                    isActive
                      ? "bg-black/10 scale-105 ring-1 ring-black/15 dark:bg-white/15 dark:ring-white/25"
                      : "hover:bg-black/[0.06] dark:hover:bg-white/10"
                  }
                  ${isPinned ? "ring-2 ring-sky-500/70 dark:ring-sky-400/70" : ""}`}
              >
                <PluginIcon
                  id={plugin.id}
                  media={media}
                  volume={volume}
                  pomodoro={pomodoro}
                  weather={weather}
                  sysmon={sysmon}
                  calendarHasUpcoming={calendarHasUpcoming}
                />
              </button>
            );
          })
        )}
      </div>

      {/* TENDINA VERTICALE ESPANDIBILE AL PASSAGGIO DEL MOUSE SULL'ICONA */}
      <AnimatePresence mode="wait">
        {activePlugin && (
          <motion.div
            key={activePlugin}
            ref={dropdownRef}
            initial={{ opacity: 0, scaleY: 0.82, y: -10 }}
            animate={{ opacity: 1, scaleY: 1, y: 0 }}
            exit={{ opacity: 0, scaleY: 0.85, y: -8 }}
            transition={{ type: "spring", stiffness: 460, damping: 32 }}
            style={{
              left: clampedDropdownLeft,
              top: 38,
              width: DROPDOWN_WIDTH,
              transformOrigin: "top center",
            }}
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleCloseDropdown}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={handleContextMenu}
            className="fixed z-40 rounded-2xl p-1 shadow-2xl backdrop-blur-2xl
                       bg-zinc-100/95 border border-zinc-300/90 shadow-black/20
                       dark:bg-zinc-950/95 dark:border-white/20 dark:shadow-black/80"
          >
            {activePlugin === "media" && (
              <MediaExpandedCard
                media={media}
                onTogglePlayPause={togglePlayPause}
                onNext={nextTrack}
                onPrev={prevTrack}
              />
            )}

            {activePlugin === "volume" && (
              <VolumeExpandedCard
                volume={volume}
                onSetVolumePercent={setVolumePercent}
                onToggleMute={toggleMute}
              />
            )}

            {activePlugin === "calendar" && (
              <CalendarExpandedCard
                google={google}
                prefs={calendarPrefs}
                onConnect={connectGoogle}
                onRefresh={refreshGoogle}
                onSaveCredentialsAndConnect={saveCredentialsAndConnect}
                onOpenUrl={openUrl}
              />
            )}

            {activePlugin === "drive" && (
              <DriveExpandedCard
                google={google}
                prefs={drivePrefs}
                onRefresh={refreshGoogle}
                onOpenUrl={openUrl}
              />
            )}

            {activePlugin === "weather" && (
              <WeatherExpandedCard
                weather={weather}
                prefs={weatherPrefs}
                onRefresh={refresh}
              />
            )}

            {activePlugin === "pomodoro" && (
              <PomodoroExpandedCard
                pomodoro={pomodoro}
                prefs={pomodoroPrefs}
                onToggleRunning={toggleRunning}
                onReset={resetTimer}
                onSwitchPhase={switchPhase}
              />
            )}

            {activePlugin === "sysmon" && <SysMonExpandedCard sysmon={sysmon} />}
          </motion.div>
        )}
      </AnimatePresence>

      {/* MENU IMPOSTAZIONI CON TASTO DESTRO */}
      <ContextMenu
        ref={menuRef}
        open={menuState.open}
        position={{ x: menuState.x, y: menuState.y }}
        plugins={plugins}
        systemSettings={settings}
        googleEmail={google.email}
        googleAuthenticated={google.authenticated}
        detectedMediaApps={detectedApps}
        onRefreshMediaApps={refreshDetectedApps}
        onToggleMediaApp={toggleAppAllowed}
        weatherPrefs={weatherPrefs}
        onUpdateWeatherPrefs={updateWeatherPrefs}
        calendarPrefs={calendarPrefs}
        onUpdateCalendarPrefs={updateCalendarPrefs}
        onRefreshGoogle={refreshGoogle}
        drivePrefs={drivePrefs}
        onUpdateDrivePrefs={updateDrivePrefs}
        sysMonPrefs={sysMonPrefs}
        onUpdateSysMonPrefs={updateSysMonPrefs}
        volumePrefs={volumePrefs}
        onUpdateVolumePrefs={updateVolumePrefs}
        onToggleMute={toggleMute}
        pomodoroPrefs={pomodoroPrefs}
        onUpdatePomodoroPrefs={updatePomodoroPrefs}
        onTogglePlugin={togglePlugin}
        onMovePlugin={movePlugin}
        onResetPluginOrder={resetPluginOrder}
        onToggleAutostart={setAutostart}
        onSelectMonitor={selectMonitor}
        onManageGoogle={() => {
          if (google.authenticated) {
            disconnectGoogle();
          } else {
            connectGoogle();
          }
        }}
        onOpenBrowserUrl={openUrl}
        onQuit={() => invoke("quit_app")}
        onClose={() => setMenuState((s) => ({ ...s, open: false }))}
      />
    </div>
  );
};
