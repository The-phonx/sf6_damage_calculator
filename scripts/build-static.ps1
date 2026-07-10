param(
  [string]$BasePath = "/sf6-damage-calculator",
  [string]$PackageName = "sf6-damage-calculator"
)

$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$DeployRoot = Join-Path $ProjectRoot "deploy"
$PackageDir = Join-Path $DeployRoot $PackageName
$ArchivePath = Join-Path $DeployRoot "$PackageName.zip"
$InstallerPath = Join-Path $DeployRoot "install-static.sh"

if ($BasePath -and -not $BasePath.StartsWith("/")) {
  $BasePath = "/$BasePath"
}

Set-Location $ProjectRoot

if (-not (Test-Path "node_modules")) {
  Write-Host "Installing dependencies..."
  npm install
}

Write-Host "Building static site for base path: $BasePath"
$env:NEXT_OUTPUT = "export"
$env:NEXT_PUBLIC_BASE_PATH = $BasePath
npm run build

if (Test-Path $PackageDir) {
  Remove-Item $PackageDir -Recurse -Force
}

if (Test-Path $ArchivePath) {
  Remove-Item $ArchivePath -Force
}

New-Item -ItemType Directory -Force $PackageDir | Out-Null
Copy-Item (Join-Path $ProjectRoot "out\*") $PackageDir -Recurse -Force
Copy-Item (Join-Path $ProjectRoot "scripts\install-static.sh") $InstallerPath -Force

Compress-Archive -Path $PackageDir, $InstallerPath -DestinationPath $ArchivePath

Write-Host ""
Write-Host "Deploy package created:"
Write-Host "  $ArchivePath"
Write-Host ""
Write-Host "Upload this zip to your server, unzip it, then run:"
Write-Host "  sudo bash install-static.sh /path/to/your/site/root $($BasePath.TrimStart('/'))"
