# Win Dynamic Island

Una **Dynamic Island** fluida, altamente personalizzabile e ricca di funzionalità per **Windows 10 e Windows 11**, sviluppata con **Tauri v2**, **Rust**, **React** e **Motion**.

Ancorata elegantemente al bordo superiore dello schermo, trasforma uno spazio inutilizzato in un hub interattivo per controllare la musica, gestire Google Workspace, monitorare l'hardware, raccogliere file al volo e lanciare azioni rapide senza interrompere il flusso di lavoro.

---

## Caratteristiche Principali

### Design & Esperienza Utente
- **Larghezza Fissa & Zero Artefatti:** la barra calcola dinamicamente la propria larghezza in base al widget attivo più ampio, eliminando ogni ridimensionamento orizzontale o sfarfallio durante l'apertura e il cambio di scheda.
- **Riordinamento Drag & Drop:** sposta le icone direttamente sulla barra principale tramite trascinamento (con soglia anti-clic accidentale) oppure dalla finestra Impostazioni.
- **Indicatori Compatti a Riposo:** mostra copertina e titolo del brano in riproduzione, countdown del Timer Pomodoro attivo e condizioni meteo/temperatura direttamente nella barra chiusa.
- **Modalità Ultra-compatta:** comprime la barra in una pillola minimale a consumo zero di risorse in background, richiamabile manualmente o all'avvio.
- **Temi & Fisica delle Animazioni:** supporto per tema Chiaro, Scuro o sincronizzato con Windows, controllo trasparenza e 5 profili di animazione selezionabili.
- **System Tray & Auto-Hide:** icona nativa nell'area di notifica di Windows e nascondimento automatico quando un'applicazione è a schermo intero.

### Ecosistema di 15 Widget Integrati

#### Multimedia & Audio
- **Media Control (SMTC):** controllo riproduzione universale (Spotify, YouTube, browser, player locali), barra di avanzamento e **testi sincronizzati Karaoke** in tempo reale.
- **Controlli Volume & Mixer:** slider volume master, commutazione rapida tra dispositivi di uscita (cuffie, speaker, HDMI, Bluetooth), **mixer indipendente per singola applicazione** ed equalizzatore grafico WASAPI Loopback a 16 bande.

#### Produttività & Cloud
- **Google Calendar:** vista mensile e settimanale, dettagli riunioni, link diretti a Google Meet e **creazione rapida di nuovi eventi** direttamente dalla linguetta.
- **File Recenti & Google Drive:** accesso unificato agli ultimi file locali di Windows e ai documenti di *Il mio Drive* e **Drive condivisi** (con selezione puntuale dei singoli Drive e indicazione dell'autore dell'ultima modifica).
- **Area di Appoggio File (Drop Shelf):** mensola stile *Dropover* per parcheggiare file trascinati da Esplora Risorse, copiarli in blocco negli appunti (`Ctrl+V`) o comprimerli istantaneamente in un archivio `.zip`.
- **Notifiche WhatsApp:** lettura in tempo reale delle notifiche di WhatsApp Desktop/Web con *Live Activities*, modalità privacy e apertura diretta della chat.
- **Note Rapide / To-Do:** blocco note e lista attività persistente sempre a portata di mano.
- **Timer Pomodoro:** gestione sessioni di concentrazione e pause con avvisi automatici.

#### Utilità & Ricerca
- **Ricerca Unificata (Spotlight):** barra di ricerca istantanea (`Alt + Space`) che interroga contemporaneamente Appunti, Note, File Recenti, Google Drive, Calendar, WhatsApp, Drop Shelf e comandi di sistema.
- **Screenshot:** cattura rapida dello schermo o di porzioni con galleria 3D integrata.
- **Cronologia Appunti:** storico degli elementi copiati con incolla rapido.

