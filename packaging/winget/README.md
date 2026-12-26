# Manifest `winget` — `doplacella.Lembo`

I 3 file in `templates/` sono già rinominati con l'identificativo **`doplacella.Lembo`** (moniker `lembo`).

Per completare la pubblicazione dopo la prima GitHub Release pubblica su tag `vX.Y.Z` (`.github/workflows/release.yml`):
1. Sostituisci `<VERSION>`, `<INSTALLER_FILENAME>` (es. `Lembo_0.77.2_x64-setup.exe`) e `<INSTALLER_SHA256_UPPERCASE>` usando i valori reali in `SHA256SUMS.txt` della Release.
2. Verifica online la URL live di `PRIVACY.md` (es. `https://doplacella.github.io/lembo/PRIVACY`) e, se attiva, decommenta `PrivacyUrl` in `doplacella.Lembo.locale.en-US.yaml`.
3. Rimuovi gli eventuali vecchi template `Publisher.AppName*.yaml` rimasti da patch precedenti (`git rm packaging/winget/templates/Publisher.AppName*.yaml`).

## Verifica locale prima della PR su `microsoft/winget-pkgs`

```powershell
winget validate --manifest .\packaging\winget\templates
```

*(Struttura richiesta in `microsoft/winget-pkgs`: `manifests/d/doplacella/Lembo/<Version>/`.)*
