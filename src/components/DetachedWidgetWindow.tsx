import React, { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  AppearancePreferences,
  CalendarPreferences,
  ClipboardPreferences,
  DrivePreferences,
  MediaPreferences,
  NetworkPreferences,
  NotesPreferences,
  PluginId,
  PomodoroPreferences,
  RecentFilesPreferences,
  ScreenshotPreferences,
  SysMonPreferences,
  VolumePreferences,
  WeatherPreferences,
  WhatsAppPreferences,
} from "../types/plugins";
import { getAccentMeta, resolveSurfaceVisuals } from "../utils/themeSkins";
import {
  APPEARANCE_PREFS_KEY,
  CALENDAR_PREFS_KEY,
  CLIPBOARD_PREFS_KEY,
  DEFAULT_APPEARANCE_PREFS,
  DEFAULT_CALENDAR_PREFS,
  DEFAULT_CLIPBOARD_PREFS,
  DEFAULT_DRIVE_PREFS,
  DEFAULT_MEDIA_PREFS,
  DEFAULT_NETWORK_PREFS,
  DEFAULT_NOTES_PREFS,
  DEFAULT_PLUGINS,
  DEFAULT_POMODORO_PREFS,
  DEFAULT_RECENT_FILES_PREFS,
  DEFAULT_SCREENSHOT_PREFS,
  DEFAULT_SYSMON_PREFS,
  DEFAULT_VOLUME_PREFS,
  DEFAULT_WEATHER_PREFS,
  DEFAULT_WHATSAPP_PREFS,
  DRIVE_PREFS_KEY,
  loadSavedJson,
  MEDIA_PREFS_KEY,
  NETWORK_PREFS_KEY,
  NOTES_PREFS_KEY,
  POMODORO_PREFS_KEY,
  RECENT_FILES_PREFS_KEY,
  savePrefJson,
  SCREENSHOT_PREFS_KEY,
  SYSMON_PREFS_KEY,
  VOLUME_PREFS_KEY,
  WEATHER_PREFS_KEY,
  WHATSAPP_PREFS_KEY,
} from "../utils/preferences";
import { useSmtcMedia } from "../hooks/useSmtcMedia";
import { useSysMon } from "../hooks/useSysMon";
import { useVolume } from "../hooks/useVolume";
import { usePomodoro } from "../hooks/usePomodoro";
import { useWeather } from "../hooks/useWeather";
import { useMeetings } from "../hooks/useMeetings";
import { useGoogleWorkspace } from "../hooks/useGoogleWorkspace";
import { useRecentFiles } from "../hooks/useRecentFiles";
import { useDropShelf } from "../hooks/useDropShelf";
import { useScreenshots } from "../hooks/useScreenshots";
import { useClipboard } from "../hooks/useClipboard";
import { useNetwork } from "../hooks/useNetwork";
import { useBattery } from "../hooks/useBattery";
import { useNotes } from "../hooks/useNotes";
import { useWhatsApp } from "../hooks/useWhatsApp";
import { useQuickActions } from "../hooks/useQuickActions";
import { MediaExpandedCard } from "./plugins/MediaWidget";
import { SpotlightExpandedCard } from "./plugins/SpotlightWidget";
import { VolumeExpandedCard } from "./plugins/VolumeWidget";
import { MeetingsExpandedCard } from "./plugins/MeetingsWidget";
import { CalendarExpandedCard } from "./plugins/CalendarWidget";
import { DriveExpandedCard } from "./plugins/DriveWidget";
import { DropShelfExpandedCard } from "./plugins/DropShelfWidget";
import { WhatsAppExpandedCard } from "./plugins/WhatsAppWidget";
import { ScreenshotExpandedCard } from "./plugins/ScreenshotWidget";
import { ClipboardExpandedCard } from "./plugins/ClipboardWidget";
import { NotesExpandedCard } from "./plugins/NotesWidget";
import { WeatherExpandedCard } from "./plugins/WeatherWidget";
import { PomodoroExpandedCard } from "./plugins/PomodoroWidget";
import { NetworkExpandedCard } from "./plugins/NetworkWidget";
import { BatteryExpandedCard } from "./plugins/BatteryWidget";
import { QuickActionsExpandedCard } from "./plugins/QuickActionsWidget";
import { SysMonExpandedCard } from "./plugins/SysMonWidget";

