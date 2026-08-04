#Requires -Version 5.1
<#
.SYNOPSIS
  Inno Setup için staging klasörü oluşturur (dist-installer/app).
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$projectRoot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$stageRoot = Join-Path $projectRoot "dist-installer\app"

Write-Host "Staging: $stageRoot" -ForegroundColor Cyan
Set-Location $projectRoot

npm install
npm run build

Write-Host "Tasinabilir Node.js paketleniyor..." -ForegroundColor Cyan
. (Join-Path $projectRoot "installer\scripts\Ensure-Node.ps1")
Ensure-ProjectNode -ProjectRoot $projectRoot -InstallIfMissing | Out-Null

npm ci --omit=dev

if (Test-Path $stageRoot) {
    Remove-Item $stageRoot -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $stageRoot | Out-Null

$exclude = @("node_modules", "dist-installer", "release", ".git", ".cache")
Get-ChildItem $projectRoot -Force | Where-Object {
    $exclude -notcontains $_.Name
} | ForEach-Object {
    Copy-Item $_.FullName -Destination $stageRoot -Recurse -Force
}

Write-Host "Staging tamam. Inno Setup:" -ForegroundColor Green
Write-Host "  ISCC installer\LanguagesSpeak.iss"
