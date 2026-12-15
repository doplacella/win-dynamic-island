# Win Dynamic Island (Tauri v2 + Rust + Win32)

Barra superiore stile **Dynamic Island** per Windows 10/11 costruita con **Tauri v2**, **Rust (`windows` crate)**, **React 19**, **Tailwind CSS v4** e **Framer Motion**.

## Caratteristiche Principali
- **Win32 AppBar (`SHAppBarMessage`)**: riserva fisicamente 38px sul bordo superiore dello schermo scelto, impedendo alle finestre massimizzate di sovrapporsi alla barra.
- **Hit-Testing Trasparente (`GetCursorPos`)**: le aree trasparenti attorno alla pillola lasciano passare i clic al desktop; l'interazione si riattiva istantaneamente al passaggio del cursore sulla pillola o sul menu contestuale.
- **Media Control (Windows SMTC)**: legge brano, artista, timeline e copertina da Spotify, browser, VLC, Apple Music e controlla Play/Pausa/Avanti/Indietro.
- **Meteo Locale (Open-Meteo)**: rilevamento automatico posizione o città personalizzata senza necessità di chiavi API.
- **Google Calendar & Drive (OAuth2 PKCE)**: flusso nativo loopback con refresh automatico dei token.
- **Multi-Monitor & Autostart**: selezione schermo e avvio automatico con Windows direttamente dal menu contestuale (tasto destro).

---

## Prerequisiti su Windows
1. **Node.js 20+**
2. **Rust & Cargo** (`rustup`)
3. **Microsoft C++ Build Tools** (Visual Studio Installer -> *Sviluppo di applicazioni desktop con C++*) e **WebView2** (preinstallato su Windows 11).

## Avvio Rapido in Sviluppo
```powershell
npm install
npm run tauri dev
```

## Configurazione Opzionale Google Calendar & Drive
1. Vai su [Google Cloud Console](https://console.cloud.google.com/), crea un progetto e abilita **Google Calendar API** e **Google Drive API**.
2. Crea credenziali **ID client OAuth 2.0** di tipo **App desktop**.
3. Prima di avviare l'app nel terminale, imposta le variabili d'ambiente:
```powershell
$env:GOOGLE_CLIENT_ID="il-tuo-client-id.apps.googleusercontent.com"
$env:GOOGLE_CLIENT_SECRET="il-tuo-client-secret"
npm run tauri dev
```

## Caricamento su GitHub
```powershell
git init -b main
git add .
git commit -m "feat: initial Win Dynamic Island release"
gh repo create win-dynamic-island --private --source=. --remote=origin --push
```
