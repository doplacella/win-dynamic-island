import React from "react";
import {
  BatteryPayload,
  NetworkPayload,
  NetworkPreferences,
  PowerProfileId,
  SysMonPayload,
  SysMonPreferences,
} from "../../types/plugins";
import { SysMonExpandedCard } from "./SysMonWidget";
import { formatSpeed, NetworkExpandedCard } from "./NetworkWidget";
import { BatteryExpandedCard } from "./BatteryWidget";

export type TelemetryTab = "sysmon" | "network" | "battery";

interface SystemTelemetryExpandedCardProps {
  activeTab: TelemetryTab;
  onSelectTab: (tab: TelemetryTab) => void;
  sysmon: SysMonPayload | null;
  sysMonPrefs: SysMonPreferences;
  cpuHistory: number[];
  ramHistory: number[];
  killError: string | null;
  onTerminateProcess: (pid: number) => void;
  network: NetworkPayload | null;
  networkPrefs: NetworkPreferences;
  dlHistory: number[];
  ulHistory: number[];
  onResetNetworkSession: () => void;
  battery: BatteryPayload | null;
  profileError: string | null;
  brightnessError: string | null;
  onSelectPowerProfile: (profile: PowerProfileId) => void;
  onSetBrightness: (percent: number) => void;
}

export const SystemTelemetryExpandedCard: React.FC<
  SystemTelemetryExpandedCardProps
> = ({
  activeTab,
  onSelectTab,
  sysmon,
  sysMonPrefs,
  cpuHistory,
  ramHistory,
  killError,
  onTerminateProcess,
  network,
  networkPrefs,
  dlHistory,
  ulHistory,
  onResetNetworkSession,
  battery,
  profileError,
  brightnessError,
  onSelectPowerProfile,
  onSetBrightness,
}) => {
  const tabs: { id: TelemetryTab; label: string; badge: string }[] = [
    {
      id: "sysmon",
      label: "Salute PC",
      badge: sysmon ? `${Math.round(sysmon.cpuPercent)}%` : "--",
    },
    {
      id: "network",
      label: "Rete",
      badge: network
        ? network.isConnected
          ? formatSpeed(network.downloadBytesPerSec)
          : "Offline"
        : "--",
    },
    {
      id: "battery",
      label: "Batteria",
      badge: battery
        ? battery.hasBattery
          ? `${battery.percent}%${battery.isCharging ? "⚡" : ""}`
          : "CA"
        : "--",
    },
  ];

  return (
    <div onClick={(e) => e.stopPropagation()} className="space-y-2">
      {/* Barra schede compatta con metriche live */}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/[0.06] p-1 dark:bg-white/[0.08]">
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              style={
                isSelected ? { backgroundColor: "var(--wdi-accent)" } : undefined
              }
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1 text-[10px] font-bold transition cursor-pointer ${
                isSelected
                  ? "text-white shadow-xs"
                  : "opacity-75 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
              }`}
            >
              <span className="truncate">{tab.label}</span>
              <span
                className={`shrink-0 rounded px-1 py-0.2 text-[8.5px] font-bold tabular-nums ${
                  isSelected
                    ? "bg-white/25 text-white"
                    : "bg-black/10 opacity-85 dark:bg-white/10"
                }`}
              >
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      {activeTab === "sysmon" && (
        <SysMonExpandedCard
          sysmon={sysmon}
          prefs={sysMonPrefs}
          cpuHistory={cpuHistory}
          ramHistory={ramHistory}
          killError={killError}
          onTerminateProcess={onTerminateProcess}
        />
      )}

      {activeTab === "network" && (
        <NetworkExpandedCard
          network={network}
          dlHistory={dlHistory}
          ulHistory={ulHistory}
          prefs={networkPrefs}
          onResetSession={onResetNetworkSession}
        />
      )}

      {activeTab === "battery" && (
        <BatteryExpandedCard
          battery={battery}
          profileError={profileError}
          brightnessError={brightnessError}
          onSelectProfile={onSelectPowerProfile}
          onSetBrightness={onSetBrightness}
        />
      )}
    </div>
  );
};
