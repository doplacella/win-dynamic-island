import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  CalendarPreferences,
  DrivePreferences,
  PluginConfig,
  PluginId,
  PomodoroPreferences,
  VolumePreferences,
  WeatherPreferences,
} from "../types/plugins";
import {
  CALENDAR_PREFS_KEY,
  DEFAULT_CALENDAR_PREFS,
  DEFAULT_DRIVE_PREFS,
  DEFAULT_POMODORO_PREFS,
  DEFAULT_VOLUME_PREFS,
  DEFAULT_WEATHER_PREFS,
  DRIVE_PREFS_KEY,
  loadSavedJson,
  loadSavedPlugins,
  POMODORO_PREFS_KEY,
  VOLUME_PREFS_KEY,
  WEATHER_PREFS_KEY,
} from "../utils/preferences";
import { PluginIcon } from "./PluginIcon";
import { useSmtcMedia } from "../hooks/useSmtcMedia";
import { useSysMon } from "../hooks/useSysMon";
import { useVolume } from "../hooks/useVolume";
import { usePomodoro } from "../hooks/usePomodoro";
import { useWeather } from "../hooks/useWeather";
import { useGoogleWorkspace } from "../hooks/useGoogleWorkspace";
import { MediaExpandedCard } from "./plugins/MediaWidget";
import { SysMonExpandedCard } from "./plugins/SysMonWidget";
import { VolumeExpandedCard } from "./plugins/VolumeWidget";
import { PomodoroExpandedCard } from "./plugins/PomodoroWidget";
import { WeatherExpandedCard } from "./plugins/WeatherWidget";
import { CalendarExpandedCard } from "./plugins/CalendarWidget";
import { DriveExpandedCard } from "./plugins/DriveWidget";

const DROPDOWN_WIDTH = 276;