interface DetachedShellProps {
  onDockToBar: () => void;
}

const DetachedMediaBody: React.FC = () => {
  const [prefs, setPrefs] = useState<MediaPreferences>(() =>
    loadSavedJson(MEDIA_PREFS_KEY, DEFAULT_MEDIA_PREFS)
  );
  const {
    media,
    lyrics,
    livePositionMs,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekToMs,
    retryLyrics,
  } = useSmtcMedia();

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", () => {
      setPrefs(loadSavedJson(MEDIA_PREFS_KEY, DEFAULT_MEDIA_PREFS));
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  return (
    <MediaExpandedCard
      media={media}
      lyrics={lyrics}
      livePositionMs={livePositionMs}
      showLyrics={prefs.showLyrics}
      karaokeHighlightMode={prefs.karaokeHighlightMode}
      karaokeFontSize={prefs.karaokeFontSize}
      lyricsOffsetMs={prefs.lyricsOffsetMs}
      onToggleLyrics={() => {
        const next = { ...prefs, showLyrics: !prefs.showLyrics };
        setPrefs(next);
        savePrefJson(MEDIA_PREFS_KEY, next);
      }}
      onTogglePlayPause={togglePlayPause}
      onNext={nextTrack}
      onPrev={prevTrack}
      onSeekMs={seekToMs}
      onChangeOffsetMs={(nextOffset) => {
        const next = { ...prefs, lyricsOffsetMs: nextOffset };
        setPrefs(next);
        savePrefJson(MEDIA_PREFS_KEY, next);
      }}
      onRetryLyrics={retryLyrics}
    />
  );
};

const DetachedVolumeBody: React.FC = () => {
  const [prefs, setPrefs] = useState<VolumePreferences>(() =>
    loadSavedJson(VOLUME_PREFS_KEY, DEFAULT_VOLUME_PREFS)
  );
  const {
    volume,
    spectrum,
    setVolumePercent,
    toggleMute,
    selectOutputDevice,
    setAppVolumePercent,
    toggleAppMute,
  } = useVolume();

  useEffect(() => {
    invoke("set_volume_spectrum_active", { active: true }).catch(() => {});
    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", () => {
      setPrefs(loadSavedJson(VOLUME_PREFS_KEY, DEFAULT_VOLUME_PREFS));
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      invoke("set_volume_spectrum_active", { active: false }).catch(() => {});
      if (unlisten) unlisten();
    };
  }, []);

  return (
    <div
      onWheel={(e) => {
        if (volume) {
          e.stopPropagation();
          const delta =
            e.deltaY < 0 ? prefs.wheelStep : -prefs.wheelStep;
          setVolumePercent(volume.volumePercent + delta);
        }
      }}
    >
      <VolumeExpandedCard
        volume={volume}
        spectrum={spectrum}
        wheelStep={prefs.wheelStep}
        onSetVolumePercent={setVolumePercent}
        onToggleMute={toggleMute}
        onSelectOutputDevice={selectOutputDevice}
        onSetAppVolumePercent={setAppVolumePercent}
        onToggleAppMute={toggleAppMute}
      />
    </div>
  );
};

const DetachedMeetingsBody: React.FC = () => {
  const {
    meetings,
    refreshMeetings,
    toggleMicMute,
    setMicVolume,
    launchPlatform,
  } = useMeetings();
  const { google } = useGoogleWorkspace();

  const todayIsoStr = new Date().toISOString().slice(0, 10);
  const upcomingMeetEvent = google.authenticated
    ? google.events.find(
        (e) => !e.isPast && Boolean(e.meetLink) && e.dateIso >= todayIsoStr
      ) ?? null
    : null;

  return (
    <MeetingsExpandedCard
      meetings={meetings}
      upcomingMeetEvent={upcomingMeetEvent}
      onToggleMicMute={toggleMicMute}
      onSetMicVolume={setMicVolume}
      onLaunchPlatform={launchPlatform}
      onRefresh={refreshMeetings}
    />
  );
};

