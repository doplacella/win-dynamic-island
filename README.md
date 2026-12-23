# Win Dynamic Island (Tauri v2 + Rust + Win32)

Barra superiore stile **Dynamic Island / Notch** integrata nella cornice alta del monitor per Windows 10/11, realizzata con backend **Rust / Win32 / WinRT** e frontend **React 19 + TypeScript + Tailwind CSS**.

## Caratteristiche principali

- **Linguetta fluida a larghezza adattiva e overflow `⋯`:** da chiusa occupa solo lo spazio reale delle icone e si espande orizzontalmente/verticalmente solo all'apertura del pannello; supporta cassetto overflow `⋯` e visibilità contestuale per *Riunioni & Privacy*.
- **Ultra-compatta con rotella mouse, tasto destro rapido e sezione Pillole dedicata:** scorri la rotellina verso l'alto sulla riga icone per ridurre e verso il basso sulla pillola per riaprire; il tasto destro esegue azioni rapide contestuali sulle icone (senza aprire le Impostazioni); in *Impostazioni → Pillole Ultra-compatta* configuri i **LED Privacy centrati** (con le altre pillole attive bilanciate simmetricamente a sinistra e a destra), Media (solo titolo/radio, senza karaoke), Pomodoro, Meteo, **Mail non lette Gmail** (richiede *Gmail API* nel progetto Google Cloud), più i toggle opzionali per **WhatsApp**, **Prossimo evento Calendar** e **Batteria**.
- **Riordinamento rapido nella barra:** trascina le icone orizzontalmente lungo la barra per personalizzarne l'ordine e salva automaticamente la disposizione.
- **Acrylic reale dietro la notch curva, GPU Step 3 & Vibrancy nativa:** sfocatura desktop in tempo reale tramite **DirectComposition (`HostBackdropBrush` + `GaussianBlur` GPU via `CompositionEffectBrush` + `CompositionGeometricClip` antialiasata) su finestra adattata esattamente alla notch con `WS_EX_NOREDIRECTIONBITMAP` e frame DWM disabilitato** (con fallback automatico SVG/CSS), sfondi **Meteo WebGL2 + particelle Canvas 2D**, **spettro audio `SpectrumCanvas` (Canvas 2D)** con *peak-hold* e riflesso (0% CPU in silenzio), **copertina sfocata dinamica** a tutta card nel Player e Karaoke, **morphing liquido SVG** con onde caustiche, accento uniforme `--wdi-accent` con contrasto adattivo `--wdi-accent-on-solid` esteso a tutti i pannelli, widget, 5 tile *Strumenti File*, icone barra in hover e `SpectrumCanvas` (mantenendo distinti i colori semantici di stato e le Impostazioni neutre), profilo **S-Curve continua (`Bézier cubica`, `src/utils/notchGeometry.ts`)** condiviso tra barra extra-compatta (`26px`), barra normale (`36px`) e pannelli espansi (con angoli inferiori squircle G2 da `28px` sui pannelli espansi e bordo scuro attenuato sfumato verso il margine alto), 7 finiture di superficie senza linee al bordo superiore (incluso il nuovo tema opzionale **Vetro Liquido / `liquid-glass`** con bordi prismatici Fresnel, riflesso menisco, luce radente al cursore, caustiche `feDisplacementMap` e capsule di vetro spesso sulle card interne), controllo **Ombra Barra** (`0%–100%`, morbidezza `2–36 px` e 4 preset), **Zoom nativo della barra** (`75%–150%` via WebView2 `set_zoom`, con finestra e maschera Acrylic scalate automaticamente e Impostazioni sempre al `100%`), icone duotone `1.75px`, controlli *Glass*, finestra **Impostazioni solida allineata al tema del dispositivo** (evita artefatti di sfondo all'apertura) e morph fluido con rotella mouse.
- **HUD di sistema & resilienza:** pillola flottante esterna centrata a **`10 px` sotto il bordo inferiore** della barra e dei pannelli espansi (**escluso Volume**), attiva anche in **modalità Ultra-compatta** (polling leggero master/mute/dispositivo senza cattura spettro FFT) su variazioni di **volume, mute, luminosità, uscita audio/cuffie, batteria Bluetooth (connessione / `<= 20%`), alimentatore e Bloc Maiusc (`system:caps-lock`)**, isolamento errori React con **`PanelErrorBoundary`**, anelli `:focus-visible` e rispetto di `prefers-reduced-motion`.
- **Finestra Impostazioni, accesso Google unificato e About (`⚙`):** pannello nativo con un unico pulsante globale per l'accesso Google sotto il nome dell'app (con foto profilo quando connesso, diagnostica sempre visibile di progetto e sorgente Client ID e reset automatico del token al cambio progetto), gestione monitor, scorciatoie globali personalizzabili, backup JSON, configurazione dei 15 moduli e sezione **About & Guida**.

## Widget inclusi (15 moduli)

1. **Dashboard (Panoramica Bento):** griglia 3×2 borderless con selettore profilo contesto (**Lavoro / Personale**), prossime riunioni, To-Do spuntabili, meteo compatto + barra **Day Progress** con fasce orarie configurabili, anteprima messaggi con chiusura rapida, **Launcher** contestuale (`Widget | App`: 5 scorciatoie widget o fino a **5 app/cartelle/URL personalizzati**) + 4 toggle rapidi (*Non disturbare*, *Mic*, *Wi-Fi*, *Bluetooth*) e mini **Pomodoro**.
2. **Ricerca Spotlight (`Alt + Space`):** ricerca unificata con prefissi (`note:`, `appunti:`, `file:`, `cal:`, `calc:`), calcolatrice sicura e convertitore unità inline.
3. **Media Player:** architettura modulare (`plugins/media/`) su pannello omogeneo `620px` ad **altezza fissa (`216px`)** con indicatori inferiori **pill-and-dot** (**Player | Web Radio**, commutabili con **clic o rotellina del mouse**); vista **Player** (copertina/icona stazione hero `64px`, controlli `48/56/48px`, timeline piatta o barra **LIVE**) che mostra automaticamente sia i brani SMTC sia la **Web Radio attiva** (con **Stop**, **Prev/Next stazione** e **Karaoke live**); vista **Web Radio** snellita a griglia tile `3×N` (accensione/spegnimento diretto cliccando la tile, senza controlli ridondanti, slider volume, ricarica liste o ingranaggio), motore **waterfall failover `proxy-first`** (**proxy audio loopback locale `127.0.0.1`, HTTP/1.1 chunked + `TCP_NODELAY`** come percorso primario per evitare *Tracking Prevention* di WebView2, fallback diretto HTTPS se il proxy fallisce; pipeline `audio/mpeg` **MSE (`MediaSource` `sequence`) → Web Audio API (`decodeAudioData` su frame MPEG allineati) → `<audio>`** tramite `fetch()` sul proxy locale, watchdog `10 s` proxy, `6 s` diretto, `15 s` HLS, `5 s` post-`canplay`), **auto-reconnect trasparente** (`ended` / `stalled` / `waiting > 10 s`, retry `hls.startLoad()` su `NETWORK_ERROR` e fino a 2 riconnessioni upstream nel proxy), **rotazione pulita dell'istanza `Audio` collegata al DOM/HLS**, mirror di riserva statici (`fallbackUrls`) e **accodamento parallelo in background da Radio-Browser con priorità `https://` e fallback `http://` via proxy locale** (senza sovrascrivere gli URL già configurati), completo di bypass CORS, retry senza `Icy-MetaData`, **fallback nativo `curl.exe` (`System32`, Schannel + `--http0.9` per `ICY 200 OK`)**, `<meta name="referrer" content="no-referrer">`, **sniffing magic-bytes MIME** (`ADTS AAC` / `MP3` / `OggS` / `fLaC`) e rewriting HLS `.m3u8` / `#EXTM3U` **cache locale Radio-Browser (TTL `48h`) con pre-caricamento silenzioso degli URL vuoti e protezione degli URL manuali**, esplorazione/ricerca catalogo live e gestione dedicata in **Impostazioni → Web Radio**.
4. **Controlli Volume:** volume master, spettro audio WASAPI loopback on-demand, cambio dispositivo di uscita e mixer per singola app.
5. **Riunioni & Privacy:** indicatori hardware live di microfono e fotocamera, **Specchio webcam rapido pre-call** (on-demand, altezza adattiva al sensore `4:3`–`16:9` fino a `248–268 px` con richiesta `1280×720` ideale), mute universale del microfono e avvio rapido di Zoom, Google Meet e Microsoft Teams.
6. **Google Calendar & Icona Gmail:** pannello borderless minimale con header compatto (`Calendario`, pillola `Oggi`, mese/anno e icone `+`, `↻`, vista Mese/Settimana, ricerca `🔍`), cambio mese/settimana con **rotella del mouse e transizione animata morbida**, rail verticale 3 mesi, giorno selezionato in cerchio pieno con pallino eventi sottostante, agenda pulita con orari impilati a sinistra e campo **`location` (luogo/sala)** integrato (senza badge email sull'icona Calendar), supporto ai **calendari secondari (`calendarList`)** con colori, spostamento tra calendari in modifica e promemoria (`2/5/10/15 min`). Le email Gmail non lette sono spostate nell'**icona busta accanto all'ingranaggio Impostazioni** nella barra standard e nella pillola neutra in modalità Ultra-compatta.
7. **File Recenti & Drive:** filtro di ricerca unificato locali + Drive, invio rapido `+` alla mensola e Drive condivisi selezionabili.
8. **Appunti & Area di Appoggio (`Ctrl + Shift + V`):** pannello borderless minimale con divisore verticale tra *Cronologia Appunti* via listener nativo Win32 `AddClipboardFormatListener` (filtri `Tutti`/`Testo`/`Link`/`Img`/`OTP-Key`, **mascheramento automatico di OTP, chiavi API, token, password e carte Luhn** con sblocco occhio e **auto-rimozione opzionale a tempo `2/5/15 min`**, testi + immagini `CF_DIB` con miniature JPEG, file PNG originali su disco, `→Note` e `→Mensola`) a sinistra e *Area di Appoggio File* (copia batch, `.zip`, **condivisione Wi-Fi / QR locale Telefono ↔ PC** con token temporaneo e scadenza `5/10/30 min`, svuotamento alla chiusura opzionale e `Strumenti →`) a destra.
9. **Strumenti File:** griglia simmetrica **3×2** con *Ridimensiona & Comprimi*, *Converti Formato* (`JPG`/`PNG`/`WebP`/`BMP`), *Immagini → PDF*, *PDF Rapido*, *Rinomina in blocco* e **Archivi ZIP** (comprimi ed estrai in sottocartella dedicata con `tar.exe` nativo), **barra di avanzamento live** (`filetools:progress`), **drag-out nativo OLE Win32 (`SHDoDragDrop`)** verso Esplora Risorse/Desktop (anche da *Area di Appoggio*) e invio rapido **`→ Mensola`**.
10. **Contatti (Google Contacts + WhatsApp):** pannello borderless minimale con divisore verticale e griglia (fino a **10.000 contatti**) a icone dei preferiti Google Contacts senza icona d'intestazione (tile sempre ***Cognome Nome*** su due righe, rubrica/ricerca commutabile tra *Cognome Nome* e *Nome Cognome*, aggiunta/rimozione, riordino tramite trascinamento e azioni rapide WhatsApp/Email/Tel) a sinistra e notifiche Windows di WhatsApp Desktop/Web a destra.
11. **Screenshot (`Alt + Shift + S`):** pannello borderless minimale con watcher nativo Win32 `ReadDirectoryChangesW` (0% CPU in attesa), galleria Cover-Flow 3D ampliata e nitida (miniature **640×400 `Lanczos3` JPEG 90** senza velature né contatore superiore, `←`/`→`/`Canc`), Copia/Apri/**`OCR` offline (`Windows.Media.Ocr`)**/Elimina (`X` accanto ad *Apri* con conferma) a sinistra e tile rapidi a destra.
12. **Focus — Note & Timer (`Alt + N`):** pannello borderless minimale con divisore verticale tra *Note Rapide / To-Do* (tag `Lavoro`/`Personale`/`Urgente`, filtro e copia lista) a sinistra e *Timer Pomodoro* persistente giornalmente collegato al primo To-Do attivo a destra.
13. **Meteo Locale:** pannello **full-bleed** (`WeatherShaderCanvas`) con pulsanti **7 giorni** e **Aggiorna** a sinistra accanto all'indicatore fase, **Alba/Tramonto** potenziati con icone orizzonte e **arco solare ampliato con alone**, probabilità precipitazioni e **striscia oraria a 12 ore** da Open-Meteo (`hourly`), vista estesa a 7 giorni con barra termica relativa, fino a 3 città preferite selezionabili al volo e *Set Icone Condizioni Meteo* (**5 stili:** *Lineari*, *Meteocons*, *Pieni (Flat)*, *Bicolore* e *Minimal Bold*); aggiornamento ogni **60 min** con priorità ai **Servizi di localizzazione Windows** (`Geolocator`) e fallback IP multi-provider con consenso (`ipwho.is`, `ipapi.co`, `get.geojs.io`).
14. **Azioni Rapide & Connettività:** toggle nativi **Bluetooth, Wi-Fi e Modalità Aereo (radio WinRT con memoria persistente dello stato radio)**, svuotamento Cestino, blocco sessione, spegnimento schermo, sospensione, riavvio, **Terminale** (`wt.exe` con fallback `powershell.exe`) e collegamenti rapidi a Audio/Focus (`ms-settings:quiethours`).
15. **Sistema & Telemetria:** pannello unificato borderless a 3 schede con griglia panoramica 3×2 live in *Salute PC* (*CPU*, *Memoria*, *Disco*, *Rete*, *Latenza*, *Batteria*), *Rete Live* e *Batteria & Luminosità* (con gamma software multi-monitor via `CreateDCW` + persistenza e **batteria periferiche Bluetooth via PnP**) con sparkline e polling adattivo.

## Compilazione

### Requisiti
- Node.js 22+
- Rust toolchain (`stable`) + Visual Studio C++ Build Tools (Windows)

### Comandi locali
```bash
npm install
npm run typecheck     # Controllo tipi TypeScript (tsc --noEmit)
npm test              # Test unitari frontend (node:test, zero dipendenze)
npm run tauri dev     # Sviluppo
npm run tauri build   # Build eseguibile e installer Windows
```

### Controlli backend Rust & CI
```bash
cargo test --manifest-path src-tauri/Cargo.toml --lib
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets
```

Il workflow `.github/workflows/build-windows.yml` esegue `typecheck`, test unitari frontend (`tests/`, 69 test) e Rust (`#[cfg(test)]`, 76 test), controllo di formattazione `cargo fmt --check` (advisory), analisi `clippy --all-targets -- -D warnings` (bloccante) e build release Windows su push e pull request verso `main`.

### Lockfile e build riproducibili (`npm ci` + `cargo --locked`)
Quando `package-lock.json` e `src-tauri/Cargo.lock` sono committati nel repository, il workflow abilita automaticamente `npm ci`, `cargo fetch --locked`, `cargo test --locked` e `cargo clippy --locked`. Se mancano, emette un avviso, esegue il fallback e carica l'artifact **`win-dynamic-island-lockfiles`** con i file generati su `windows-latest`.

Per generarli subito in locale su Windows (PowerShell; lo script gestisce in automatico anche `allow-remote = "none"` di npm 12+ usando `--allow-remote=all` solo per quel comando e verifica che tutti gli URL risolti puntino a `https://registry.npmjs.org/`):
```powershell
pwsh -ExecutionPolicy Bypass -File scripts/generate-lockfiles.ps1
git add package-lock.json src-tauri/Cargo.lock
git commit -m "chore(ci): commit lockfiles for reproducible builds"
```

### Architettura modulare principale
- **`src/utils/notchGeometry.ts`:** generatore puro della silhouette **S-Curve continua** condiviso tra barra principale, pillola extra-compatta, anteprima Impostazioni e specchiato in `src-tauri/src/acrylic.rs`.
- **`src/components/island/`:** sotto-componenti estratti da `DynamicIsland.tsx` (`constants.ts`, `NotchBackdropSvg.tsx`, `IslandOverflowDrawer.tsx`, `IslandExpandedPanel.tsx`, `UltraCompactPills.tsx`, `UltraCompactPill.tsx`).
- **`src-tauri/src/plugins/google/`:** modulo Google Workspace suddiviso per dominio (`mod.rs`, `models.rs`, `auth.rs`, `calendar.rs`, `contacts.rs`, `drive.rs`, `gmail.rs`).
- **`src-tauri/src/plugins/filetools/`:** modulo *Strumenti File* suddiviso per dominio (`mod.rs`, `models.rs`, `helpers.rs`, `images.rs`, `rename.rs`, `pdf.rs`, `archive.rs`).
- **`src/components/settings/appearance/`:** sotto-componenti estratti da `AppearanceSettingsSection.tsx` (`constants.ts`, `AppearanceLivePreview`, `AppearanceThemeTab`, `AppearanceSurfaceTab`, `AppearanceEffectsTab`, `AppearanceMotionTab`).
- **`src/components/settings/RadioSettingsSection.tsx`:** linguetta dedicata *Web Radio* nella barra laterale delle Impostazioni (`WebRadioSettingsCard`).
- **`src/components/settings/utilities/`:** sezioni estratte da `UtilitiesSystemSettings.tsx` (`Screenshot`, `ClipboardDropShelf`, `Focus`, `Weather`, `Contacts`, `Spotlight`, `QuickActions`).
- **`src/utils/qrCodeCore.ts`:** generatore puro QR Code Model 2 (ISO/IEC 18004, ECC M, Versioni 1–6) e path SVG singolo a zero dipendenze (`tests/qrCode.test.mjs`).
- **`src-tauri/src/plugins/lan_share.rs`:** server HTTP LAN temporaneo su porta effimera per trasferimento file Telefono ↔ PC via QR con token random nel percorso, auto-scadenza, limite 250 MB e sanitizzazione nomi Windows.
- **`src/utils/clipboardCore.ts`:** logica pura di rilevamento/mascheramento elementi sensibili negli Appunti (OTP, chiavi API, token JWT/Bearer, password, carte Luhn) e filtri rapidi (`tests/clipboard.test.mjs`).
- **`src/components/ui/PanelErrorBoundary.tsx`:** isolamento errori React per pannello e finestra Impostazioni.
- **`src/utils/dashboardCore.ts`:** logica pura della Dashboard bento (`computeDayProgress`, `normalizeDashboardPrefs`, selezione riunioni/To-Do/messaggi, timer Pomodoro e scorciatoie Launcher per profilo).
- **`src/utils/preferencesCore.ts` + `src/utils/preferences.ts`:** costanti predefinite, chiavi di storage, migrazione ID legacy e merge sicuro JSON separati da `localStorage` ed eventi Tauri.
- **`src/utils/webRadioCore.ts` + `src/utils/webRadio.ts`:** logica pura Web Radio (preset, merge preferenze, normalizzazione e matching icone TVITALIA) separata da `localStorage` ed emissione eventi Tauri.

## Autore & Repository

- **Autore:** Domenico Placella
- **Repository GitHub:** [https://github.com/doplacella/win-dynamic-island](https://github.com/doplacella/win-dynamic-island)
