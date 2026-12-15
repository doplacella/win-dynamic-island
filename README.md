# Win Dynamic Island (Tauri v2 + Rust + Win32)

Barra superiore stile **Dynamic Island / Notch** per Windows 10/11 con 7 moduli integrati:
- Media Control (Windows SMTC)
- Monitoraggio CPU & RAM (Win32 `GetSystemTimes` + `GlobalMemoryStatusEx`)
- Controlli Volume Master (Windows Core Audio `IAudioEndpointVolume`)
- Timer Pomodoro (Focus 25m / Pausa Breve 5m / Pausa Lunga 15m)
- Meteo Locale (Open-Meteo)
- Google Calendar & Google Drive (OAuth2 PKCE)