export const DynamicIsland: React.FC = () => {
  const [plugins, setPlugins] = useState<PluginConfig[]>(loadSavedPlugins);
  const [hoveredPlugin, setHoveredPlugin] = useState<PluginId | null>(null);
  const [pinnedPlugin, setPinnedPlugin] = useState<PluginId | null>(null);
  const [dropdownCenterX, setDropdownCenterX] = useState<number>(480);

  const [weatherPrefs, setWeatherPrefs] = useState<WeatherPreferences>(() =>
    loadSavedJson(WEATHER_PREFS_KEY, DEFAULT_WEATHER_PREFS)
  );
  const [calendarPrefs, setCalendarPrefs] = useState<CalendarPreferences>(() =>
    loadSavedJson(CALENDAR_PREFS_KEY, DEFAULT_CALENDAR_PREFS)
  );
  const [drivePrefs, setDrivePrefs] = useState<DrivePreferences>(() =>
    loadSavedJson(DRIVE_PREFS_KEY, DEFAULT_DRIVE_PREFS)
  );
  const [volumePrefs, setVolumePrefs] = useState<VolumePreferences>(() =>
    loadSavedJson(VOLUME_PREFS_KEY, DEFAULT_VOLUME_PREFS)
  );
  const [pomodoroPrefs, setPomodoroPrefs] = useState<PomodoroPreferences>(() =>
    loadSavedJson(POMODORO_PREFS_KEY, DEFAULT_POMODORO_PREFS)
  );

  const { media, togglePlayPause, nextTrack, prevTrack } = useSmtcMedia();
  const { sysmon } = useSysMon();
  const { volume, setVolumePercent, toggleMute } = useVolume();
  const { pomodoro, toggleRunning, resetTimer, switchPhase } =
    usePomodoro(pomodoroPrefs);
  const { weather, refresh } = useWeather(weatherPrefs.city);
  const {
    google,
    saveCredentialsAndConnect,
    connectGoogle,
    refreshGoogle,
    openUrl,
  } = useGoogleWorkspace();

  // Sincronizza in tempo reale le preferenze salvate dalla finestra Impostazioni
  useEffect(() => {
    const reloadAllPrefs = () => {
      const nextPlugins = loadSavedPlugins();
      setPlugins(nextPlugins);
      setHoveredPlugin((cur) =>
        cur && !nextPlugins.some((p) => p.id === cur && p.enabled) ? null : cur
      );
      setPinnedPlugin((cur) =>
        cur && !nextPlugins.some((p) => p.id === cur && p.enabled) ? null : cur
      );
      setWeatherPrefs(loadSavedJson(WEATHER_PREFS_KEY, DEFAULT_WEATHER_PREFS));
      setCalendarPrefs(loadSavedJson(CALENDAR_PREFS_KEY, DEFAULT_CALENDAR_PREFS));
      setDrivePrefs(loadSavedJson(DRIVE_PREFS_KEY, DEFAULT_DRIVE_PREFS));
      setVolumePrefs(loadSavedJson(VOLUME_PREFS_KEY, DEFAULT_VOLUME_PREFS));
      setPomodoroPrefs(loadSavedJson(POMODORO_PREFS_KEY, DEFAULT_POMODORO_PREFS));
    };

    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", reloadAllPrefs).then((fn) => {
      unlisten = fn;
    });

    window.addEventListener("storage", reloadAllPrefs);
    return () => {
      if (unlisten) unlisten();
      window.removeEventListener("storage", reloadAllPrefs);
    };
  }, []);

  const pillRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const iconButtonRefs = useRef<Partial<Record<PluginId, HTMLButtonElement | null>>>({});
  const closeTimerRef = useRef<number | null>(null);

  const activePlugin: PluginId | null = hoveredPlugin ?? pinnedPlugin;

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

  const openSettings = (section = "general") => {
    clearCloseTimer();
    setHoveredPlugin(null);
    setPinnedPlugin(null);
    invoke("open_settings_window", { section }).catch(console.error);
  };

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
          const fallbackLeft = Math.max(
            12,
            Math.min(960 - DROPDOWN_WIDTH - 12, dropdownCenterX - DROPDOWN_WIDTH / 2)
          );
          minX = Math.min(minX, fallbackLeft);
          maxX = Math.max(maxX, fallbackLeft + DROPDOWN_WIDTH);
          maxY = Math.max(maxY, 210);
        }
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
  }, [activePlugin, dropdownCenterX]);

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
        if (pinnedPlugin) setPinnedPlugin(null);
      }}
    >
      {/* BARRA SUPERIORE FISSA CON ICONE PLUGIN + ICONA INGRANAGGIO DEDICATA */}
      <div
        ref={pillRef}
        onContextMenu={(e) => {
          e.preventDefault();
          openSettings("general");
        }}
        onClick={(e) => e.stopPropagation()}
        className="relative z-30 flex h-[34px] items-center gap-1 rounded-t-none rounded-b-[18px] border-x border-b border-t-0 px-2.5 shadow-xl backdrop-blur-2xl transition-colors
                   bg-zinc-100/94 border-zinc-300/90 text-zinc-900 shadow-black/15
                   dark:bg-zinc-950/95 dark:border-white/20 dark:text-zinc-50 dark:shadow-black/70"
      >
        {enabledPlugins.length === 0 ? (
          <span className="px-1.5 text-[11px] font-semibold opacity-70">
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
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  openSettings(plugin.id);
                }}
                onWheel={(e) => {
                  if (plugin.id === "volume" && volume) {
                    e.stopPropagation();
                    const delta =
                      e.deltaY < 0 ? volumePrefs.wheelStep : -volumePrefs.wheelStep;
                    setVolumePercent(volume.volumePercent + delta);
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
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

        {/* Separatore verticale */}
        <div className="mx-0.5 h-4 w-px bg-black/15 dark:bg-white/15" />

        {/* Icona ingranaggio dedicata per aprire la finestra Impostazioni */}
        <button
          type="button"
          title="Impostazioni"
          aria-label="Impostazioni"
          onMouseEnter={() => {
            clearCloseTimer();
            setHoveredPlugin(null);
          }}
          onClick={(e) => {
            e.stopPropagation();
            openSettings("general");
          }}
          className="group flex h-7 w-7 items-center justify-center rounded-xl text-zinc-600 transition-all cursor-pointer hover:bg-black/10 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-white/15 dark:hover:text-white"
        >
          <svg
            className="h-4 w-4 transition-transform duration-300 group-hover:rotate-45"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <circle cx="12" cy="12" r="3" />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
            />
          </svg>
        </button>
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
            onContextMenu={(e) => {
              e.preventDefault();
              openSettings(activePlugin);
            }}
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
    </div>
  );
};
