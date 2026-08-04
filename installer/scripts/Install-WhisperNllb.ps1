#Requires -Version 5.1
<#
.SYNOPSIS
  Install faster-whisper and NLLB CT2 int8 models.
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Resolve-Path (Join-Path $scriptDir "..\..")
$cache = Join-Path $projectRoot ".cache"
$whisperCache = Join-Path $cache "whisper"
$nllbCache = Join-Path $cache "nllb"
$nllbCt2 = Join-Path $nllbCache "ct2-int8"
New-Item -ItemType Directory -Force -Path $whisperCache, $nllbCt2 | Out-Null

$py = if ($env:PYTHON_PATH) { $env:PYTHON_PATH } else { "python" }

Write-Host "Installing Python packages (faster-whisper, ctranslate2, transformers)..." -ForegroundColor Cyan
& $py -m pip install --upgrade pip
& $py -m pip install "faster-whisper>=1.1.0" "ctranslate2>=4.0" "transformers>=4.40" sentencepiece huggingface_hub

$modelReady = (Test-Path (Join-Path $nllbCt2 "model.bin")) -or (Test-Path (Join-Path $nllbCt2 "config.json"))
if (-not $modelReady) {
    Write-Host "Downloading NLLB CT2 int8 (~600 MB)..." -ForegroundColor Cyan
    $tmp = Join-Path $env:TEMP "ls-nllb-dl.py"
    $destEscaped = $nllbCt2.Replace("\", "\\")
    $repos = @(
        "JustFrederik/nllb-200-distilled-600M-ct2-int8",
        "entai292/nllb-200-distilled-600M-ct2-int8",
        "Tushe/nllb-200-600M-ct2-int8"
    )
    $ok = $false
    foreach ($repo in $repos) {
        Write-Host "  Trying: $repo" -ForegroundColor DarkGray
        $code = @"
from huggingface_hub import snapshot_download
path = snapshot_download(repo_id='$repo', local_dir=r'$destEscaped', local_dir_use_symlinks=False)
print('OK', path)
"@
        Set-Content -Path $tmp -Value $code -Encoding UTF8
        try {
            & $py $tmp
            if ($LASTEXITCODE -eq 0) {
                $ok = $true
                break
            }
        } catch {
            Write-Host "  Failed: $repo" -ForegroundColor DarkYellow
        }
    }
    if (-not $ok) {
        Write-Host "NLLB model not found - Marian fallback will be used." -ForegroundColor Yellow
    } else {
        Write-Host "NLLB CT2 ready: $nllbCt2" -ForegroundColor Green
    }
} else {
    Write-Host "NLLB CT2 already installed." -ForegroundColor Green
}

Write-Host "Whisper model downloads on first use into: $whisperCache" -ForegroundColor Cyan
Write-Host "Whisper + NLLB setup done." -ForegroundColor Green
