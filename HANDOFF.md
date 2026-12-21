# Stato Progetto — Win Dynamic Island

*Ultimo aggiornamento: 21 dicembre 2026 (riferimento archivio `win-dynamic-island-v139.zip` + fix post-v139)*

## 1. Dati fissi, stack e regole di lavoro
- **Repository GitHub:** `doplacella/win-dynamic-island` (consegna modifiche via zip/patch).
- **Percorso locale Windows:** `C:\Users\doplacella\Desktop\app\Windows\win-dynamic-island`
- **Versione manifest corrente:** `0.77.2` (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src-tauri/src/http_client.rs`, `AboutSection.tsx`, `SettingsWindow.tsx`) — mantenuta invariata quando non si toccano dipendenze per non invalidare `package-lock.json` e `src-tauri/Cargo.lock`.
- **Identificativo app / AppData Windows:** `com.architect.dynamicisland` (`%APPDATA%\com.architect.dynamicisland\`: `google_client_config.json`, `google_oauth.json`, `google_contacts_cache.json`, `google_drive_filter.json`, `google_calendar_filter.json`).
- **Stack:** Tauri 2, Rust (edition 2021, `tokio`, `reqwest` 0.12 con `json`+`rustls-tls`, `rand` 0.8, `url` 2, `chrono` 0.4, `sha2` 0.10), React 19, TypeScript ~5.7.2, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), `motion` 12, `hls.js` 1.5.17.
- **Dimensioni canvas principale:** `960×560` logici (zoom nativo WebView2 `75%–150%`).
- **Moduli widget (15):** `dashboard`, `spotlight`, `media`, `volume`, `meetings`, `calendar`, `drive`, `clipboard`, `filetools`, `whatsapp`, `screenshot`, `notes`, `weather`, `quickactions`, `sysmon`.
- **Comandi Rust e test (a `v139`):** `140` comandi in `generate_handler!`, `38` `#[test]` Rust, `48` test unitari frontend (`tests/*.test.mjs`).
- **Convenzioni patch:**
  - Elencare sempre esplicitamente **file nuovi da aggiungere**, **file da sostituire** (`origine nello zip -> destinazione nel repo`), **file da eliminare** e **file non toccati**.
  - Non sovrascrivere `.git`, `.env`, `node_modules`, `src-tauri/target`, `package-lock.json`, `src-tauri/Cargo.lock` o modifiche locali in `.github/`.
  - Preferire patch delta rispetto all'ultima base locale e classi canoniche Tailwind v4.

## 2. Stato consolidato (già implementato)
- **`v134`–`v135` (Refactoring):**
  - Estratto `src/utils/preferencesCore.ts` + `tests/preferences.test.mjs`.
  - Modularizzato `AppearanceSettingsSection` in `src/components/settings/appearance/` (`constants.ts`, `AppearanceLivePreview`, `AppearanceThemeTab`, `AppearanceSurfaceTab`, `AppearanceEffectsTab`, `AppearanceMotionTab`).
- **`v136` — Step A (Aesthetics & layout borderless):**
  - Curve inferiori espandibili `NOTCH_BOTTOM_RADIUS` da `20` a `28px` (`src/utils/notchGeometry.ts`, `src-tauri/src/acrylic.rs`).
  - Bordi scuri attenuati in `NotchBackdropSvg.tsx`, `UltraCompactPill.tsx`, `AppearanceLivePreview.tsx`.
  - `SystemTelemetryWidget.tsx` / `SysMonWidget.tsx`: griglia panoramica borderless `3×2` (`CPU`, `Memoria`, `Disco`, `Rete`, `Latenza`, `Batteria`) + `NetworkWidget.tsx` e `BatteryWidget.tsx` senza card annidate.
  - `CalendarWidget.tsx`: borderless, rail verticale 3 mesi, giorno selezionato in cerchio pieno ad alto contrasto, barra di ricerca client-side `Cerca eventi...`.
  - `MediaPlayerColumn.tsx`: progress bar flat `3px` (hover `6px`). `KaraokeStageColumn.tsx`: etichetta `LYRICS` e maggiore stacco di scala sulle strofe adiacenti.
- **`v137` — Step B (Meteo 12h full-bleed):**
  - `src-tauri/src/plugins/weather.rs`: aggiunto `hourly` (`temperature_2m`, `precipitation_probability`, `weather_code`, `is_day`), funzione pura `build_hourly_forecast_items` e `4` nuovi test unitari Rust.
  - `WeatherShaderCanvas.tsx`: prop opzionale `roundedClassName`.
  - `WeatherWidget.tsx`: pannello unico full-bleed (`rounded-[20px]`), alba/tramonto inline sempre visibili, mini arco solare, striscia oraria a `12` ore con `%` pioggia.
- **`v138` — Step C (Dashboard Bento `3×2`):**
  - Nuovi file: `src/utils/dashboardCore.ts`, `src/components/plugins/DashboardWidget.tsx`, `src/components/settings/utilities/DashboardSettingsSection.tsx`, `tests/dashboard.test.mjs` (`6` test).
  - Contenuto: profilo `Lavoro`/`Personale`, prossime 2 riunioni, 2 To-Do spuntabili, meteo + `Day Progress`, ultimi 2 messaggi con chiusura rapida, `Launcher` (5 scorciatoie widget contestuali) + 4 toggle rapidi (*Non disturbare* `settings_focus`, *Mic*, *Wi-Fi*, *Bluetooth*) e mini Pomodoro.
  - Integrato in `PluginId`, `DEFAULT_PLUGINS`, `WIDGET_GROUPS`, `PluginIcon`, `SidebarStaticPluginIcon`, `IslandExpandedPanel`, `DynamicIsland`, `SettingsWindow`, `context.ts`, `tsconfig.test.json`, `README.md`, `AboutSection.tsx`.
- **Pulizia Tailwind v4 (`win-dynamic-island-patch-tw-all.zip`):**
  - `258` sostituzioni canoniche su `45` file `src/components/**/*.tsx` (`bg-black/6`, `dark:bg-white/4`, `wrap-break-word`, `hover:opacity-100!`, `bg-linear-to-*`, spaziature pari, `scale-*`, `rounded-xs`/`sm`, `translate-x-px`).
  - Risolto `wdi-accent-border-focus/60` -> `wdi-accent-border-focus` in `DriveWidget.tsx:216` e `WhatsAppWidget.tsx:576`.
- **`v139` (Web Radio, Media & omogeneità barra):**
  - `src-tauri/src/plugins/webradio.rs` + `src-tauri/src/lib.rs`: proxy audio loopback `127.0.0.1:0` con token di sessione e guardia anti-SSRF (`/stream` MP3/AAC/OGG con estrazione live `StreamTitle` ICY ed evento `webradio:now-playing`; `/hls` riscrittura `.m3u8` e segmenti con CORS `*`); `streaming_http_client()` senza timeout totale; HLS mantenuto nel lookup (scartati solo `.pls`/`.asx`); parser ICY potenziato; `6` nuovi `#[test]` Rust; comando `get_radio_proxy_url` registrato.
  - `src/hooks/useWebRadio.ts`: routing via proxy con fallback diretto, `hlsRedirectUrlsRef`, ascolto `webradio:now-playing` e `webradio:stream-hls`, `activeStreamUrl` reattivo, `nowPlayingTitleRef`, `audio.volume = 1.0`.
  - `MediaPlayerColumn.tsx` & `MediaWidget.tsx`: rimosso slider volume radio, barra stato live alla stessa altezza della timeline SMTC, pulsanti `Prev / Play-Pause / Next` uniformati e ingranditi (`48 / 56 / 48px`), tasto Stop radio spostato nell'header.
  - `WebRadioColumn.tsx`: griglia tile `3×N` (`max-h-42`, `min-h-13.5`, `StationIcon h-7 w-7`).
  - `KaraokeStageColumn.tsx`: gestione stato transitorio `idle` con titolo già rilevato.
  - `constants.ts`, `motionPresets.ts`, `IslandExpandedPanel.tsx`, `DynamicIsland.tsx`: larghezze omogenee `620px` (standard / Media 1–2 colonne) e `860px` (Media 3 colonne), `getPanelSwitchMotionProps` (`180ms` ease-out + test in `motionPresets.test.mjs`), isteresi `>= 2px` in `ResizeObserver`, `rounded-b-[28px]`.
- **Fix post-v139 confermati:**
  - `clippy::question_mark` in `src-tauri/src/plugins/webradio.rs:725-731` (`extract_icy_stream_title` riscritto con `.map(...).or_else(...)?`; patch `win-dynamic-island-patch-clippy-webradio.zip`).
  - **OAuth Google (`401: deleted_client`):** risolto ricreando/configurando il client OAuth *App desktop* in Google Cloud Console (`Google Auth Platform`) e salvandolo nell'app.

## 3. Coda aperta / azioni da completare
1. **Fix apertura ed espansione pannelli (`v139` -> futura `v140`, patch zip ancora da generare):**
   - `src/utils/motionPresets.ts:127`: rimuovere `scale: 0.99` in `getPanelSwitchMotionProps` (`initial: { opacity: 0, y: -4, scale: 1 }`), perché `getBoundingClientRect().height` sull'elemento scalato sottostima l'altezza.
   - `src/components/island/IslandExpandedPanel.tsx:71-76`: rimuovere `style={{ width: targetPanelWidth }}` e `shrink-0` dentro `overflow-hidden` (tornare a `className="w-full px-3.5 pb-3.5 pt-0.5"`).
   - `src/components/DynamicIsland.tsx`:
     - Righe `1168-1170`: usare `expandedInnerEl.offsetHeight` e `prev !== h` (verificare anche `wheelSqueezeActiveRef.current` alla riga `1158` se resta attivo).
     - Righe `1476-1495`: estendere `framesAtTarget < 3` -> `framesAtTarget < 12` e aggiungere `activePlugin` alle dipendenze di `syncGeometry`.
     - Riga `2061`: tornare a `className="w-full overflow-hidden rounded-b-[28px]"` (rimuovere `flex justify-center`).
2. **Rust format check (advisory CI):** eseguire in locale `cargo fmt --manifest-path src-tauri/Cargo.toml` e committare `src-tauri/src`.
3. **CI GitHub Actions (`actions.lock`):** mantenere allineati i tag in `.github/workflows/build-windows.yml` con `.github/workflows/actions.lock` (le versioni in `actions.lock` erano `@v6.1.0`, `@v6.5.0`, `@v6.0.0`, `@v2.9.3` contro i tag mobili `@v6`/`@v2` del workflow; inoltre controllare l'indentazione YAML sotto `workflows:`).
4. **Build CI & Google Secrets:** ricordare di aggiornare `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` nei *Repository secrets* su GitHub prima di affidarsi a nuove build CI.
5. **Backlog opzionale (non avviato):** pulsante `⤢` per calendario esteso (`Events | Reminders`), Launcher personalizzabile con app esterne, dock pill flottante opzionale sotto il pannello espanso, verifica `out.push_str(&format!(...))` preesistente in `webradio.rs:121`.

## 4. Note di troubleshooting e comandi rapidi
- **Errore `401: deleted_client` (Google OAuth):** priorità credenziali in `src-tauri/src/plugins/google/auth.rs` = 1) `%APPDATA%\com.architect.dynamicisland\google_client_config.json`, 2) env `GOOGLE_CLIENT_ID`, 3) `option_env!` da GitHub Secrets. Usare *tasto destro* sul pulsante Google nelle Impostazioni per vedere *Progetto Google* e *Sorgente Client ID*.
- **Scope OAuth richiesti:** `calendar.events`, `calendar.calendarlist.readonly`, `drive.readonly`, `contacts.readonly`, `gmail.readonly`, `userinfo.email`, `userinfo.profile`.
- **Verifica locale Windows (PowerShell):**
  ```powershell
  cd "C:\Users\doplacella\Desktop\app\Windows\win-dynamic-island"
  npm run typecheck
  npm test
  cargo fmt --manifest-path src-tauri/Cargo.toml --check
  cargo test --manifest-path src-tauri/Cargo.toml --lib
  cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
  ```
- **Nota `gh` su Windows:** se `gh` non è nel `PATH`, controllare `C:\Program Files\GitHub CLI\gh.exe` oppure installare con `winget install --id GitHub.cli -e` e riaprire PowerShell.