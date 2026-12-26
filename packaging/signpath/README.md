# Integrazione SignPath Foundation — Lembo

Questa cartella accompagna il workflow `.github/workflows/release.yml` a 3 job (`build` → `sign` → `publish`) progettato per mantenere sempre coerenti:
1. Firma **Windows Authenticode (`SHA-256`)** sugli installer `.exe` e `.msi` (richiesta da Microsoft Partner Center).
2. Firma **Tauri `minisign` (`.sig`)** e **`latest.json`** calcolati **dopo** la firma Authenticode (così l'auto-updater non rifiuta il pacchetto per mismatch di byte).
3. **`SHA256SUMS.txt`** calcolato sugli installer definitivi firmati (pronto per `winget` e verifica manuale).

## 1. Configurazione su SignPath Foundation

Dopo l'approvazione del progetto open-source **`doplacella/lembo`** (`MIT`, repository pubblico):
1. Collega l'organizzazione GitHub (`doplacella`) come *Trusted Build System* nel portale SignPath.
2. Crea il progetto (es. slug `lembo`) e la **Signing Policy** (es. `release-signing`).
3. Crea una **Artifact Configuration** usando come base `artifact-configuration.example.xml` (convalida sempre lo schema nell'editor/documentazione ufficiale SignPath).
4. Genera un API token su SignPath (con permessi minimi di invio richieste di firma sulla policy dedicata).

## 2. Configurazione su GitHub (`doplacella/lembo`)

Vai in **Settings → Secrets and variables → Actions**:

**Secrets:**
- `TAURI_SIGNING_PRIVATE_KEY` *(già configurato)*
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` *(opzionale, solo se la chiave privata ha password)*
- `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` *(già configurati)*
- `SIGNPATH_API_TOKEN` *(nuovo token API SignPath)*

**Variables (non segrete):**
- `SIGNPATH_ORGANIZATION_ID` *(UUID organizzazione SignPath)*
- `SIGNPATH_PROJECT_SLUG` *(es. `lembo`)*
- `SIGNPATH_SIGNING_POLICY_SLUG` *(es. `release-signing`)*
- `SIGNPATH_ARTIFACT_CONFIGURATION_SLUG` *(slug dell'Artifact Configuration; se usi la configurazione predefinita del progetto e l'action rifiutasse il valore vuoto, imposta lo slug oppure commenta quella riga in `release.yml`)*

## 3. Verifiche prima del primo tag (`v0.77.3`)

- Controlla nel repository ufficiale [SignPath/github-action-submit-signing-request](https://github.com/SignPath/github-action-submit-signing-request) il **tag o commit SHA consigliato** e aggiornalo al posto di `@v1` in `release.yml` (consigliato anche per sicurezza supply-chain).
- Verifica anche il tag di `actions/download-artifact` rispetto ad `actions.lock` / `actions/upload-artifact@v6.0.0`.
- Se la *Signing Policy* prevede approvazione manuale nel portale SignPath, approva la richiesta mentre il job `sign` è in attesa (puoi eventualmente aggiungere il parametro di timeout supportato dall'action ufficiale se ti servono tempi più lunghi).
- Per rilasciare in emergenza una build **senza** SignPath (non idonea allo Store), usa **Actions → Release Windows Installer → Run workflow** selezionando `signing_mode: unsigned`.

## 4. Nota sul binario interno `win-dynamic-island.exe`

Il flusso attuale firma gli installer esterni (`Lembo_<ver>_x64-setup.exe`, `Lembo_<ver>_x64_it-IT.msi`, `Lembo_<ver>_x64_en-US.msi`), risolvendo il blocco `Non firmato` di Microsoft Partner Center con **una sola richiesta/approvazione SignPath** per release.

Se in futuro vuoi firmare anche l'eseguibile interno `win-dynamic-island.exe` contenuto dentro gli installer:
1. Nel job `build`, compila prima con `npm run tauri build -- --no-bundle`, carica `win-dynamic-island.exe` e fallo firmare da SignPath (`binary-signing`).
2. Nel job successivo, inserisci il binario firmato in `src-tauri/target/release/`, genera gli installer con `npx tauri bundle` (con `createUpdaterArtifacts: false`) e inviali alla policy `release-signing`.
3. Esegui quindi il job `publish` invariato (`tauri signer sign` → `latest.json` → `SHA256SUMS.txt` → GitHub Release).