#### Sistema & Ambiente
- **Meteo Locale:** previsioni dettagliate con arco solare Alba/Tramonto e sfondi dinamici.
- **Rete & Velocità Live:** monitoraggio in tempo reale di download, upload, ping e indirizzo IP locale.
- **Batteria & Luminosità:** stato energetico e controllo luminosità dello schermo tramite WMI, DDC/CI e fallback GDI universale.
- **Monitoraggio CPU/RAM & Dischi:** grafici live di carico CPU/RAM, spazio utilizzato/residuo su **tutte le unità collegate** e lista dei **Top 3 processi** con terminazione rapida.
- **Azioni Rapide & Connettività:** toggle Bluetooth nativo, spegnimento display, blocco PC, svuotamento Cestino e gestione alimentazione.

---

## Scorciatoie da Tastiera Predefinite

Tutte le scorciatoie globali sono personalizzabili nella sezione **Impostazioni → Automazioni & Scorciatoie**:

| Combinazione | Azione |
| :--- | :--- |
| `Alt + Space` | Apri ricerca unificata **Spotlight** |
| `Alt + V` | Apri **Cronologia Appunti** |
| `Alt + N` | Apri **Note Rapide / To-Do** |
| `Alt + Shift + S` | Cattura **Screenshot** |
| `Alt + I` | Attiva/Disattiva **Modalità Ultra-compatta** |

---

## Stack Tecnologico

- **Frontend:** React 18, TypeScript, Tailwind CSS, Motion (Framer Motion), Lucide Icons
- **Backend & Native APIs:** Rust, Tauri v2, crate `windows` v0.58 (Win32, COM, WinRT, WASAPI, SMTC, GDI, DDC/CI)
- **Integrazioni Cloud:** Google OAuth 2.0 (Desktop flow locale), Google Calendar API v3, Google Drive API v3

---

## Requisiti e Sviluppo Locale

### Prerequisiti
- **Windows 10** (build 1903+) o **Windows 11**
- **Node.js** (v18 o superiore)
- **Rust Toolchain** (`rustup`, `cargo`, MSVC Build Tools)
- **Microsoft Edge WebView2** (preinstallato su Windows 11)

### Avvio in modalità sviluppo
```bash
# 1. Installa le dipendenze frontend
npm install

# 2. Avvia l'applicazione Tauri (compila Rust e apre la finestra)
npm run tauri dev
```

### Compilazione pacchetto di rilascio (`.exe` / `.msi`)
```bash
npm run tauri build
```
Gli installer generati saranno disponibili in `src-tauri/target/release/bundle/`.

---

## Configurazione Google Workspace (Opzionale)

Per abilitare la sincronizzazione con **Google Calendar** e **Google Drive**:
1. Crea un progetto nella [Google Cloud Console](https://console.cloud.google.com/).
2. Abilita le API **Google Calendar API** e **Google Drive API**.
3. Crea delle credenziali **ID client OAuth 2.0** di tipo *Applicazione desktop*.
4. Inserisci `Client ID` e `Client Secret` direttamente nel pannello **Impostazioni → Avvio, Risparmio & Backup → Account Google Workspace** (oppure nel file `.env` seguendo `.env.example`) e completa l'accesso dal browser.

---

## Struttura del Progetto

```text
win-dynamic-island/
├── .github/workflows/       # Pipeline CI/CD per build automatica su Windows
├── src/
│   ├── components/
│   │   ├── plugins/         # Componenti UI dei 15 widget
│   │   ├── DynamicIsland.tsx# Barra principale, drag-and-drop e animazioni
│   │   └── SettingsWindow.tsx# Finestra Impostazioni completa
│   ├── hooks/               # Hook React per comunicazione con il backend Rust
│   └── types/               # Definizioni TypeScript condivise
└── src-tauri/
    ├── capabilities/        # Permessi di sicurezza Tauri v2
    └── src/
        ├── plugins/         # Moduli nativi Rust (SMTC, Audio, Google, WhatsApp, ecc.)
        ├── hit_test.rs      # Gestione click-through e aree interattive della finestra
        ├── hotkeys.rs       # Registrazione scorciatoie globali Win32
        └── tray.rs          # Gestione icona e menu nella System Tray
```