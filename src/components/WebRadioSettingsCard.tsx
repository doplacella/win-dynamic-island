import React, { useState } from "react";
import { WebRadioStation } from "../types/plugins";
import { useWebRadio } from "../hooks/useWebRadio";
import { StationIcon } from "./StationIcon";

interface WebRadioSettingsCardProps {
  showRadio: boolean;
  onToggleShowRadio: () => void;
  toggleSwitchRender: (checked: boolean) => React.ReactNode;
}

const ACCENT_PALETTE = [
  "#0054a6",
  "#e11d48",
  "#dc2626",
  "#ea580c",
  "#d97706",
  "#16a34a",
  "#0d9488",
  "#0284c7",
  "#4f46e5",
  "#7c3aed",
  "#db2777",
];

function makeShortCode(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return name.trim().slice(0, 3).toUpperCase() || "RAD";
}

export const WebRadioSettingsCard: React.FC<WebRadioSettingsCardProps> = ({
  showRadio,
  onToggleShowRadio,
  toggleSwitchRender,
}) => {
  const {
    prefs,
    commitPrefs,
    iconsCache,
    isSyncingIcons,
    isRefreshingStreams,
    syncMessage,
    syncIconsFromTvItalia,
    refreshStreamsFromDirectory,
  } = useWebRadio({ enableAudio: false });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editStreamDraft, setEditStreamDraft] = useState("");
  const [editIconDraft, setEditIconDraft] = useState("");
  const [iconFilter, setIconFilter] = useState("");

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newStreamUrl, setNewStreamUrl] = useState("");
  const [newIconUrl, setNewIconUrl] = useState("");

  const enabledCount = prefs.stations.filter((s) => s.enabled).length;

  const toggleStationEnabled = (id: string) => {
    commitPrefs({
      ...prefs,
      stations: prefs.stations.map((s) =>
        s.id === id ? { ...s, enabled: !s.enabled } : s
      ),
    });
  };

  const moveStation = (id: string, dir: -1 | 1) => {
    const idx = prefs.stations.findIndex((s) => s.id === id);
    const target = idx + dir;
    if (idx === -1 || target < 0 || target >= prefs.stations.length) return;
    const copy = [...prefs.stations];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    commitPrefs({ ...prefs, stations: copy });
  };

  const deleteCustomStation = (id: string) => {
    commitPrefs({
      ...prefs,
      stations: prefs.stations.filter((s) => s.id !== id),
    });
    if (editingId === id) setEditingId(null);
  };

  const setAllEnabled = (mode: "all" | "none" | "top10") => {
    commitPrefs({
      ...prefs,
      stations: prefs.stations.map((s, idx) => ({
        ...s,
        enabled: mode === "all" ? true : mode === "none" ? false : idx < 10,
      })),
    });
  };

  const openEditor = (station: WebRadioStation) => {
    if (editingId === station.id) {
      setEditingId(null);
      return;
    }
    setEditingId(station.id);
    setEditStreamDraft(station.streamUrl);
    setEditIconDraft(station.iconUrl ?? "");
    setIconFilter(station.name.split(" ")[0] || "");
  };

  const saveEditor = (id: string) => {
    commitPrefs({
      ...prefs,
      stations: prefs.stations.map((s) =>
        s.id === id
          ? {
              ...s,
              streamUrl: editStreamDraft.trim(),
              iconUrl: editIconDraft.trim() || null,
            }
          : s
      ),
    });
    setEditingId(null);
  };

  const handleAddStation = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) return;
    const slug =
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "radio";
    const id = `custom-${slug}-${Date.now().toString(36)}`;
    const color =
      ACCENT_PALETTE[prefs.stations.length % ACCENT_PALETTE.length];

    const created: WebRadioStation = {
      id,
      name: cleanName,
      shortCode: makeShortCode(cleanName),
      accentHex: color,
      streamUrl: newStreamUrl.trim(),
      iconUrl: newIconUrl.trim() || null,
      enabled: true,
      aliases: [cleanName.toLowerCase().replace(/[^a-z0-9]/g, "")],
      isCustom: true,
    };

    commitPrefs({
      ...prefs,
      stations: [created, ...prefs.stations],
    });
    setNewName("");
    setNewStreamUrl("");
    setNewIconUrl("");
    setShowAddForm(false);
  };

  const filteredRepoIcons =
    iconsCache?.icons.filter((ic) => {
      const q = iconFilter.trim().toLowerCase();
      if (!q) return true;
      return (
        ic.name.toLowerCase().includes(q) || ic.path.toLowerCase().includes(q)
      );
    }).slice(0, 36) ?? [];

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900">
      {/* Intestazione + toggle visibilità sezione destra */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
            Web Radio Italiane (Sezione Destra)
          </h2>
          <p className="text-[11px] opacity-60">
            Scegli quali stazioni lasciare nella tendina Media e sincronizza le icone da{" "}
            <span className="font-mono font-semibold">maginetweb-arch/TVITALIA</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleShowRadio}
          className="flex shrink-0 items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold dark:border-zinc-700 dark:bg-zinc-950 cursor-pointer"
        >
          <span>Mostra</span>
          {toggleSwitchRender(showRadio)}
        </button>
      </div>

      {/* Azioni rapide: Sync TVITALIA, Aggiorna flussi live, Filtri */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={isSyncingIcons}
            onClick={() => syncIconsFromTvItalia(false)}
            style={{
              backgroundColor: "var(--wdi-accent-soft)",
              color: "var(--wdi-accent)",
            }}
            className="rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition hover:opacity-85 disabled:opacity-45 cursor-pointer"
          >
            {isSyncingIcons
              ? "Sincronizzo TVITALIA..."
              : "Sincronizza icone TVITALIA"}
          </button>

          <button
            type="button"
            disabled={isRefreshingStreams}
            onClick={() => refreshStreamsFromDirectory(false)}
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-500/20 disabled:opacity-45 dark:text-rose-300 cursor-pointer"
          >
            {isRefreshingStreams
              ? "Aggiorno flussi..."
              : "Aggiorna flussi live"}
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[11px] font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
          >
            {showAddForm ? "Annulla" : "+ Aggiungi"}
          </button>
        </div>

        <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10.5px] font-bold tabular-nums text-rose-700 dark:text-rose-300">
          {enabledCount}/{prefs.stations.length} visibili
        </span>
      </div>

      {/* Messaggio di stato sync / cache */}
      {syncMessage && (
        <div className="rounded-xl bg-zinc-100 px-3 py-2 text-[11px] font-medium text-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-200">
          {syncMessage}
        </div>
      )}

      {iconsCache && iconsCache.icons.length > 0 && !syncMessage && (
        <div className="text-[10.5px] opacity-55">
          Cache locale TVITALIA: {iconsCache.icons.length} icone indicizzate ({iconsCache.branch}).
        </div>
      )}

      {/* Form aggiunta stazione personalizzata */}
      {showAddForm && (
        <form
          onSubmit={handleAddStation}
          className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950"
        >
          <div className="text-[11px] font-bold">Nuova stazione Web Radio</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              required
              placeholder="Nome stazione (es. Radio Rock)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-900"
            />
            <input
              type="url"
              placeholder="URL stream diretto MP3/AAC (opzionale)"
              value={newStreamUrl}
              onChange={(e) => setNewStreamUrl(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-900"
            />
          </div>
          <input
            type="url"
            placeholder="URL icona (opzionale, es. raw.githubusercontent.com/...)"
            value={newIconUrl}
            onChange={(e) => setNewIconUrl(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-900"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              style={{ backgroundColor: "var(--wdi-accent)" }}
              className="rounded-lg px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              Aggiungi alla lista
            </button>
          </div>
        </form>
      )}

      {/* Scorciatoie selezione */}
      <div className="flex items-center gap-1.5 text-[10.5px]">
        <span className="opacity-55 mr-1">Selezione rapida:</span>
        <button
          type="button"
          onClick={() => setAllEnabled("all")}
          className="rounded-lg border border-zinc-200 px-2 py-0.5 font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
        >
          Tutte
        </button>
        <button
          type="button"
          onClick={() => setAllEnabled("top10")}
          className="rounded-lg border border-zinc-200 px-2 py-0.5 font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
        >
          Principali (10)
        </button>
        <button
          type="button"
          onClick={() => setAllEnabled("none")}
          className="rounded-lg border border-zinc-200 px-2 py-0.5 font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800 cursor-pointer"
        >
          Nessuna
        </button>
      </div>

      {/* Elenco stazioni con toggle di visibilità e editor icona/stream */}
      <div className="max-h-[310px] space-y-1.5 overflow-y-auto pr-1">
        {prefs.stations.map((station, idx) => {
          const isEditing = editingId === station.id;
          const hasStream = Boolean(station.streamUrl.trim());
          return (
            <div
              key={station.id}
              className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/60"
            >
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <StationIcon
                    station={station}
                    sizeClass="h-7 w-7"
                    textClass="text-[8.5px]"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold">
                        {station.name}
                      </span>
                      {station.isCustom && (
                        <span className="rounded bg-violet-500/15 px-1 py-0.2 text-[8.5px] font-bold text-violet-700 dark:text-violet-300">
                          Custom
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] opacity-60">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          hasStream ? "bg-emerald-500" : "bg-amber-500"
                        }`}
                      />
                      <span className="truncate">
                        {hasStream
                          ? "Flusso configurato"
                          : "Flusso auto al primo avvio / Aggiorna"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveStation(station.id, -1)}
                    title="Sposta in alto"
                    className="rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-bold disabled:opacity-25 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={idx === prefs.stations.length - 1}
                    onClick={() => moveStation(station.id, 1)}
                    title="Sposta in basso"
                    className="rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-bold disabled:opacity-25 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditor(station)}
                    title="Modifica URL flusso o scegli icona da TVITALIA"
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
                      isEditing
                        ? "border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                        : "border-zinc-200 bg-white opacity-75 hover:opacity-100 dark:border-zinc-700 dark:bg-zinc-800"
                    }`}
                  >
                    ✎
                  </button>
                  {station.isCustom && (
                    <button
                      type="button"
                      onClick={() => deleteCustomStation(station.id)}
                      title="Elimina stazione personalizzata"
                      className="rounded-md px-1.5 py-0.5 text-xs font-bold text-rose-500 hover:bg-rose-500/15 cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleStationEnabled(station.id)}
                    aria-label={`Mostra ${station.name} nella tendina Media`}
                    className="ml-1 cursor-pointer"
                  >
                    {toggleSwitchRender(station.enabled)}
                  </button>
                </div>
              </div>

              {isEditing && (
                <div className="space-y-2 border-t border-zinc-200/80 bg-white/80 p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-semibold opacity-70">
                      URL Flusso Audio (MP3/AAC diretto)
                    </label>
                    <input
                      type="text"
                      value={editStreamDraft}
                      onChange={(e) => setEditStreamDraft(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2 py-1 text-[11px] outline-none dark:border-zinc-700 dark:bg-zinc-950"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-semibold opacity-70">
                      URL Icona (automatico da TVITALIA o personalizzato)
                    </label>
                    <input
                      type="text"
                      value={editIconDraft}
                      onChange={(e) => setEditIconDraft(e.target.value)}
                      placeholder="https://raw.githubusercontent.com/maginetweb-arch/TVITALIA/..."
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2 py-1 text-[11px] outline-none dark:border-zinc-700 dark:bg-zinc-950"
                    />
                  </div>

                  {iconsCache && iconsCache.icons.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold opacity-70">
                          Scegli icona dal repository TVITALIA:
                        </span>
                        <input
                          type="text"
                          value={iconFilter}
                          onChange={(e) => setIconFilter(e.target.value)}
                          placeholder="Filtra nome..."
                          className="w-36 rounded-md border border-zinc-300 bg-white px-2 py-0.5 text-[10px] outline-none dark:border-zinc-700 dark:bg-zinc-950"
                        />
                      </div>
                      <div className="grid max-h-24 grid-cols-6 gap-1.5 overflow-y-auto rounded-lg border border-zinc-200 bg-zinc-50 p-1.5 dark:border-zinc-800 dark:bg-zinc-950">
                        {filteredRepoIcons.map((ic) => (
                          <button
                            key={ic.path}
                            type="button"
                            onClick={() => setEditIconDraft(ic.url)}
                            title={ic.path}
                            className={`flex flex-col items-center rounded-md border p-1 transition cursor-pointer ${
                              editIconDraft === ic.url
                                ? "border-sky-500 bg-sky-500/15"
                                : "border-transparent bg-white hover:border-zinc-300 dark:bg-zinc-900"
                            }`}
                          >
                            <img
                              src={ic.url}
                              alt={ic.name}
                              loading="lazy"
                              className="h-6 w-6 object-contain"
                            />
                            <span className="mt-0.5 w-full truncate text-center text-[7.5px] opacity-65">
                              {ic.name}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold opacity-75 hover:opacity-100 dark:border-zinc-700 cursor-pointer"
                    >
                      Annulla
                    </button>
                    <button
                      type="button"
                      onClick={() => saveEditor(station.id)}
                      style={{ backgroundColor: "var(--wdi-accent)" }}
                      className="rounded-lg px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Salva
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
