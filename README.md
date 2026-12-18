# Win Dynamic Island (Tauri v2 + Rust + Win32)

Barra superiore stile **Dynamic Island / Notch** integrata nella cornice alta del monitor per Windows 10/11, realizzata con backend **Rust / Win32 / WinRT** e frontend **React 19 + TypeScript + Tailwind CSS**.

## Caratteristiche principali

- **Linguetta fluida ancorata al bordo superiore:** silhouette SVG continua con raccordi concavi superiori (`16px`), doppio bordo luminoso e angoli inferiori arrotondati (`20px`), con click-through preciso tramite hit-testing Win32 a cadenza adattiva.
- **Barra a riposo pulita e pillole in Ultra-compatta:** la barra principale mostra solo le icone attive (con LED di stato integrati), mentre in modalità *Ultra-compatta* compaiono automaticamente solo le pillole in uso (Privacy microfono/fotocamera, Media/Karaoke in play, Timer Pomodoro attivo e Meteo se disponibile).
- **Riordinamento rapido nella barra:** trascina le icone orizzontalmente lungo la barra per personalizzarne l'ordine e salva automaticamente la disposizione.
- **Temi visivi e personalizzazione:** 6 finiture di superficie (*Adattivo*, *Notch OLED*, *Vetro Satinato*, *Titanio Grafite*, *Blu Notte*, *Argento Perla*), 6 colori d'accento, trasparenza reale `0%–100%` (preset *Opaca 0%*, *Leggera 25%*, *Media 50%*, *Alta 75%*, *Trasparente 100%*) con isolamento chiaro/scuro ad alta leggibilità e fisica delle animazioni *Motion*.
- **Finestra Impostazioni, accesso Google unificato e About (`⚙`):** pannello nativo con un unico pulsante globale per l'accesso Google sotto il nome dell'app (con foto profilo quando connesso, diagnostica sempre visibile di progetto e sorgente Client ID e reset automatico del token al cambio progetto), gestione monitor, scorciatoie globali personalizzabili, backup JSON, configurazione dei 18 moduli e sezione **About & Guida**.

## Widget inclusi (18 moduli)

1. **Ricerca Spotlight (`Alt + Space`):** ricerca unificata tra appunti, note, mensola file, file locali, Google Drive, Calendar, WhatsApp e azioni rapide.
2. **Media Control (SMTC):** tendina a 3 sezioni simmetriche (player unificato a sinistra per SMTC e Web Radio con Play/Pausa, Stop, Precedente/Successivo e volume; palco Karaoke sincronizzato al centro attivo anche per i brani trasmessi in diretta dalle Web Radio tramite metadati ICY e ricerca LRCLIB; elenco Web Radio italiane con icone `maginetweb-arch/TVITALIA` a destra e selezione stazioni nelle Impostazioni).
3. **Controlli Volume:** volume master, spettro audio WASAPI loopback on-demand, cambio dispositivo di uscita e mixer per singola app.
4. **Riunioni & Privacy:** indicatori hardware live di microfono e fotocamera, mute universale del microfono e avvio rapido di Zoom, Google Meet e Microsoft Teams.
5. **Google Calendar:** vista Mese/Settimana, eventi OAuth2, creazione rapida appuntamenti con link Google Meet.
6. **File Recenti & Drive:** cronologia file recenti Windows + Google Drive e Drive condivisi selezionabili con autore dell'ultima modifica.
7. **Area di Appoggio File (Drop Shelf):** mensola temporanea per raccogliere file trascinati da Esplora Risorse, copiarli in blocco (`Ctrl + V`), comprimerli in `.zip` o inviarli agli *Strumenti File*.
8. **Strumenti File:** ridimensionamento/compressione immagini, conversione formato (`JPG`/`PNG`/`WebP`/`BMP`), *Immagini → PDF*, rinomina rapida in blocco con anteprima e *PDF Rapido* (unione ed estrazione pagine).
9. **Contatti (Google Contacts + WhatsApp):** pannello a 2 sezioni simmetriche con griglia a icone dei preferiti Google Contacts (ricerca, aggiunta/rimozione, riordino tramite trascinamento e azioni rapide WhatsApp/Email/Tel) a sinistra e notifiche Windows di WhatsApp Desktop/Web a destra.
10. **Screenshot (`Alt + Shift + S`):** pannello a 2 sezioni simmetriche con galleria Cover-Flow 3D, metadati e pulsanti Copia/Apri a sinistra e tile rapidi Cattura, Cartella e Aggiorna a destra.
11. **Cronologia Appunti (`Ctrl + Shift + V`):** cronologia testi copiati, elementi fissati e incolla automatico al clic.
12. **Note Rapide / To-Do (`Alt + N`):** attività spuntabili e promemoria persistenti in locale.
13. **Meteo Locale:** previsioni e arco solare tramite Open-Meteo con *Set Icone Condizioni Meteo* (*Lineari* o *Meteocons*) nelle impostazioni del widget.
14. **Timer Pomodoro:** cicli di Focus, Pausa Breve e Pausa Lunga con anello di avanzamento nella barra.
15. **Rete & Velocità Live:** velocità istantanea Download/Upload, traffico di sessione e latenza Ping.
16. **Batteria & Profilo Energetico:** livello carica, controllo luminosità e cambio piano energetico Windows.
17. **Azioni Rapide & Connettività:** toggle Bluetooth, svuotamento Cestino, blocco sessione, spegnimento schermo e sospensione.
18. **Monitoraggio CPU/RAM:** carico hardware in tempo reale, dischi collegati e Top 3 processi con chiusura rapida.

## Compilazione

### Requisiti
- Node.js 22+
- Rust toolchain (`stable`) + Visual Studio C++ Build Tools (Windows)

### Comandi locali
```bash
npm install
npm run tauri dev     # Sviluppo
npm run tauri build   # Build eseguibile e installer Windows
```

## Autore & Repository

- **Autore:** Domenico Placella
- **Repository GitHub:** [https://github.com/doplacella/win-dynamic-island](https://github.com/doplacella/win-dynamic-island)
