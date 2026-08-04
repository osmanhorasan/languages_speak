#Requires -RunAsAdministrator
#Requires -Version 5.1
<#
.SYNOPSIS
  VB-Audio Virtual Cable indirir ve kurar (resmi vb-audio.com).
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

& (Join-Path $scriptDir "Test-VBCable.ps1") | Out-Null
if ($LASTEXITCODE -eq 0) {
    Write-Host "VB-Cable zaten kurulu." -ForegroundColor Green
    exit 0
}

$tempDir = Join-Path $env:TEMP "languages-speak-installer"
New-Item -ItemType Directory -Force -Path $tempDir | Out-Null
$setupPath = Join-Path $tempDir "VBCABLE_Setup_x64.exe"
$url = "https://download.vb-audio.com/Download_CABLE/VBCABLE_Setup_x64.exe"

Write-Host "VB-Cable indiriliyor..." -ForegroundColor Cyan
Invoke-WebRequest -Uri $url -OutFile $setupPath -UseBasicParsing

Write-Host "Kurulum baslatiliyor (Yonetici)..." -ForegroundColor Cyan
Start-Process -FilePath $setupPath -Wait

Write-Host "Kurulum tamamlandı. Bilgisayarı yeniden başlatmanız önerilir." -ForegroundColor Yellow
