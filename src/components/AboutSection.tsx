import React, { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";

const AUTHOR_STORAGE_KEY = "wdi_about_author_meta_v1";

interface AuthorInfo {
  name: string;
  role: string;
  contact: string;
  repository: string;
  license: string;
}

const DEFAULT_AUTHOR_INFO: AuthorInfo = {
  name: "Domenico Placella",
  role: "Autore & Sviluppatore · Win Dynamic Island",
  contact: "github.com/doplacella",
  repository: "https://github.com/doplacella/win-dynamic-island",
  license: "MIT / Uso personale e produttività",
};

interface AboutSectionProps {
  onNavigateSection: (section: string) => void;
  onOpenExternalUrl: (url: string) => void;
}

export const AboutSection: React.FC<AboutSectionProps> = ({
  onNavigateSection,
  onOpenExternalUrl,
}) => {
  const [appVersion, setAppVersion] = useState<string>("0.77.2");

  const [authorInfo, setAuthorInfo] = useState<AuthorInfo>(() => {
    try {
      const raw = localStorage.getItem(AUTHOR_STORAGE_KEY);
      if (raw) {
        return { ...DEFAULT_AUTHOR_INFO, ...JSON.parse(raw) };
      }
    } catch {
      // Fallback
    }
    return DEFAULT_AUTHOR_INFO;
  });
  const [editingAuthor, setEditingAuthor] = useState<boolean>(false);
  const [authorDraft, setAuthorDraft] = useState<AuthorInfo>(authorInfo);

  useEffect(() => {
    getVersion()
      .then((v) => {
        if (v && v.trim()) setAppVersion(v.trim());
      })
      .catch(() => {});
  }, []);

  const handleSaveAuthor = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: AuthorInfo = {
      name: authorDraft.name.trim() || DEFAULT_AUTHOR_INFO.name,
      role: authorDraft.role.trim() || DEFAULT_AUTHOR_INFO.role,
      contact: authorDraft.contact.trim() || DEFAULT_AUTHOR_INFO.contact,
      repository: authorDraft.repository.trim() || DEFAULT_AUTHOR_INFO.repository,
      license: authorDraft.license.trim() || DEFAULT_AUTHOR_INFO.license,
    };
    setAuthorInfo(cleaned);
    setAuthorDraft(cleaned);
    try {
      localStorage.setItem(AUTHOR_STORAGE_KEY, JSON.stringify(cleaned));
    } catch {
      // Ignore storage errors
    }
    setEditingAuthor(false);
  };

  return (
    <div className="w-full space-y-5 pb-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold">About</h1>
          <p className="text-xs opacity-65">
            Informazioni sulla versione, specifiche tecniche e crediti dell'autore.
          </p>
        </div>
        <span
          style={{
            backgroundColor: "var(--wdi-accent-soft)",
            color: "var(--wdi-accent)",
          }}
          className="shrink-0 rounded-full px-3 py-1 text-xs font-extrabold tabular-nums"
        >
          v{appVersion}
        </span>
      </div>


      {/* Card Identità Applicazione, Versione & Autore */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              style={{
                backgroundColor: "var(--wdi-accent-soft)",
                color: "var(--wdi-accent)",
              }}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-current/20 shadow-xs"
            >
              <svg
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <rect x="3" y="4" width="18" height="6" rx="3" />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M7 15h10M9 19h6"
                />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold tracking-tight">
                  Win Dynamic Island
                </h2>
                <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  Release {appVersion}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] opacity-70">
                Barra di produttività fluttuante per Windows 10/11 con 15 moduli integrati (inclusa Dashboard bento) e controllo hardware nativo.
              </p>
            </div>
          </div>
        </div>

        {/* Specifiche tecniche */}
        <div className="grid grid-cols-1 gap-2 border-t border-zinc-200 pt-3 text-center sm:grid-cols-3 dark:border-zinc-800">
          <div className="rounded-xl bg-zinc-50 px-2.5 py-2 dark:bg-zinc-950/70">
            <div className="text-[10px] font-bold uppercase tracking-wider opacity-55">
              Core & Runtime
            </div>
            <div className="mt-0.5 text-xs font-bold">Tauri v2 · Rust</div>
          </div>
          <div className="rounded-xl bg-zinc-50 px-2.5 py-2 dark:bg-zinc-950/70">
            <div className="text-[10px] font-bold uppercase tracking-wider opacity-55">
              Interfaccia
            </div>
            <div className="mt-0.5 text-xs font-bold">React 19 · Tailwind</div>
          </div>
          <div className="rounded-xl bg-zinc-50 px-2.5 py-2 dark:bg-zinc-950/70">
            <div className="text-[10px] font-bold uppercase tracking-wider opacity-55">
              Piattaforma
            </div>
            <div className="mt-0.5 text-xs font-bold">Windows 10 / 11</div>
          </div>
        </div>

        {/* Informazioni Autore */}
        <div className="border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="text-xs font-bold uppercase tracking-wider opacity-75">
              Informazioni Autore
            </div>
            <button
              type="button"
              onClick={() => {
                setAuthorDraft(authorInfo);
                setEditingAuthor((v) => !v);
              }}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold opacity-80 transition hover:bg-zinc-100 hover:opacity-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
            >
              {editingAuthor ? "Annulla" : "Personalizza dati autore"}
            </button>
          </div>

          {editingAuthor ? (
            <form
              onSubmit={handleSaveAuthor}
              className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[10.5px] font-semibold opacity-70">
                    Nome Autore / Team
                  </label>
                  <input
                    type="text"
                    value={authorDraft.name}
                    onChange={(e) =>
                      setAuthorDraft((d) => ({ ...d, name: e.target.value }))
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10.5px] font-semibold opacity-70">
                    Ruolo / Qualifica
                  </label>
                  <input
                    type="text"
                    value={authorDraft.role}
                    onChange={(e) =>
                      setAuthorDraft((d) => ({ ...d, role: e.target.value }))
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10.5px] font-semibold opacity-70">
                    Contatto / Handle
                  </label>
                  <input
                    type="text"
                    value={authorDraft.contact}
                    onChange={(e) =>
                      setAuthorDraft((d) => ({ ...d, contact: e.target.value }))
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10.5px] font-semibold opacity-70">
                    URL Repository / Sito
                  </label>
                  <input
                    type="text"
                    value={authorDraft.repository}
                    onChange={(e) =>
                      setAuthorDraft((d) => ({
                        ...d,
                        repository: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-900"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  style={{ backgroundColor: "var(--wdi-accent)" }}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:opacity-90 cursor-pointer"
                >
                  Salva informazioni
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="space-y-0.5">
                <div className="text-xs font-bold">{authorInfo.name}</div>
                <div className="text-[11px] opacity-65">{authorInfo.role}</div>
                <div className="text-[10.5px] opacity-55">
                  {authorInfo.contact} · {authorInfo.license}
                </div>
              </div>

              {authorInfo.repository.startsWith("http") && (
                <button
                  type="button"
                  onClick={() => onOpenExternalUrl(authorInfo.repository)}
                  style={{
                    backgroundColor: "var(--wdi-accent-soft)",
                    color: "var(--wdi-accent)",
                  }}
                  className="rounded-xl px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 cursor-pointer"
                >
                  Apri Repository
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
            Cerchi istruzioni o scorciatoie?
          </h2>
          <p className="text-[11px] opacity-60">
            Il manuale interattivo e l'elenco completo dei tasti rapidi sono nella sezione Guida.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateSection("guide")}
          className="wdi-accent-chip wdi-accent-chip-hover shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
        >
          Apri Guida →
        </button>
      </section>
    </div>
  );
};
