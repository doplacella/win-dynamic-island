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
import { useSmtcMedia } from "../hooks/useSmtcMedia";
import { useSysMon } from "../hooks/useSysMon";
import { useVolume } from "../hooks/useVolume";
import { usePomodoro } from "../hooks/usePomodoro";
import { useWeather } from "../hooks/useWeather";
import { useGoogleWorkspace } from "../hooks/useGoogleWorkspace";
import { useSystemSettings } from "../hooks/useSystemSettings";
import { MediaCompact, MediaExpandedCard } from "./plugins/MediaWidget";
import { SysMonCompact, SysMonExpandedCard } from "./plugins/SysMonWidget";
import { VolumeCompact, VolumeExpandedCard } from "./plugins/VolumeWidget";
import { PomodoroCompact, PomodoroExpandedCard } from "./plugins/PomodoroWidget";
import { WeatherCompact, WeatherExpandedCard } from "./plugins/WeatherWidget";
import { CalendarCompact, CalendarExpandedCard } from "./plugins/CalendarWidget";
import { DriveExpandedCard } from "./plugins/DriveWidget";

const SPRING_TRANSITION = {
  type: "spring" as const,
  stiffness: 380,
  damping: 28,
};

const INITIAL_PLUGINS: PluginConfig[] = [
  { id: "media", label: "Media Control (SMTC)", enabled: true },
  { id: "sysmon", label: "Monitoraggio CPU/RAM", enabled: true },
  { id: "volume", label: "Controlli Volume", enabled: true },
  { id: "pomodoro", label: "Timer Pomodoro", enabled: true },
  { id: "weather", label: "Meteo Locale", enabled: true },
  { id: "calendar", label: "Google Calendar", enabled: true },
  { id: "drive", label: "Google Drive", enabled: true },
];

function loadSavedJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export const DynamicIsland: React.FC = () => {
  const [expanded, setExpanded] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [plugins, setPlugins] = useState<PluginConfig[]>(INITIAL_PLUGINS);
  const [menuState, setMenuState] = useState<{
    open: boolean;
    x: number;
    y: number;
  }>({ open: false, x: 0, y: 0 });

  // Module preferences persisted in localStorage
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
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const syncBounds = () => {
      if (!pillRef.current) return;
      const rect = pillRef.current.getBoundingClientRect();

      let minX = rect.left;
      let minY = 0;
      let maxX = rect.right;
      let maxY = rect.bottom;

      if (menuState.open) {
        const menuRect = menuRef.current?.getBoundingClientRect();
        minX = Math.min(minX, menuRect ? menuRect.left : menuState.x);
        minY = Math.min(minY, menuRect ? menuRect.top : menuState.y);
        maxX = Math.max(maxX, menuRect ? menuRect.right : menuState.x + 288);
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

    const interval = window.setInterval(syncBounds, 40);

    return () => {
      observer.disconnect();
      window.clearInterval(interval);
    };
  }, [expanded, menuState]);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    refreshSettings();
    const clampedX = Math.min(Math.max(e.clientX, 16), 960 - 304);
    const clampedY = Math.min(Math.max(e.clientY, 8), 560 - 460);
    setMenuState({ open: true, x: clampedX, y: clampedY });
  };

  const togglePlugin = (id: PluginId) => {
    setPlugins((prev) =>
      prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p))
    );
  };

  const isEnabled = (id: PluginId) =>
    plugins.find((p) => p.id === id)?.enabled ?? false;

  const activeCount = plugins.filter((p) => p.enabled).length;

  const handleStepVolume = (delta: number) => {
    if (!volume) return;
    setVolumePercent(volume.volumePercent + delta);
  };

  return (
    <div
      className="relative flex h-screen w-screen items-start justify-center pt-0 m-0"
      onClick={() => {
        if (menuState.open) setMenuState((s) => ({ ...s, open: false }));
      }}
    >
      <motion.div
        ref={pillRef}
        layout
        transition={SPRING_TRANSITION}
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => {
          if (!pinned && !menuState.open) setExpanded(false);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (menuState.open) {
            setMenuState((s) => ({ ...s, open: false }));
            return;
          }
          setPinned((prev) => {
            const next = !prev;
            setExpanded(next);
            return next;
          });
        }}
        onContextMenu={handleContextMenu}
        className={`self-start cursor-pointer overflow-hidden border-x border-b border-t-0 shadow-2xl backdrop-blur-2xl transition-colors
          bg-zinc-100/92 border-zinc-300/90 text-zinc-900 shadow-black/15
          dark:bg-zinc-950/95 dark:border-white/20 dark:text-zinc-50 dark:shadow-black/70
          ${
            expanded
              ? `${
                  activeCount <= 2 ? "w-[540px]" : "w-[780px]"
                } h-fit rounded-t-none rounded-b-[26px] px-3.5 pt-2.5 pb-3`
              : "h-[36px] min-w-[300px] max-w-[680px] rounded-t-none rounded-b-[20px] px-4 flex items-center"
          }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          {!expanded ? (
            <motion.div
              key="compact"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="flex w-full items-center justify-between gap-3.5 text-xs font-medium"
            >
              <div className="flex items-center gap-3 min-w-0">
                {isEnabled("media") ? (
                  <MediaCompact media={media} />
                ) : (
                  <span className="text-[11px] font-semibold tracking-wide opacity-70">
                    Dynamic Island
                  </span>
                )}
                {isEnabled("pomodoro") && <PomodoroCompact pomodoro={pomodoro} />}
              </div>

              <div className="flex items-center gap-3 shrink-0 opacity-90">
                {isEnabled("sysmon") && (
                  <SysMonCompact sysmon={sysmon} prefs={sysMonPrefs} />
                )}
                {isEnabled("volume") && (
                  <VolumeCompact
                    volume={volume}
                    wheelStep={volumePrefs.wheelStep}
                    onStepVolume={handleStepVolume}
                  />
                )}
                {isEnabled("calendar") && (
                  <CalendarCompact google={google} prefs={calendarPrefs} />
                )}
                {isEnabled("weather") && (
                  <WeatherCompact weather={weather} prefs={weatherPrefs} />
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="expanded"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className={`grid ${
                activeCount <= 2 ? "grid-cols-2" : "grid-cols-3"
              } gap-2.5`}
            >
              {isEnabled("media") && (
                <MediaExpandedCard
                  media={media}
                  onTogglePlayPause={togglePlayPause}
                  onNext={nextTrack}
                  onPrev={prevTrack}
                />
              )}

              {isEnabled("sysmon") && <SysMonExpandedCard sysmon={sysmon} />}

              {isEnabled("volume") && (
                <VolumeExpandedCard
                  volume={volume}
                  onSetVolumePercent={setVolumePercent}
                  onToggleMute={toggleMute}
                />
              )}

              {isEnabled("pomodoro") && (
                <PomodoroExpandedCard
                  pomodoro={pomodoro}
                  prefs={pomodoroPrefs}
                  onToggleRunning={toggleRunning}
                  onReset={resetTimer}
                  onSwitchPhase={switchPhase}
                />
              )}

              {isEnabled("weather") && (
                <WeatherExpandedCard
                  weather={weather}
                  prefs={weatherPrefs}
                  onSetCity={(city) => updateWeatherPrefs({ city: city ?? "" })}
                  onRefresh={refresh}
                />
              )}

              {isEnabled("calendar") && (
                <CalendarExpandedCard
                  google={google}
                  prefs={calendarPrefs}
                  onConnect={connectGoogle}
                  onRefresh={refreshGoogle}
                  onSaveCredentialsAndConnect={saveCredentialsAndConnect}
                  onOpenUrl={openUrl}
                />
              )}

              {isEnabled("drive") && (
                <DriveExpandedCard
                  google={google}
                  prefs={drivePrefs}
                  onRefresh={refreshGoogle}
                  onOpenUrl={openUrl}
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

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
