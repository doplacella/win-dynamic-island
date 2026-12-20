import React from "react";
import type { AppearancePreferences, ThemeMode } from "../../../types/plugins";
import {
  ACCENT_COLOR_PRESETS,
  BAR_SURFACE_THEMES,
  getAccentMeta,
} from "../../../utils/themeSkins";
import { ToggleSwitch } from "../shared";

interface AppearanceThemeTabProps {
  appearance: AppearancePreferences;
  updateAppearance: (patch: Partial<AppearancePreferences>) => void;
  effectiveTheme: "light" | "dark";
  osTheme: "light" | "dark";
}

export const AppearanceThemeTab: React.FC<AppearanceThemeTabProps> = ({
  appearance,
  updateAppearance,
  effectiveTheme,
  osTheme,
}) => {
  const prevAcc = getAccentMeta(appearance.accentColor);
  const skinMeta =
    BAR_SURFACE_THEMES.find(
      (s) => s.id === (appearance.surfaceTheme ?? "adaptive")
    ) ?? BAR_SURFACE_THEMES[0];

  return (
  <div role="tabpanel" className="space-y-4">
    {/* Card Tema Interfaccia */}
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
            Tema Interfaccia
          </h2>
          <p className="text-[11px] opacity-60">
            Applicato solo alla barra superiore. La finestra Impostazioni mantiene sempre i colori del dispositivo ({osTheme === "dark" ? "Scuro" : "Chiaro"}).
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-black/5 px-2.5 py-0.5 text-[10.5px] font-semibold dark:bg-white/10">
          Barra: {effectiveTheme === "dark" ? "Scuro" : "Chiaro"}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
        {(
          [
            {
              id: "light" as ThemeMode,
              label: "Chiaro",
              desc: "Superficie luminosa",
              previewClass:
                "bg-zinc-200/80 border-zinc-300 text-zinc-900",
            },
            {
              id: "dark" as ThemeMode,
              label: "Scuro",
              desc: "Contrasto cornice OLED",
              previewClass:
                "bg-zinc-900 border-zinc-700 text-zinc-100",
            },
            {
              id: "system" as ThemeMode,
              label: "Segui dispositivo",
              desc: `Windows (${osTheme === "dark" ? "Scuro" : "Chiaro"})`,
              previewClass:
                "bg-gradient-to-r from-zinc-200 via-zinc-200 to-zinc-900 border-zinc-400 text-zinc-800",
            },
          ] as const
        ).map((item) => {
          const selected = appearance.themeMode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => updateAppearance({ themeMode: item.id })}
              className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition last:col-span-2 md:last:col-span-1 cursor-pointer ${
                selected
                  ? "border-sky-500 bg-sky-500/[0.06] ring-1 ring-sky-500"
                  : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
              }`}
            >
              <div
                className={`mb-2 flex h-10 w-full items-start justify-center rounded-lg border pt-0 ${item.previewClass}`}
              >
                <div className="h-3 w-14 rounded-b-lg border-x border-b border-current/25 bg-current/20" />
              </div>
              <div className="text-xs font-bold">{item.label}</div>
              <div className="text-[10.5px] opacity-60">{item.desc}</div>
            </button>
          );
        })}
      </div>
    </section>

    {/* Card Stile Superficie Barra (Temi Visivi) */}
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
            Stile Superficie Barra
          </h2>
          <p className="text-[11px] opacity-60">
            Scegli la finitura visiva della linguetta superiore.
          </p>
        </div>
        <span
          style={{
            backgroundColor: "var(--wdi-accent-soft)",
            color: "var(--wdi-accent)",
          }}
          className="rounded-full px-2.5 py-0.5 text-[10.5px] font-bold"
        >
          {skinMeta.label}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
        {BAR_SURFACE_THEMES.filter((s) => !s.featured).map((skin) => {
          const selected =
            (appearance.surfaceTheme ?? "adaptive") === skin.id;
          return (
            <button
              key={skin.id}
              type="button"
              onClick={() => updateAppearance({ surfaceTheme: skin.id })}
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
                  : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
              }`}
            >
              <div
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(45deg, rgba(120,120,128,0.12) 0px, rgba(120,120,128,0.12) 6px, transparent 6px, transparent 12px)",
                }}
                className="mb-2 flex h-10 w-full items-start justify-center rounded-lg border border-zinc-300/60 bg-zinc-200/60 pt-0 dark:border-zinc-700/70 dark:bg-zinc-900"
              >
                <div
                  style={{
                    background: skin.swatchBackground,
                    borderColor: skin.swatchBorder,
                    color: skin.swatchText,
                  }}
                  className="flex h-3.5 w-16 items-center justify-center gap-1 rounded-b-lg border-x border-b shadow-2xs"
                >
                  <span className="h-1 w-1 rounded-full bg-current opacity-80" />
                  <span className="h-1 w-1 rounded-full bg-current opacity-60" />
                  <span className="h-1 w-1 rounded-full bg-current opacity-80" />
                </div>
              </div>
              <div className="text-xs font-bold">{skin.label}</div>
              <div className="text-[10px] opacity-60">
                {skin.description}
              </div>
            </button>
          );
        })}
      </div>

      {BAR_SURFACE_THEMES.filter((s) => s.featured).map((skin) => {
        const selected =
          (appearance.surfaceTheme ?? "adaptive") === skin.id;
        return (
          <button
            key={skin.id}
            type="button"
            onClick={() => updateAppearance({ surfaceTheme: skin.id })}
            style={
              selected
                ? {
                    borderColor: "var(--wdi-accent)",
                    backgroundColor: "var(--wdi-accent-soft)",
                  }
                : undefined
            }
            className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition cursor-pointer ${
              selected
                ? "ring-1 ring-current/30"
                : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
            }`}
          >
            <div
              style={{
                backgroundImage:
                  "radial-gradient(circle at 20% 35%, rgba(56,189,248,0.34), transparent 52%), radial-gradient(circle at 80% 70%, rgba(129,140,248,0.30), transparent 52%), repeating-linear-gradient(45deg, rgba(120,120,128,0.11) 0px, rgba(120,120,128,0.11) 6px, transparent 6px, transparent 12px)",
              }}
              className="flex h-11 w-20 shrink-0 items-start justify-center rounded-lg border border-zinc-300/60 bg-zinc-200/60 pt-0 md:w-28 dark:border-zinc-700/70 dark:bg-zinc-900"
            >
              <div
                style={{
                  background: skin.swatchBackground,
                  borderColor: skin.swatchBorder,
                  color: skin.swatchText,
                  boxShadow:
                    "inset 0 1px 0 rgba(255,255,255,0.9), 0 3px 10px rgba(14,165,233,0.22)",
                }}
                className="flex h-4.5 w-20 items-center justify-center gap-1 rounded-b-lg border-x border-b backdrop-blur-sm"
              >
                <span className="h-1 w-1 rounded-full bg-current opacity-85" />
                <span className="h-1 w-1 rounded-full bg-current opacity-65" />
                <span className="h-1 w-1 rounded-full bg-current opacity-85" />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold">{skin.label}</span>
                <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[9.5px] font-bold text-sky-700 dark:text-sky-300">
                  Adattivo · Ottico
                </span>
              </div>
              <div className="mt-0.5 text-[10.5px] opacity-65">
                {skin.description}
              </div>
            </div>
          </button>
        );
      })}
    </section>

    {/* Card Colore d'Accento & Tipografia */}
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
              Colore d'Accento
            </h2>
            <p className="text-[11px] opacity-60">
              Personalizza il colore d'accento della barra superiore e dell'anteprima (le Impostazioni restano sui colori neutri di sistema).
            </p>
          </div>
          <span className="shrink-0 text-[11px] font-semibold opacity-75">
            {prevAcc.label}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 md:grid-cols-6">
          {ACCENT_COLOR_PRESETS.map((acc) => {
            const active = (appearance.accentColor ?? "sky") === acc.id;
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => updateAppearance({ accentColor: acc.id })}
                style={
                  active
                    ? {
                        borderColor: acc.hex,
                        backgroundColor: acc.softHex,
                      }
                    : undefined
                }
                className={`flex flex-col items-center gap-1.5 rounded-xl border py-2 px-1.5 text-[10.5px] font-semibold transition cursor-pointer ${
                  active
                    ? "font-bold shadow-2xs"
                    : "border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/60"
                }`}
              >
                <span
                  style={{ backgroundColor: acc.hex }}
                  className={`h-4 w-4 rounded-full shadow-xs ${
                    active
                      ? "ring-2 ring-offset-2 ring-offset-white dark:ring-offset-zinc-900"
                      : ""
                  }`}
                />
                <span className="truncate">{acc.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
        <div>
          <div className="text-xs font-semibold">
            Tipografia compatta ad alta leggibilità
          </div>
          <div className="text-[11px] opacity-60">
            Ottimizza spaziatura dei caratteri e numeri tabellari su barra, tendine e widget.
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            updateAppearance({
              compactTypography: !appearance.compactTypography,
            })
          }
          className="shrink-0 cursor-pointer"
        >
          <ToggleSwitch checked={appearance.compactTypography ?? true} />
        </button>
      </div>

      <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/90 px-3 py-2.5 text-[11px] leading-relaxed dark:border-zinc-800 dark:bg-zinc-950/60">
        <span className="font-semibold">Finestra Impostazioni:</span>{" "}
        <span className="opacity-75">
          mantiene sempre sfondo solido opaco e tema nativo di Windows ({osTheme === "dark" ? "Scuro" : "Chiaro"}), indipendentemente da tema, skin o accento scelti per la barra, così da evitare artefatti grafici all'apertura.
        </span>
      </div>
    </section>
  </div>
  );
};