const DetachedCalendarBody: React.FC = () => {
  const [prefs, setPrefs] = useState<CalendarPreferences>(() =>
    loadSavedJson(CALENDAR_PREFS_KEY, DEFAULT_CALENDAR_PREFS)
  );
  const {
    google,
    isSyncing,
    saveCredentialsAndConnect,
    connectGoogle,
    refreshGoogle,
    createCalendarEvent,
    openUrl,
  } = useGoogleWorkspace();

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", () => {
      setPrefs(loadSavedJson(CALENDAR_PREFS_KEY, DEFAULT_CALENDAR_PREFS));
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  return (
    <CalendarExpandedCard
      google={google}
      prefs={prefs}
      isSyncing={isSyncing}
      onConnect={connectGoogle}
      onRefresh={refreshGoogle}
      onSaveCredentialsAndConnect={saveCredentialsAndConnect}
      onCreateEvent={createCalendarEvent}
      onOpenUrl={openUrl}
    />
  );
};

const DetachedDriveBody: React.FC = () => {
  const [recentPrefs, setRecentPrefs] = useState<RecentFilesPreferences>(() =>
    loadSavedJson(RECENT_FILES_PREFS_KEY, DEFAULT_RECENT_FILES_PREFS)
  );
  const [drivePrefs, setDrivePrefs] = useState<DrivePreferences>(() =>
    loadSavedJson(DRIVE_PREFS_KEY, DEFAULT_DRIVE_PREFS)
  );
  const {
    recentFiles,
    isRefreshing,
    refreshRecentFiles,
    openFile,
    openFileLocation,
  } = useRecentFiles();
  const {
    google,
    isSyncing,
    connectGoogle,
    refreshGoogle,
    openUrl,
  } = useGoogleWorkspace();

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", () => {
      setRecentPrefs(
        loadSavedJson(RECENT_FILES_PREFS_KEY, DEFAULT_RECENT_FILES_PREFS)
      );
      setDrivePrefs(loadSavedJson(DRIVE_PREFS_KEY, DEFAULT_DRIVE_PREFS));
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  return (
    <DriveExpandedCard
      recentFiles={recentFiles}
      recentPrefs={recentPrefs}
      isRefreshingRecent={isRefreshing}
      onRefreshRecent={refreshRecentFiles}
      onOpenRecentFile={openFile}
      onOpenRecentLocation={openFileLocation}
      google={google}
      drivePrefs={drivePrefs}
      isSyncingGoogle={isSyncing}
      onConnectGoogle={connectGoogle}
      onRefreshGoogle={refreshGoogle}
      onOpenUrl={openUrl}
      onOpenDriveSettings={() =>
        invoke("open_settings_window", { section: "drive:google" }).catch(
          console.error
        )
      }
    />
  );
};

const DetachedDropShelfBody: React.FC = () => {
  const {
    shelf,
    isDragOverBar,
    isBusy,
    feedbackMsg,
    errorMsg,
    pickFiles,
    removeItem,
    clearShelf,
    openItem,
    revealItem,
    copyFilesToClipboard,
    createZipArchive,
  } = useDropShelf();

  return (
    <DropShelfExpandedCard
      shelf={shelf}
      isDragOverBar={isDragOverBar}
      isBusy={isBusy}
      feedbackMsg={feedbackMsg}
      errorMsg={errorMsg}
      onPickFiles={pickFiles}
      onRemoveItem={removeItem}
      onClearShelf={clearShelf}
      onOpenItem={openItem}
      onRevealItem={revealItem}
      onCopyFilesToClipboard={copyFilesToClipboard}
      onCreateZipArchive={createZipArchive}
    />
  );
};

const DetachedWhatsAppBody: React.FC = () => {
  const [prefs, setPrefs] = useState<WhatsAppPreferences>(() =>
    loadSavedJson(WHATSAPP_PREFS_KEY, DEFAULT_WHATSAPP_PREFS)
  );
  const {
    whatsapp,
    isRefreshing,
    refreshWhatsApp,
    markAsRead,
    markAllAsRead,
    clearAll,
    openWhatsApp,
  } = useWhatsApp();

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", () => {
      setPrefs(loadSavedJson(WHATSAPP_PREFS_KEY, DEFAULT_WHATSAPP_PREFS));
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  return (
    <WhatsAppExpandedCard
      whatsapp={whatsapp}
      prefs={prefs}
      isRefreshing={isRefreshing}
      onRefresh={refreshWhatsApp}
      onOpenWhatsApp={(msgId) => openWhatsApp(msgId)}
      onMarkAsRead={markAsRead}
      onMarkAllAsRead={markAllAsRead}
      onClearAll={clearAll}
    />
  );
};

