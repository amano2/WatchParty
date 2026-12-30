$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error "node is required (20.11+)."
  exit 1
}
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  Write-Error "ffmpeg is required on PATH."
  exit 1
}

if (-not (Test-Path "$RootDir\server\node_modules")) {
  npm.cmd --prefix "$RootDir\server" install
}

if (-not (Test-Path "$RootDir\client\dist")) {
  npm.cmd --prefix "$RootDir\client" install
  npm.cmd --prefix "$RootDir\client" run build
}

if (-not (Get-Command cloudflared -ErrorAction SilentlyContinue)) {
  Write-Host "Note: cloudflared not found on PATH; only local/LAN sharing will be active."
  Write-Host "      Install with: winget install Cloudflare.cloudflared"
}

$Port = if ($env:PORT) { $env:PORT } else { "3000" }
$HostName = $env:COMPUTERNAME.ToLower()
Write-Host "Host upload URL: http://localhost:$Port"
Write-Host "LAN URL:         http://${HostName}:$Port"

node "$RootDir\server\index.js"
