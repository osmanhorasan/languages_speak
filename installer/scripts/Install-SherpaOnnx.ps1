#Requires -Version 5.1
<#
.SYNOPSIS
  Sherpa-onnx streaming STT modellerini indirir (.cache/sherpa/{en,tr}/).
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Resolve-Path (Join-Path $scriptDir "..\..")
$sherpaRoot = Join-Path $projectRoot ".cache\sherpa"
$enDir = Join-Path $sherpaRoot "en"
$trDir = Join-Path $sherpaRoot "tr"
$trKrokoDir = Join-Path $trDir "kroko_64l"

New-Item -ItemType Directory -Force -Path $enDir, $trKrokoDir | Out-Null

function Test-TransducerModel([string]$Dir) {
    if (-not (Test-Path $Dir)) { return $false }
    $hasTokens = Get-ChildItem -Path $Dir -Recurse -Filter "tokens.txt" -ErrorAction SilentlyContinue | Select-Object -First 1
    $hasEncoder = Get-ChildItem -Path $Dir -Recurse -Filter "*encoder*.onnx" -ErrorAction SilentlyContinue | Select-Object -First 1
    $hasDecoder = Get-ChildItem -Path $Dir -Recurse -Filter "*decoder*.onnx" -ErrorAction SilentlyContinue | Select-Object -First 1
    $hasJoiner = Get-ChildItem -Path $Dir -Recurse -Filter "*joiner*.onnx" -ErrorAction SilentlyContinue | Select-Object -First 1
    return ($hasTokens -and $hasEncoder -and $hasDecoder -and $hasJoiner)
}

function Get-TarExecutable {
    $cmd = Get-Command tar -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $systemTar = Join-Path $env:SystemRoot "System32\tar.exe"
    if (Test-Path $systemTar) { return $systemTar }

    return $null
}

function Expand-ArchiveFile([string]$ArchivePath, [string]$DestDir) {
    if ($ArchivePath.EndsWith(".tar.bz2")) {
        $tarExe = Get-TarExecutable
        if (-not $tarExe) {
            throw "tar bulunamadi. Windows 10+ icin System32\tar.exe gerekli (.tar.bz2 icin)."
        }
        & $tarExe -xjf $ArchivePath -C $DestDir
        return
    }
    if ($ArchivePath.EndsWith(".zip")) {
        Expand-Archive -Path $ArchivePath -DestinationPath $DestDir -Force
        return
    }
    throw "Desteklenmeyen arsiv: $ArchivePath"
}

# --- EN Zipformer (GigaSpeech, yuksek dogruluk) ---
$enModelDir = Join-Path $enDir "sherpa-onnx-streaming-zipformer-en-2023-06-26"
if (-not (Test-TransducerModel $enModelDir)) {
    Write-Host "Ingilizce Zipformer modeli indiriliyor (~330 MB, yuksek dogruluk)..." -ForegroundColor Cyan
    $tempDir = Join-Path $env:TEMP "languages-speak-sherpa"
    New-Item -ItemType Directory -Force -Path $tempDir | Out-Null
    $enArchive = Join-Path $tempDir "sherpa-onnx-streaming-zipformer-en-2023-06-26.tar.bz2"
    $enUrl = "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-streaming-zipformer-en-2023-06-26.tar.bz2"
    Invoke-WebRequest -Uri $enUrl -OutFile $enArchive -UseBasicParsing
    Expand-ArchiveFile $enArchive $enDir
    # Eski kucuk 20M modeli temizle (varsa).
    $legacy = Join-Path $enDir "sherpa-onnx-streaming-zipformer-en-20M-2023-02-17"
    if (Test-Path $legacy) { Remove-Item -Recurse -Force $legacy }
    Write-Host "EN model hazir." -ForegroundColor Green
} else {
    Write-Host "EN model zaten kurulu." -ForegroundColor Green
}

# --- TR Kroko ---
if (-not (Test-TransducerModel $trKrokoDir)) {
    Write-Host "Turkce Kroko modeli indiriliyor (~147 MB)..." -ForegroundColor Cyan
    $hfBase = "https://huggingface.co/hudaiapa88/sherpa-stt-onnx/resolve/main/tr/kroko_64l"
    $files = @(
        "encoder.int8.onnx",
        "decoder.int8.onnx",
        "joiner.int8.onnx",
        "tokens.txt"
    )
    foreach ($file in $files) {
        $out = Join-Path $trKrokoDir $file
        if (Test-Path $out) { continue }
        Write-Host "  $file" -ForegroundColor DarkGray
        Invoke-WebRequest -Uri "$hfBase/$file" -OutFile $out -UseBasicParsing
    }
    Write-Host "TR model hazir." -ForegroundColor Green
} else {
    Write-Host "TR model zaten kurulu." -ForegroundColor Green
}

if (-not (Test-TransducerModel $enDir)) {
    throw "EN model kurulumu dogrulanamadi."
}
if (-not (Test-TransducerModel $trKrokoDir)) {
    throw "TR model kurulumu dogrulanamadi."
}

Write-Host "Sherpa STT modelleri hazir: $sherpaRoot" -ForegroundColor Green
