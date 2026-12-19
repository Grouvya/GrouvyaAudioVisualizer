# Microsoft Store Unsigned MSIX Packaging Script for Grouvya! Audio Visualizer
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Unpacked = Join-Path $Root "dist\win-unpacked"
$Staging = Join-Path $Root "dist\msix-staging"
$Version = (Get-Content -Raw (Join-Path $Root "package.json") | ConvertFrom-Json).version
if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw "MSIX requires a three-part numeric app version: $Version" }
$MsixVersion = "$Version.0"
[xml]$Manifest = Get-Content -Raw (Join-Path $Root "AppxManifest.xml")
if ($Manifest.Package.Identity.Version -ne $MsixVersion) {
  throw "AppxManifest.xml version must be $MsixVersion"
}
$OutMsix = Join-Path $Root "dist\Grouvya.AudioVisualiserVideoMaker_${MsixVersion}_x64.msix"

if (-not (Test-Path $Unpacked)) {
  Write-Host "Running npm run build first..."
  Push-Location $Root
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "Windows build failed" }
  Pop-Location
}

$PackagedVersion = & node -e "const a=require('@electron/asar'); const p=process.argv[1]; process.stdout.write(JSON.parse(a.extractFile(p,'package.json').toString()).version)" (Join-Path $Unpacked "resources\app.asar")
if ($LASTEXITCODE -ne 0 -or $PackagedVersion -ne $Version) {
  throw "The unpacked Windows build does not match version $Version. Rebuild before packaging."
}

if (Test-Path $Staging) { Remove-Item -Recurse -Force $Staging }
New-Item -ItemType Directory -Force -Path $Staging | Out-Null

Copy-Item -Recurse -Force "$Unpacked\*" $Staging
Copy-Item -Force (Join-Path $Root "AppxManifest.xml") (Join-Path $Staging "AppxManifest.xml")
New-Item -ItemType Directory -Force -Path (Join-Path $Staging "assets") | Out-Null
Copy-Item -Force (Join-Path $Root "assets\*.png") (Join-Path $Staging "assets")

$MakeAppx = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin\*\x64\makeappx.exe" -ErrorAction SilentlyContinue |
  Sort-Object FullName -Descending | Select-Object -First 1

if (-not $MakeAppx) {
  throw "makeappx.exe not found (Windows 10 SDK required). Staging folder prepared at: $Staging"
}

& $MakeAppx.FullName pack /d $Staging /p $OutMsix /o
if ($LASTEXITCODE -ne 0) { throw "MSIX packaging failed" }
Write-Host "Created Microsoft Store MSIX: $OutMsix"