const DetachedScreenshotBody: React.FC = () => {
  const [prefs, setPrefs] = useState<ScreenshotPreferences>(() =>
    loadSavedJson(SCREENSHOT_PREFS_KEY, DEFAULT_SCREENSHOT_PREFS)
  );
  const {
    screenshots,
    copiedId,
    refreshScreenshots,
    captureNow,
    openFile,
    openFolder,
    copyToClipboard,
  } = useScreenshots();

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", () => {
      setPrefs(loadSavedJson(SCREENSHOT_PREFS_KEY, DEFAULT_SCREENSHOT_PREFS));
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  return (
    <ScreenshotExpandedCard
      screenshots={screenshots}
      prefs={prefs}
      copiedId={copiedId}
      onCaptureNow={captureNow}
      onRefresh={refreshScreenshots}
      onOpenFolder={openFolder}
      onOpenFile={openFile}
      onCopyToClipboard={copyToClipboard}
    />
  );
};

const DetachedClipboardBody: React.FC = () => {
  const [prefs, setPrefs] = useState<ClipboardPreferences>(() =>
    loadSavedJson(CLIPBOARD_PREFS_KEY, DEFAULT_CLIPBOARD_PREFS)
  );
  const {
    clipboard,
    feedbackId,
    triggerItem,
    togglePin,
    deleteItem,
    clearHistory,
  } = useClipboard();

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", () => {
      setPrefs(loadSavedJson(CLIPBOARD_PREFS_KEY, DEFAULT_CLIPBOARD_PREFS));
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  return (
    <ClipboardExpandedCard
      clipboard={clipboard}
      prefs={prefs}
      feedbackId={feedbackId}
      onTriggerItem={(id, autoPaste) => triggerItem(id, autoPaste)}
      onTogglePin={togglePin}
      onDeleteItem={deleteItem}
      onClearHistory={() => clearHistory(false)}
    />
  );
};

const DetachedNotesBody: React.FC = () => {
  const [prefs, setPrefs] = useState<NotesPreferences>(() =>
    loadSavedJson(NOTES_PREFS_KEY, DEFAULT_NOTES_PREFS)
  );
  const {
    notes,
    addItem,
    toggleDone,
    togglePin,
    deleteItem,
    clearCompleted,
  } = useNotes();

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", () => {
      setPrefs(loadSavedJson(NOTES_PREFS_KEY, DEFAULT_NOTES_PREFS));
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  return (
    <NotesExpandedCard
      notes={notes}
      prefs={prefs}
      onAddItem={addItem}
      onToggleDone={toggleDone}
      onTogglePin={togglePin}
      onDeleteItem={deleteItem}
      onClearCompleted={clearCompleted}
    />
  );
};

const DetachedWeatherBody: React.FC = () => {
  const [prefs, setPrefs] = useState<WeatherPreferences>(() =>
    loadSavedJson(WEATHER_PREFS_KEY, DEFAULT_WEATHER_PREFS)
  );
  const [appPrefs, setAppPrefs] = useState<AppearancePreferences>(() =>
    loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS)
  );
  const { weather, refresh } = useWeather(prefs.city);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", () => {
      setPrefs(loadSavedJson(WEATHER_PREFS_KEY, DEFAULT_WEATHER_PREFS));
      setAppPrefs(
        loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS)
      );
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  return (
    <WeatherExpandedCard
      weather={weather}
      prefs={prefs}
      iconStyle={appPrefs.weatherIconStyle}
      onRefresh={refresh}
    />
  );
};

const DetachedPomodoroBody: React.FC = () => {
  const [prefs, setPrefs] = useState<PomodoroPreferences>(() =>
    loadSavedJson(POMODORO_PREFS_KEY, DEFAULT_POMODORO_PREFS)
  );
  const { pomodoro, toggleRunning, resetTimer, switchPhase } =
    usePomodoro(prefs);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", () => {
      setPrefs(loadSavedJson(POMODORO_PREFS_KEY, DEFAULT_POMODORO_PREFS));
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  return (
    <PomodoroExpandedCard
      pomodoro={pomodoro}
      prefs={prefs}
      onToggleRunning={toggleRunning}
      onReset={resetTimer}
      onSwitchPhase={switchPhase}
    />
  );
};

