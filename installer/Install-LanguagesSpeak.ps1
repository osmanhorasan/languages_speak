#Requires -Version 5.1
<#
.SYNOPSIS
  Languages Speak - VB-Cable + portable Node + setup wizard installer.
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$scriptsDir = Join-Path $projectRoot "installer\scripts"
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator
)

Write-Host "=== Languages Speak Kurulumu ===" -ForegroundColor Cyan
Write-Host "Proje: $projectRoot"

. (Join-Path $scriptsDir "Ensure-Node.ps1")

try {
    $nodeInfo = Ensure-ProjectNode -ProjectRoot $projectRoot -InstallIfMissing
}
catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    Write-Host "Manuel kurulum: https://nodejs.org (LTS 18+)" -ForegroundColor Yellow
    exit 1
}

Use-ProjectNodePath -NodeInfo $nodeInfo
Write-Host "Node.js: $($nodeInfo.Version) [$($nodeInfo.Source)]" -ForegroundColor Green

& (Join-Path $scriptsDir "Test-VBCable.ps1") | Out-Null
$vbcableOk = ($LASTEXITCODE -eq 0)

if (-not $vbcableOk) {
    Write-Host "VB-Audio Virtual Cable kurulu degil." -ForegroundColor Yellow
    if ($isAdmin) {
        $answer = Read-Host 'Simdi indirip kurulsun mu? (E/H)'
        if ($answer -match '^[Ee]') {
            & (Join-Path $scriptsDir "Install-VBCable.ps1")
        }
    }
    else {
        Write-Host "VB-Cable icin Install-VBCable.ps1 dosyasini Yonetici olarak calistirin." -ForegroundColor Yellow
    }
}
else {
    Write-Host "VB-Cable: kurulu [OK]" -ForegroundColor Green
}

Set-Location $projectRoot
Write-Host "Bagimliliklar yukleniyor..." -ForegroundColor Cyan
npm install
Write-Host "Production build..." -ForegroundColor Cyan
npm run build

$launchScript = Join-Path $scriptsDir "Launch-LanguagesSpeak.ps1"
$desktop = [Environment]::GetFolderPath("Desktop")
$shortcutPath = Join-Path $desktop "Languages Speak.lnk"
$wsh = New-Object -ComObject WScript.Shell
$shortcut = $wsh.CreateShortcut($shortcutPath)
$shortcut.TargetPath = "powershell.exe"
$shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$launchScript`""
$shortcut.WorkingDirectory = $projectRoot
$shortcut.Description = "Languages Speak - canli arama cevirisi"
$shortcut.Save()

Write-Host "Masaustu kisayolu olusturuldu." -ForegroundColor Green
Write-Host "Kurulum tamam. Uygulama baslatiliyor..." -ForegroundColor Green

& $launchScript
