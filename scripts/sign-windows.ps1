param(
  [Parameter(Mandatory = $true, Position = 0)]
  [string]$FilePath
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $FilePath -PathType Leaf)) {
  throw "File da firmare non trovato: $FilePath"
}

$resolvedFile = (Resolve-Path -LiteralPath $FilePath).Path

function Find-SignTool {
  $cmd = Get-Command "signtool.exe" -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }

  $roots = @(
    "${env:ProgramFiles(x86)}\Windows Kits\10\bin",
    "${env:ProgramFiles}\Windows Kits\10\bin"
  )
  $candidates = @()
  foreach ($r in $roots) {
    if ($r -and (Test-Path -LiteralPath $r)) {
      $found = Get-ChildItem -LiteralPath $r -Filter "signtool.exe" -Recurse -ErrorAction SilentlyContinue |
        Where-Object { $_.Directory.Name -eq "x64" }
      if ($found) { $candidates += $found }
    }
  }
  if ($candidates.Count -eq 0) {
    throw "signtool.exe non trovato. Installa Windows SDK (Signing Tools for Desktop Apps)."
  }

  $best = $candidates | Sort-Object -Descending -Property {
    $verText = $_.Directory.Parent.Name
    $parsed = $null
    if ([version]::TryParse($verText, [ref]$parsed)) { $parsed } else { [version]"0.0.0.0" }
  } | Select-Object -First 1

  return $best.FullName
}

$signTool = Find-SignTool
$pfxPath = [string]$env:WINDOWS_CERT_PFX_PATH
$pfxPassword = [string]$env:WINDOWS_CERT_PASSWORD
$thumbprint = ([string]$env:WINDOWS_CERT_THUMBPRINT).Replace(" ", "").Trim()
$certStore = if ([string]$env:WINDOWS_CERT_STORE_NAME) { $env:WINDOWS_CERT_STORE_NAME.Trim() } else { "My" }
$useMachine = ([string]$env:WINDOWS_CERT_MACHINE_STORE).Trim().ToLower() -eq "true"
$description = if ([string]$env:WINDOWS_SIGN_DESCRIPTION) { $env:WINDOWS_SIGN_DESCRIPTION.Trim() } else { "Lembo" }
$descUrl = if ([string]$env:WINDOWS_SIGN_URL) { $env:WINDOWS_SIGN_URL.Trim() } else { "https://github.com/doplacella/lembo" }

$baseArgs = @("sign", "/fd", "SHA256", "/d", $description, "/du", $descUrl)

if ($pfxPath) {
  if (-not (Test-Path -LiteralPath $pfxPath -PathType Leaf)) {
    throw "File PFX non trovato: $pfxPath"
  }
  $baseArgs += @("/f", $pfxPath)
  if ($pfxPassword) {
    $baseArgs += @("/p", $pfxPassword)
  }
} elseif ($thumbprint) {
  $baseArgs += @("/sha1", $thumbprint, "/s", $certStore)
  if ($useMachine) {
    $baseArgs += "/sm"
  }
} else {
  throw "Configura WINDOWS_CERT_PFX_PATH (file .pfx) oppure WINDOWS_CERT_THUMBPRINT (certificato installato/token/SimplySign)."
}

$tsas = @(
  "http://timestamp.digicert.com",
  "http://timestamp.sectigo.com"
)
if ([string]$env:WINDOWS_TIMESTAMP_URL) {
  $tsas = @($env:WINDOWS_TIMESTAMP_URL.Trim()) + $tsas
}

$signed = $false
foreach ($tsa in $tsas) {
  for ($attempt = 1; $attempt -le 2; $attempt++) {
    $signArgs = $baseArgs + @("/tr", $tsa, "/td", "SHA256", $resolvedFile)
    Write-Host ">> Firma Authenticode SHA-256: $(Split-Path -Leaf $resolvedFile) (TSA: $tsa, tentativo $attempt)"
    $global:LASTEXITCODE = 0
    & $signTool @signArgs
    if ($LASTEXITCODE -eq 0) {
      $signed = $true
      break
    }
    Start-Sleep -Seconds 2
  }
  if ($signed) { break }
}

if (-not $signed) {
  throw "Firma Authenticode fallita per: $resolvedFile"
}

$global:LASTEXITCODE = 0
& $signTool verify /pa $resolvedFile
if ($LASTEXITCODE -ne 0) {
  throw "Verifica firma Authenticode fallita per: $resolvedFile"
}

Write-Host ">> Firma Authenticode verificata: $(Split-Path -Leaf $resolvedFile)" -ForegroundColor Green
