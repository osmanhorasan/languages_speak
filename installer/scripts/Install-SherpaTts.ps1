#Requires -Version 5.1
<#
.SYNOPSIS
  Sherpa-onnx offline TTS modellerini indirir (.cache/sherpa/tts/<voiceId>/).
  Sesler: EN kadin (amy), EN erkek (ryan), TR erkek (fettah) = Piper int8;
          TR kadin = Facebook MMS (willwade onnx). Tamamen offline, capraz platform.
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Resolve-Path (Join-Path $scriptDir "..\..")
$ttsRoot = Join-Path $projectRoot ".cache\sherpa\tts"
New-Item -ItemType Directory -Force -Path $ttsRoot | Out-Null

$PiperBase = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models"
$MmsBase = "https://huggingface.co/willwade/mms-tts-multilingual-models-onnx/resolve/main/tur"

function Get-TarExecutable {
    $cmd = Get-Command tar -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $systemTar = Join-Path $env:SystemRoot "System32\tar.exe"
    if (Test-Path $systemTar) { return $systemTar }
    return $null
}

function Test-VoiceReady([string]$Dir) {
    if (-not (Test-Path $Dir)) { return $false }
    $onnx = Get-ChildItem -Path $Dir -Recurse -Filter "*.onnx" -ErrorAction SilentlyContinue | Select-Object -First 1
    $tokens = Get-ChildItem -Path $Dir -Recurse -Filter "tokens.txt" -ErrorAction SilentlyContinue | Select-Object -First 1
    return ($onnx -and $tokens)
}

function Install-PiperVoice([string]$VoiceId, [string]$Archive) {
    $dest = Join-Path $ttsRoot $VoiceId
    if (Test-VoiceReady $dest) {
        Write-Host "[$VoiceId] zaten kurulu." -ForegroundColor Green
        return
    }
    New-Item -ItemType Directory -Force -Path $dest | Out-Null
    $tarExe = Get-TarExecutable
    if (-not $tarExe) { throw "tar bulunamadi (.tar.bz2 icin Windows 10+ System32\tar.exe gerekli)." }
    $tmp = Join-Path $env:TEMP "ls-tts-$Archive"
    Write-Host "[$VoiceId] indiriliyor: $Archive (~20 MB)..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri "$PiperBase/$Archive" -OutFile $tmp -UseBasicParsing
    & $tarExe -xjf $tmp -C $dest
    Remove-Item $tmp -ErrorAction SilentlyContinue
    if (-not (Test-VoiceReady $dest)) { throw "[$VoiceId] kurulum dogrulanamadi." }
    Write-Host "[$VoiceId] hazir." -ForegroundColor Green
}

function Install-MmsVoice([string]$VoiceId) {
    $dest = Join-Path $ttsRoot $VoiceId
    if (Test-VoiceReady $dest) {
        Write-Host "[$VoiceId] zaten kurulu." -ForegroundColor Green
        return
    }
    New-Item -ItemType Directory -Force -Path $dest | Out-Null
    Write-Host "[$VoiceId] indiriliyor: MMS Turkce (~114 MB)..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri "$MmsBase/model.onnx" -OutFile (Join-Path $dest "model.onnx") -UseBasicParsing
    Invoke-WebRequest -Uri "$MmsBase/tokens.txt" -OutFile (Join-Path $dest "tokens.txt") -UseBasicParsing
    if (-not (Test-VoiceReady $dest)) { throw "[$VoiceId] kurulum dogrulanamadi." }
    Write-Host "[$VoiceId] hazir." -ForegroundColor Green
}

Install-PiperVoice "en-female" "vits-piper-en_US-amy-medium-int8.tar.bz2"
Install-PiperVoice "en-male"   "vits-piper-en_US-ryan-medium-int8.tar.bz2"
Install-PiperVoice "tr-female" "vits-piper-tr_TR-fettah-medium-int8.tar.bz2"
Install-MmsVoice   "tr-male"

Write-Host "Sherpa TTS sesleri hazir: $ttsRoot" -ForegroundColor Green
