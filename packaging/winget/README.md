# Template manifest `winget`

Questi 3 file sono **template da completare** dopo aver:
1. Confermato il `Publisher` ID (nome prodotto già impostato a **`Lembo`**, moniker **`lembo`**; rinomina i 3 file in `<Publisher>.Lembo*.yaml`).
2. Pubblicato una GitHub Release pubblica su tag `vX.Y.Z` tramite `.github/workflows/release.yml`.
3. Calcolato lo SHA-256 reale dell'installer (`.exe` NSIS multilingua o `.msi` WiX `it-IT`/`en-US`, già salvato in `SHA256SUMS.txt` nella Release).

## Verifica locale prima della PR su `microsoft/winget-pkgs`

```powershell
winget validate --manifest .\packaging\winget\templates
```

*(Copia i 3 file nella struttura richiesta da `winget-pkgs`: `manifests/<iniziale>/<Publisher>/<AppName>/<Version>/`.)*