const DetachedNetworkBody: React.FC = () => {
  const [prefs, setPrefs] = useState<NetworkPreferences>(() =>
    loadSavedJson(NETWORK_PREFS_KEY, DEFAULT_NETWORK_PREFS)
  );
  const { network, dlHistory, ulHistory, resetSession } = useNetwork(
    prefs.pingHost
  );

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", () => {
      setPrefs(loadSavedJson(NETWORK_PREFS_KEY, DEFAULT_NETWORK_PREFS));
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  return (
    <NetworkExpandedCard
      network={network}
      dlHistory={dlHistory}
      ulHistory={ulHistory}
      prefs={prefs}
      onResetSession={resetSession}
    />
  );
};

const DetachedBatteryBody: React.FC = () => {
  const {
    battery,
    profileError,
    brightnessError,
    selectPowerProfile,
    setBrightnessPercent,
  } = useBattery();

  return (
    <BatteryExpandedCard
      battery={battery}
      profileError={profileError}
      brightnessError={brightnessError}
      onSelectProfile={selectPowerProfile}
      onSetBrightness={setBrightnessPercent}
    />
  );
};

const DetachedQuickActionsBody: React.FC = () => {
  const {
    quickActions,
    actionError,
    busyAction,
    toggleBluetooth,
    emptyRecycleBin,
    runSystemAction,
  } = useQuickActions();

  return (
    <QuickActionsExpandedCard
      quickActions={quickActions}
      actionError={actionError}
      busyAction={busyAction}
      onToggleBluetooth={toggleBluetooth}
      onEmptyRecycleBin={emptyRecycleBin}
      onRunSystemAction={runSystemAction}
    />
  );
};

