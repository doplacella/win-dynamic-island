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

  Write-Host ">> Generazione package-lock.json..." -ForegroundColor Cyan
  npm install --package-lock-only
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  Write-Host ">> Generazione src-tauri/Cargo.lock..." -ForegroundColor Cyan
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
