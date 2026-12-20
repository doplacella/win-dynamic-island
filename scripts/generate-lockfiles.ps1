$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
Push-Location $projectRoot

try {
  if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Error "npm non trovato nel PATH. Installa Node.js 22+."
    exit 1
  }
  if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    Write-Error "cargo non trovato nel PATH. Installa Rust stable."
    exit 1
  }

  # Su npm 12+ il default allow-remote="none" puo' bloccare pacchetti opzionali
  # come @tailwindcss/oxide-wasm32-wasi durante la risoluzione del lockfile.
  $npmArgs = @("install", "--package-lock-only")
  $allowRemote = ""
  $prevEap = $ErrorActionPreference
  try {
    $ErrorActionPreference = "Continue"
    $global:LASTEXITCODE = 0
    $rawAllowRemote = (& npm config get allow-remote 2>$null | Out-String).Trim()
    if ($LASTEXITCODE -eq 0 -and $rawAllowRemote -eq "none") {
      $allowRemote = "none"
    }
  }
  finally {
    $ErrorActionPreference = $prevEap
  }

  if ($allowRemote -eq "none") {
    Write-Host ">> Rilevato npm allow-remote=none: uso temporaneo di --allow-remote=all per generare package-lock.json." -ForegroundColor Yellow
    $npmArgs += "--allow-remote=all"
  }

  Write-Host ">> Generazione package-lock.json..." -ForegroundColor Cyan
  $global:LASTEXITCODE = 0
  & npm @npmArgs
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  # Verifica che ogni pacchetto risolto in package-lock.json provenga dal registry ufficiale npm
  if (-not (Test-Path "package-lock.json")) {
    Write-Error "package-lock.json non generato."
    exit 1
  }
  $lockData = Get-Content "package-lock.json" -Raw | ConvertFrom-Json
  $externalUrls = @()
  if ($null -ne $lockData.packages) {
    $externalUrls = @(
      $lockData.packages.PSObject.Properties.Value |
        Where-Object { $_.resolved -and $_.resolved -notlike "https://registry.npmjs.org/*" } |
        Select-Object -ExpandProperty resolved -Unique
    )
  }
  if ($externalUrls.Count -gt 0) {
    Write-Error ("Trovati URL esterni a https://registry.npmjs.org/ in package-lock.json: " + ($externalUrls -join ", "))
    exit 1
  }
  Write-Host ">> Verifica URL registry.npmjs.org superata." -ForegroundColor Green

  Write-Host ">> Generazione src-tauri/Cargo.lock..." -ForegroundColor Cyan
  $global:LASTEXITCODE = 0
  cargo generate-lockfile --manifest-path src-tauri/Cargo.toml
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  Write-Host ""
  Write-Host "Lockfile generati correttamente:" -ForegroundColor Green
  Write-Host "  - package-lock.json"
  Write-Host "  - src-tauri/Cargo.lock"
  Write-Host ""
  Write-Host "Esegui poi:" -ForegroundColor Yellow
  Write-Host "  git add package-lock.json src-tauri/Cargo.lock"
  Write-Host '  git commit -m "chore(ci): commit lockfiles for reproducible builds"'
}
finally {
  Pop-Location
}