const DetachedSysMonBody: React.FC = () => {
  const [prefs, setPrefs] = useState<SysMonPreferences>(() =>
    loadSavedJson(SYSMON_PREFS_KEY, DEFAULT_SYSMON_PREFS)
  );
  const { sysmon, cpuHistory, ramHistory, killError, terminateProcess } =
    useSysMon();

  useEffect(() => {
    invoke("set_sysmon_detailed_active", { active: true }).catch(() => {});
    let unlisten: (() => void) | undefined;
    listen("settings:prefs-updated", () => {
      setPrefs(loadSavedJson(SYSMON_PREFS_KEY, DEFAULT_SYSMON_PREFS));
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      invoke("set_sysmon_detailed_active", { active: false }).catch(() => {});
      if (unlisten) unlisten();
    };
  }, []);

  return (
    <SysMonExpandedCard
      sysmon={sysmon}
      prefs={prefs}
      cpuHistory={cpuHistory}
      ramHistory={ramHistory}
      killError={killError}
      onTerminateProcess={terminateProcess}
    />
  );
};

const DetachedSpotlightBody: React.FC<DetachedShellProps> = ({
  onDockToBar,
}) => {
  const drivePrefs = loadSavedJson(DRIVE_PREFS_KEY, DEFAULT_DRIVE_PREFS);
  const { clipboard, triggerItem } = useClipboard();
  const { notes, toggleDone } = useNotes();
  const { recentFiles, openFile } = useRecentFiles();
  const { shelf } = useDropShelf();
  const { google, openUrl } = useGoogleWorkspace();
  const { whatsapp, openWhatsApp } = useWhatsApp();
  const { runSystemAction } = useQuickActions();
  const { toggleMicMute, launchPlatform } = useMeetings();
  const { captureNow } = useScreenshots();

  return (
    <SpotlightExpandedCard
      clipboard={clipboard}
      notes={notes}
      recentFiles={recentFiles}
      dropShelf={shelf}
      google={google}
      drivePrefs={drivePrefs}
      whatsapp={whatsapp}
      onTriggerClipboard={(id, autoPaste) => triggerItem(id, autoPaste)}
      onToggleNoteDone={toggleDone}
      onOpenRecentFile={openFile}
      onOpenUrl={openUrl}
      onOpenWhatsApp={(msgId) => openWhatsApp(msgId)}
      onRunSystemAction={runSystemAction}
      onToggleMicMute={toggleMicMute}
      onLaunchMeetingPlatform={launchPlatform}
      onCaptureScreenshot={captureNow}
      onOpenSettings={(sec = "bar") =>
        invoke("open_settings_window", { section: sec }).catch(console.error)
      }
      onCloseSpotlight={onDockToBar}
    />
  );
};

interface DetachedWidgetWindowProps {
  pluginId: PluginId;
}

export const DetachedWidgetWindow: React.FC<DetachedWidgetWindowProps> = ({
  pluginId,
}) => {
  const [alwaysOnTop, setAlwaysOnTop] = useState<boolean>(true);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [isHoveringDockZone, setIsHoveringDockZone] = useState<boolean>(false);
  const [appearancePrefs, setAppearancePrefs] = useState<AppearancePreferences>(
    () => loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS)
  );

  useEffect(() => {
    invoke<{ alwaysOnTop: boolean; collapsed?: boolean } | null>(
      "get_detached_widget_config",
      {
        pluginId,
      }
    )
      .then((cfg) => {
        if (cfg) {
          if (typeof cfg.alwaysOnTop === "boolean") {
            setAlwaysOnTop(cfg.alwaysOnTop);
          }
          if (typeof cfg.collapsed === "boolean") {
            setIsCollapsed(cfg.collapsed);
          }
        }
      })
      .catch(() => {});

    let unlistenDockHover: (() => void) | undefined;
    listen<{ pluginId: string; active: boolean }>(
      "widget:dock-hover",
      (event) => {
        if (event.payload.pluginId === pluginId) {
          setIsHoveringDockZone(Boolean(event.payload.active));
        }
      }
    ).then((fn) => {
      unlistenDockHover = fn;
    });

    const reloadAppearance = () => {
      setAppearancePrefs(
        loadSavedJson(APPEARANCE_PREFS_KEY, DEFAULT_APPEARANCE_PREFS)
      );
    };

    let unlistenPrefs: (() => void) | undefined;
    listen("settings:prefs-updated", reloadAppearance).then((fn) => {
      unlistenPrefs = fn;
    });
    window.addEventListener("storage", reloadAppearance);

    return () => {
      if (unlistenDockHover) unlistenDockHover();
      if (unlistenPrefs) unlistenPrefs();
      window.removeEventListener("storage", reloadAppearance);
    };
  }, [pluginId]);

  const handleDockToBar = useCallback(() => {
    invoke("dock_widget_to_bar", { pluginId }).catch(console.error);
  }, [pluginId]);

  const handleToggleTopmost = useCallback(() => {
    const next = !alwaysOnTop;
    setAlwaysOnTop(next);
    invoke("set_detached_widget_topmost", {
      pluginId,
      alwaysOnTop: next,
    }).catch(console.error);
  }, [alwaysOnTop, pluginId]);

  const handleToggleCollapsed = useCallback(() => {
    const next = !isCollapsed;
    setIsCollapsed(next);
    invoke("set_detached_widget_collapsed", {
      pluginId,
      collapsed: next,
    }).catch(console.error);
  }, [isCollapsed, pluginId]);

  const handleHeaderDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button")) return;
    getCurrentWindow()
      .startDragging()
      .catch(() => {});
  };

  const pluginMeta = DEFAULT_PLUGINS.find((p) => p.id === pluginId);
  const titleLabel = pluginMeta?.label ?? "Widget";

  const isDocDark =
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark");
  const surfaceVisuals = resolveSurfaceVisuals(
    appearancePrefs.surfaceTheme,
    isDocDark ? "dark" : "light",
    appearancePrefs.barOpacity
  );
  const accentMeta = getAccentMeta(appearancePrefs.accentColor);

  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        invoke("open_settings_window", { section: pluginId }).catch(
          console.error
        );
      }}
      style={{
        ...surfaceVisuals.detachedContainerStyle,
        borderColor: isHoveringDockZone
          ? accentMeta.hex
          : surfaceVisuals.detachedBorderColor,
      }}
      className={`flex h-screen w-screen flex-col overflow-hidden rounded-2xl border shadow-[0_14px_34px_rgba(0,0,0,0.34)] backdrop-blur-xl backdrop-saturate-150 transition-all ${
        surfaceVisuals.isDarkSurface
          ? "dark text-zinc-50"
          : "text-zinc-900"
      } ${isHoveringDockZone ? "scale-[0.96] ring-2 ring-current/40" : ""}`}
    >
      {/* BARRA SUPERIORE TRASCINABILE + CONTROLLI FLOTTANTI, COMPRIMI E RIAGGANCIO */}
      <div
        onPointerDown={handleHeaderDragStart}
        onDoubleClick={handleToggleCollapsed}
        title="Trascina per spostare sul desktop · Doppio clic per comprimere · Trascina sopra la Dynamic Island per riagganciare"
        className={`flex h-8 shrink-0 items-center justify-between gap-2 bg-black/[0.03] px-2.5 cursor-grab active:cursor-grabbing dark:bg-white/[0.04] ${
          isCollapsed ? "" : "border-b border-black/8 dark:border-white/10"
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0 pointer-events-none">
          <span className="text-[10px] opacity-35">⋮⋮</span>
          <span className="truncate text-[10.5px] font-bold tracking-tight">
            {isHoveringDockZone
              ? "Rilascia per riagganciare sulla barra"
              : titleLabel}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Comprimi / Espandi alla sola intestazione */}
          <button
            type="button"
            onClick={handleToggleCollapsed}
            title={
              isCollapsed
                ? "Espandi scheda widget"
                : "Comprimi alla sola barra del titolo"
            }
            className="flex h-5.5 w-5.5 items-center justify-center rounded-md bg-black/5 opacity-70 transition hover:opacity-100 dark:bg-white/10 cursor-pointer"
          >
            <svg
              className="h-3 w-3"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              viewBox="0 0 24 24"
            >
              {isCollapsed ? (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 9l6 6 6-6"
                />
              ) : (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 15l6-6 6 6"
                />
              )}
            </svg>
          </button>

          {/* Toggle Sempre in primo piano */}
          <button
            type="button"
            onClick={handleToggleTopmost}
            title={
              alwaysOnTop
                ? "Sempre in primo piano attivo (clicca per ancorare al livello desktop)"
                : "Ancorato al livello desktop (clicca per mantenere sempre in primo piano)"
            }
            style={
              alwaysOnTop
                ? {
                    backgroundColor: "var(--wdi-accent-soft)",
                    color: "var(--wdi-accent)",
                  }
                : undefined
            }
            className={`flex h-5.5 items-center gap-1 rounded-md px-1.5 text-[9px] font-bold transition cursor-pointer ${
              alwaysOnTop
                ? ""
                : "bg-black/5 opacity-65 hover:opacity-100 dark:bg-white/10"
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
                d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"
              />
            </svg>
          </button>

          {/* Riaggancia alla barra */}
          <button
            type="button"
            onClick={handleDockToBar}
            title="Riaggancia questo widget alla Dynamic Island"
            className="flex h-5.5 items-center gap-1 rounded-md bg-black/5 px-1.5 text-[9.5px] font-bold opacity-80 transition hover:bg-black/15 hover:opacity-100 dark:bg-white/10 dark:hover:bg-white/20 cursor-pointer"
          >
            <svg
              className="h-3 w-3"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 19V5m0 0l-5 5m5-5l5 5"
              />
            </svg>
            <span>Barra</span>
          </button>
        </div>
      </div>

      {/* CORPO MODULARE DEL WIDGET STACCATO (NASCOSTO SE COMPRESSO) */}
      {!isCollapsed && (
      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {pluginId === "media" && <DetachedMediaBody />}
        {pluginId === "spotlight" && (
          <DetachedSpotlightBody onDockToBar={handleDockToBar} />
        )}
        {pluginId === "volume" && <DetachedVolumeBody />}
        {pluginId === "meetings" && <DetachedMeetingsBody />}
        {pluginId === "calendar" && <DetachedCalendarBody />}
        {pluginId === "dropshelf" && <DetachedDropShelfBody />}
        {pluginId === "drive" && <DetachedDriveBody />}
        {pluginId === "whatsapp" && <DetachedWhatsAppBody />}
        {pluginId === "screenshot" && <DetachedScreenshotBody />}
        {pluginId === "clipboard" && <DetachedClipboardBody />}
        {pluginId === "notes" && <DetachedNotesBody />}
        {pluginId === "weather" && <DetachedWeatherBody />}
        {pluginId === "pomodoro" && <DetachedPomodoroBody />}
        {pluginId === "network" && <DetachedNetworkBody />}
        {pluginId === "battery" && <DetachedBatteryBody />}
        {pluginId === "quickactions" && <DetachedQuickActionsBody />}
        {pluginId === "sysmon" && <DetachedSysMonBody />}
      </div>
      )}
    </div>
  );
};
