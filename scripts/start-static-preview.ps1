param(
  [int]$Port = 3000
)

$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$PreviewRoot = Join-Path $ProjectRoot "deploy"
$AppDir = Join-Path $PreviewRoot "sf6-damage-calculator"
$Url = "http://localhost:$Port/sf6-damage-calculator/"

Set-Location $ProjectRoot

function Test-HttpReady {
  param([string]$TargetUrl)

  try {
    $response = Invoke-WebRequest -UseBasicParsing -Uri $TargetUrl -TimeoutSec 2
    return $response.StatusCode -ge 200 -and $response.StatusCode -lt 500
  } catch {
    return $false
  }
}

function Get-PortListeners {
  param([int]$LocalPort)

  try {
    return @(Get-NetTCPConnection -LocalPort $LocalPort -State Listen -ErrorAction SilentlyContinue)
  } catch {
    return @()
  }
}

if (-not (Test-Path (Join-Path $AppDir "index.html"))) {
  Write-Host "Static preview files were not found:"
  Write-Host "  $AppDir"
  Write-Host ""
  Write-Host "Build them manually first:"
  Write-Host "  npm run build:deploy"
  Write-Host ""
  Write-Host "This script does not run next dev, to avoid high memory usage."
  exit 1
}

if (Test-HttpReady -TargetUrl $Url) {
  Write-Host "SF6 Damage Calculator is already running:"
  Write-Host "  $Url"
  Start-Process $Url
  exit 0
}

$listeners = Get-PortListeners -LocalPort $Port
if ($listeners.Count -gt 0) {
  Write-Host "Port $Port is already occupied."
  Write-Host "Listening PID(s): $($listeners.OwningProcess -join ', ')"
  Write-Host "Try another port, for example:"
  Write-Host "  start-dev.cmd 3001"
  exit 1
}

$python = Get-Command python -ErrorAction SilentlyContinue
if (-not $python) {
  $python = Get-Command py -ErrorAction SilentlyContinue
}

if (-not $python) {
  Write-Host "Python was not found. Install Python or open the static files on your server."
  exit 1
}

Write-Host "Starting static preview. This does not run Next.js dev server."
Write-Host "URL: $Url"
Write-Host ""

Start-Process $Url

if ($python.Name -eq "py.exe") {
  py -m http.server $Port --bind 127.0.0.1 --directory "$PreviewRoot"
} else {
  python -m http.server $Port --bind 127.0.0.1 --directory "$PreviewRoot"
}
