import React, { useEffect, useMemo, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { HotkeyBindings, PluginId } from "../types/plugins";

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

interface GuideChapter {
  id: string;
  category: "Basi" | "Widget" | "Workspace & Cloud" | "Sistema";
  title: string;
  summary: string;
  steps: string[];
  targetSection?: string;
  targetLabel?: string;
}

const GUIDE_CHAPTERS: GuideChapter[] = [
  {
    id: "bar-gestures",
    category: "Basi",
    title: "Interazione con la barra superiore",
    summary:
      "Come aprire, bloccare e riordinare i widget direttamente dalla Dynamic Island.",
    steps: [
      "La barra si adatta dinamicamente al solo ingombro delle icone da chiusa; passa il cursore su un'icona per espandere il pannello (o apri ⋯ se attivi il limite icone).",
      "Fai clic sinistro su un'icona per bloccare aperta la scheda; fai di nuovo clic (oppure clicca fuori dalla barra) per chiuderla.",
      "Fai clic destro su un'icona per eseguire un'azione rapida contestuale (Volume → Muto, Media → Play/Pausa, Riunioni → Mute Mic, Focus → Avvia/Pausa timer, Screenshot → Cattura); fai clic destro sulla barra o sulla pillola per alternare la modalità Ultra-compatta. Le Impostazioni si aprono dall'icona ingranaggio ⚙.",
      "Trascina un'icona in orizzontale lungo la barra per cambiarne l'ordine; l'allineamento viene salvato automaticamente.",
      "Sulla icona Volume, usa la rotellina del mouse per alzare o abbassare subito il volume master di Windows.",
    ],
    targetSection: "bar",
    targetLabel: "Vai a Barra & Monitor",
  },
  {
    id: "ultra-compact",
    category: "Basi",
    title: "Modalità Ultra-compatta e risparmio risorse",
    summary:
      "Riduci la barra a una pillola minimale mettendo in pausa il rilevamento in background.",
    steps: [
      "Premi l'icona di riduzione nella parte destra della barra (oppure usa la scorciatoia globale o il menu della System Tray).",
      "Scorri la rotellina verso l'alto sulla riga icone (anche con un pannello aperto) per ridurre a Ultra-compatta con morph fluido, e verso il basso sulla pillola per riaprire la barra. Dalla sezione dedicata Pillole Ultra-compatta puoi scegliere quali indicatori mostrare (Privacy, Media/Karaoke, Pomodoro, Meteo, Mail non lette Gmail e opzionalmente WhatsApp, Prossimo evento Calendar e Batteria).",
      "Fai clic sulla pillola superiore per riattivare istantaneamente la barra completa.",
    ],
    targetSection: "system",
    targetLabel: "Configura Avvio & Risparmio",
  },
  {
    id: "spotlight-guide",
    category: "Widget",
    title: "Ricerca unificata Spotlight",
    summary:
      "Cerca file, appunti, note, eventi, messaggi e comandi rapidi da un'unica barra.",
    steps: [
      "Apri Spotlight con la scorciatoia globale (predefinita Alt + Space) oppure cliccando sulla lente nella barra.",
      "Digita per filtrare simultaneamente Appunti, Note, File, Drive, Calendar, WhatsApp e azioni di sistema. Supporta anche i prefissi note:, appunti:, file:, cal: e calc: (calcolatrice e convertitore unità inline).",
      "Usa le frecce Su/Giù e premi Invio per eseguire subito il risultato selezionato.",
    ],
    targetSection: "spotlight",
    targetLabel: "Apri scheda Spotlight",
  },
  {
    id: "media-volume",
    category: "Widget",
    title: "Media Control, Testi e Mixer Volume per App",
    summary:
      "Controlla la riproduzione multimediale, visualizza i testi sincronizzati e regola l'audio per singola applicazione.",
    steps: [
      "Media Control (SMTC) usa un pannello uniforme da 620px ad altezza fissa (216px) con indicatori inferiori pill-and-dot (Player | Radio, commutabili con clic o rotellina del mouse) e apertura automatica sulla sorgente appena avviata: nella vista Player trovi il lettore SMTC (copertina 64px, controlli 48/56/48px, timeline piatta) affiancabile al palco Karaoke sincronizzato; nella vista Radio trovi la griglia delle stazioni italiane (MP3/AAC/OGG/HLS) con failover waterfall (watchdog 8 s sul diretto, auto-reconnect su caduta/buffering bloccato, rotazione pulita dell'istanza audio, mirror statici e accodamento in background da Radio-Browser con priorità HTTPS e fallback HTTP via proxy locale): clicca una tile per avviare lo stream e clicca nuovamente la tile attiva per spegnerlo.",
      "In Impostazioni → Media Control scegli i lettori SMTC e le opzioni Karaoke; nella sezione dedicata Impostazioni → Radio gestisci stazioni, URL manuali protetti, esplorazione catalogo Radio-Browser (cache locale 48h con pre-caricamento silenzioso degli URL vuoti), ordine delle tile e icone TVITALIA.",
      "Controlli Volume offre lo spettro audio in tempo reale, il cambio rapido del dispositivo di uscita e lo slider indipendente per ogni applicazione con audio attivo.",
    ],
    targetSection: "volume",
    targetLabel: "Configura Audio & Volume",
  },
  {
    id: "meetings-privacy",
    category: "Widget",
    title: "Riunioni & Privacy (Microfono / Fotocamera)",
    summary:
      "Monitora l'uso hardware di microfono e webcam, silenzia il microfono al volo e avvia le call.",
    steps: [
      "Quando un'app attiva microfono o fotocamera, si accendono i LED di stato (arancione per microfono, verde per fotocamera) sull'icona nella barra principale e, se sei in modalità Ultra-compatta, nella pillola privacy mantenuta sempre al centro con le altre pillole attive divise simmetricamente a sinistra e a destra.",
      "Fai clic su qualsiasi pillola attiva in modalità Ultra-compatta per aprire subito il relativo pannello nella barra estesa (Shift+Clic sulla pillola Privacy silenzia il microfono al volo).",
      "Avvia con un clic Zoom, Microsoft Teams o una nuova riunione Google Meet, oppure entra direttamente nella prossima call in agenda.",
    ],
    targetSection: "meetings",
    targetLabel: "Apri Riunioni & Privacy",
  },
  {
    id: "google-workspace",
    category: "Workspace & Cloud",
    title: "Google Calendar & Drive Condivisi",
    summary:
      "Sincronizza appuntamenti, crea nuovi eventi con link Meet e consulta i file modificati su Drive.",
    steps: [
      "L'accesso a Google è centralizzato in un unico pulsante sotto il nome dell'app nelle Impostazioni ('Accedi a' + icona Google / 'Accesso eseguito' + foto profilo): il modale mostra sempre il numero di progetto e la sorgente del Client ID, e azzera automaticamente il token se cambia il progetto.",
      "In Google Calendar trovi un pannello borderless con rail verticale dei 3 mesi, navigazione fluida con rotella del mouse (cambia mese o settimana con transizione morbida), griglia mensile con cerchio pieno sul giorno selezionato e pallini sotto le date con eventi, agenda laterale con orari impilati a sinistra e visualizzazione/modifica del luogo o sala, pulsanti rapidi in alto (+ Nuovo, aggiorna, vista Mese/Settimana e ricerca 🔍), supporto ai calendari secondari (calendarList) con spostamento tra calendari in modifica (✎) e avviso Live Activity (2/5/10/15 min).",
      "Configurazione Gmail: per leggere il numero di email non lette (icona busta accanto alle Impostazioni nella barra standard e pillola neutra Ultra-compatta) abilita la Gmail API nel progetto Google Cloud già usato per Calendar, Drive e Contatti, quindi premi Ricollega dal pulsante Google in alto a sinistra spuntando il permesso di lettura Gmail.",
      "In File Recenti & Drive visualizzi sia i file locali di Windows sia i file recenti su Il mio Drive e nei Drive condivisi, con il nome dell'ultimo autore.",
      "In Impostazioni → File Recenti & Drive → Google Drive puoi scegliere puntualmente quali singoli Drive condivisi monitorare (richiede lo scope OAuth in sola lettura https://www.googleapis.com/auth/drive.readonly: dopo un aggiornamento premi Ricollega dal pulsante Google).",
    ],
    targetSection: "calendar",
    targetLabel: "Configura Google Workspace",
  },
  {
    id: "contacts-whatsapp",
    category: "Workspace & Cloud",
    title: "Widget Contatti (Google Contacts + WhatsApp)",
    summary:
      "Griglia a icone dei contatti preferiti Google con ricerca e ordinamento drag-and-drop a sinistra, notifiche WhatsApp a destra.",
    steps: [
      "Usa il pulsante globale Google in alto a sinistra nelle Impostazioni per accedere con il permesso Contatti (verifica che la 'Google People API' sia attiva nel progetto Google Cloud).",
      "Nella sezione sinistra trovi i contatti preferiti di Google in griglia (fino a 10.000 contatti con avviso se il limite viene raggiunto; i tile mostrano sempre Cognome Nome, mentre rubrica e ordinamento sono configurabili nelle Impostazioni): trascinali per cambiare ordine, cercane altri dalla barra superiore e premi ☆ per fissarli nella griglia.",
      "Fai clic su un contatto per aprire azioni rapide (WhatsApp, Email o Tel); la sezione destra mostra in tempo reale le notifiche WhatsApp ricevute su Windows.",
    ],
    targetSection: "whatsapp",
    targetLabel: "Configura Contatti",
  },
  {
    id: "dropshelf-capture",
    category: "Workspace & Cloud",
    title: "Appunti & Area di Appoggio e Screenshot",
    summary:
      "Incolla testi copiati a sinistra, parcheggia file trascinati a destra e gestisci gli screenshot in un colpo d'occhio.",
    steps: [
      "Appunti & Area di Appoggio unisce due sezioni simmetriche in un'unica icona (Ctrl + Shift + V): Cronologia Appunti a sinistra (listener nativo AddClipboardFormatListener, filtri Tutti/Testo/Link/Img/OTP-Key, mascheramento automatico di OTP/token/chiavi/password/carte con tasto mostra/nascondi, miniature CF_DIB, fissaggio, incolla rapido e →Mensola) e Area di Appoggio File a destra.",
      "Trascina file o cartelle verso il bordo superiore dello schermo per parcheggiarli automaticamente: poi copiali insieme ('Copia (N)'), comprimili in .zip sul Desktop, inviali a Strumenti File o condividili/ricevi dal telefono sulla stessa Wi-Fi tramite il pulsante QR (sessione locale temporanea con token).",
      "Screenshot divide il pannello in due sezioni simmetriche (tasti ←/→/Canc): Cover-Flow 3D con Copia, Apri, Testo OCR offline (Windows.Media.Ocr), → Mensola, → Strumenti ed Elimina a sinistra e tile rapidi a destra.",
    ],
    targetSection: "clipboard",
    targetLabel: "Apri Appunti & Area di Appoggio",
  },
  {
    id: "file-tools",
    category: "Workspace & Cloud",
    title: "Strumenti File & Ufficio",
    summary:
      "Griglia 3×2 con ridimensionamento/compressione immagini, conversione formato, immagini→PDF, PDF rapido (unisci/estrai), rinomina in blocco e Archivi ZIP (comprimi/estrai con tar.exe nativo).",
    steps: [
      "Apri il pannello Strumenti File dalla barra: scegli uno strumento tramite le tessere grandi oppure trascina direttamente i file sulla linguetta.",
      "Ogni file elaborato viene salvato nella cartella di origine (con suffisso automatico anti-sovrascrittura); se la cartella non è scrivibile o non è disponibile, l'app chiede dove salvare.",
      "Durante le elaborazioni è visibile la barra di avanzamento live; puoi trascinare fuori i file risultanti o quelli nell'Area di Appoggio direttamente verso Esplora Risorse e il Desktop (drag nativo OLE Win32), oppure usare '→ Mensola' e 'Strumenti →'.",
    ],
    targetSection: "filetools",
    targetLabel: "Configura Strumenti File",
  },
  {
    id: "quick-actions",
    category: "Sistema",
    title: "Azioni Rapide & Connettività",
    summary:
      "Toggle diretti per Wi-Fi, Bluetooth e Modalità Aereo con memoria persistente dello stato radio, Cestino ed energia.",
    steps: [
      "I tile Wi-Fi e Bluetooth controllano direttamente le radio di sistema Windows tramite WinRT, con stato sincronizzato in tempo reale anche nelle Impostazioni.",
      "La Modalità Aereo disattiva le radio wireless attive ricordando quali erano accese (salvate localmente in quickactions_radio_state.json), così disattivandola ripristina esattamente la configurazione precedente.",
      "Include inoltre svuotamento rapido del Cestino, spegnimento display, blocco PC, sospensione, riavvio, avvio rapido del Terminale (Windows Terminal con fallback PowerShell) e apertura diretta delle impostazioni Focus (Non disturbare).",
    ],
    targetSection: "quickactions",
    targetLabel: "Configura Azioni Rapide",
  },
  {
    id: "themes-backup",
    category: "Sistema",
    title: "Temi Visivi, Trasparenza Barra e Backup",
    summary:
      "Personalizza estetica, colore d'accento, fisica delle animazioni ed esporta le tue impostazioni.",
    steps: [
      "In Aspetto & Motion (organizzata in 4 sotto-linguette: Tema & Stile, Trasparenza & Ombra, Effetti GPU e Animazione, con anteprima live sempre visibile) puoi attivare la sfocatura Acrylic reale dietro la barra curva (DirectComposition HostBackdropBrush + GaussianBlur GPU + clip geometrica antialiasata), regolare intensità e morbidezza dell'ombra e lo Zoom nativo della barra (75%–150%, applicato solo alla barra con adattamento automatico a monitor e Acrylic), gestire gli effetti GPU di Step 3 (sfondi meteo WebGL2/Canvas 2D, spettro audio con peak-hold, copertina sfocata dinamica nel Player/Karaoke e morphing liquido SVG), scegliere un colore d'accento uniforme applicato a tutti i pannelli, widget, icone in hover e spettro audio (lasciando distinti gli indicatori semantici di stato, i LED privacy, il badge mail e i colori dei calendari Google), silhouette S-Curve continua con bordo sfumato verso l'alto su barra normale ed extra-compatta, 7 stili di superficie (incluso il tema opzionale Vetro Liquido con bordi prismatici Fresnel, riflesso menisco e capsule di vetro spesso sulle card) e trasparenza 0%–100% (con interruttore dedicato per il rinforzo automatico di tratto, alone e micro-capsule delle icone ad alta trasparenza). La finestra Impostazioni mantiene lo sfondo solido chiaro/scuro del dispositivo e applica in modo uniforme lo stesso colore d'accento della barra.",
      "Nel widget Meteo Locale trovi lo sfondo atmosferico full-bleed con alba/tramonto nell'intestazione, mini arco solare, striscia oraria delle prossime 12 ore (con probabilità pioggia) e il pulsante '7 giorni' per le previsioni settimanali con barra termica; nelle impostazioni puoi scegliere tra le Icone Lineari Attuali e il set colorato Meteocons.",
      "In Avvio, Risparmio & Backup puoi attivare l'avvio automatico con Windows, nascondere la barra nelle app a schermo intero ed esportare/importare l'intera configurazione in JSON.",
    ],
    targetSection: "appearance",
    targetLabel: "Personalizza Aspetto",
  },
];

interface AboutSectionProps {
  hotkeyBindings: HotkeyBindings;
  onNavigateSection: (section: string) => void;
  onOpenExternalUrl: (url: string) => void;
}

export const AboutSection: React.FC<AboutSectionProps> = ({
  hotkeyBindings,
  onNavigateSection,
  onOpenExternalUrl,
}) => {
  const [appVersion, setAppVersion] = useState<string>("0.77.2");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("Tutte");
  const [expandedGuideId, setExpandedGuideId] = useState<string>("bar-gestures");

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

  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GUIDE_CHAPTERS.filter((ch) => {
      if (selectedCategory !== "Tutte" && ch.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        ch.title.toLowerCase().includes(q) ||
        ch.summary.toLowerCase().includes(q) ||
        ch.steps.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, selectedCategory]);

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
    <div className="mx-auto max-w-xl space-y-5 pb-4">
      {/* Intestazione sezione */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold">About & Guida all'utilizzo</h1>
          <p className="text-xs opacity-65">
            Informazioni sulla versione, crediti dell'autore e manuale rapido di tutte le funzionalità.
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
        <div className="grid grid-cols-3 gap-2 border-t border-zinc-200 pt-3 text-center dark:border-zinc-800">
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

      {/* Card Riepilogo Scorciatoie Globali */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
              Scorciatoie Globali Attive
            </h2>
            <p className="text-[11px] opacity-60">
              Utilizzabili da qualsiasi applicazione su Windows.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection("automation")}
            style={{ color: "var(--wdi-accent)" }}
            className="text-[11px] font-semibold hover:underline cursor-pointer"
          >
            Modifica tasti
          </button>
        </div>

        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {[
            { label: "Ricerca rapida Spotlight", combo: hotkeyBindings.spotlight },
            { label: "Appunti & Area di Appoggio", combo: hotkeyBindings.clipboard },
            { label: "Note Rapide / To-Do", combo: hotkeyBindings.notes },
            { label: "Cattura Screenshot", combo: hotkeyBindings.screenshot },
            {
              label: "Modalità Ultra-compatta",
              combo: hotkeyBindings.ultraCompact,
            },
          ].map((hk) => (
            <div
              key={hk.label}
              className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950/60"
            >
              <span className="truncate font-medium opacity-80">{hk.label}</span>
              <kbd className="shrink-0 rounded-md border border-zinc-300 bg-white px-2 py-0.5 font-mono text-[10.5px] font-bold shadow-2xs dark:border-zinc-700 dark:bg-zinc-900">
                {hk.combo}
              </kbd>
            </div>
          ))}
        </div>
      </section>

      {/* Card Guida Interattiva all'utilizzo */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
              Guida all'utilizzo dell'App
            </h2>
            <p className="text-[11px] opacity-60">
              Consulta le istruzioni dettagliate per gesti, widget e integrazioni.
            </p>
          </div>
          <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-[10.5px] font-semibold dark:bg-white/10">
            {filteredChapters.length} argomenti
          </span>
        </div>

        {/* Barra di ricerca e filtro categorie */}
        <div className="space-y-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cerca nella guida (es. Google Meet, trascinamento, Drive, ZIP, volume)..."
            className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs outline-none transition wdi-accent-border-focus focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:focus:bg-zinc-900"
          />

          <div className="flex flex-wrap gap-1.5">
            {["Tutte", "Basi", "Widget", "Workspace & Cloud", "Sistema"].map(
              (cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    style={
                      active
                        ? { backgroundColor: "var(--wdi-accent)" }
                        : undefined
                    }
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? "text-white shadow-2xs"
                        : "border border-zinc-200 bg-zinc-50 opacity-80 hover:opacity-100 dark:border-zinc-800 dark:bg-zinc-950"
                    }`}
                  >
                    {cat}
                  </button>
                );
              }
            )}
          </div>
        </div>

        {/* Elenco capitoli guida */}
        {filteredChapters.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 p-4 text-center text-xs opacity-65 dark:border-zinc-700">
            Nessun argomento trovato per "{searchQuery}".
          </div>
        ) : (
          <div className="space-y-2">
            {filteredChapters.map((chapter) => {
              const isOpen =
                expandedGuideId === chapter.id || searchQuery.trim().length > 0;
              return (
                <div
                  key={chapter.id}
                  className="overflow-hidden rounded-xl border border-zinc-200/90 bg-zinc-50/60 dark:border-zinc-800 dark:bg-zinc-950/50"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedGuideId((prev) =>
                        prev === chapter.id ? "" : chapter.id
                      )
                    }
                    className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition hover:bg-black/3 dark:hover:bg-white/3 cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          style={{
                            backgroundColor: "var(--wdi-accent-soft)",
                            color: "var(--wdi-accent)",
                          }}
                          className="shrink-0 rounded px-1.5 py-0.2 text-[9px] font-bold uppercase"
                        >
                          {chapter.category}
                        </span>
                        <span className="truncate text-xs font-bold">
                          {chapter.title}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] opacity-65">
                        {chapter.summary}
                      </div>
                    </div>

                    <svg
                      className={`h-4 w-4 shrink-0 opacity-60 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M6 9l6 6 6-6"
                      />
                    </svg>
                  </button>

                  {isOpen && (
                    <div className="space-y-2.5 border-t border-zinc-200/80 bg-white/70 px-3.5 py-3 dark:border-zinc-800 dark:bg-zinc-900/60">
                      <ol className="list-decimal space-y-1.5 pl-4 text-[11.5px] leading-relaxed opacity-85">
                        {chapter.steps.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ol>

                      {chapter.targetSection && (
                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateSection(
                                chapter.targetSection as PluginId | string
                              )
                            }
                            style={{
                              backgroundColor: "var(--wdi-accent-soft)",
                              color: "var(--wdi-accent)",
                            }}
                            className="rounded-lg px-2.5 py-1 text-[11px] font-bold transition hover:opacity-85 cursor-pointer"
                          >
                            {chapter.targetLabel ?? "Apri sezione"} →
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
