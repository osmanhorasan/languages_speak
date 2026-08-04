#Requires -Version 5.1
<#
.SYNOPSIS
  Proje içine taşınabilir Node.js LTS indirir (nodejs.org zip).
.NOTES
  Son kullanıcıda sistem Node/npm yoksa runtime\node kullanılır.
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$NodeVersion = "20.18.1"

function Get-ProjectNodeInfo {
    param([Parameter(Mandatory = $true)][string]$ProjectRoot)

    $runtimeDir = Join-Path $ProjectRoot "runtime\node"
    $direct = Join-Path $runtimeDir "node.exe"
    if (Test-Path $direct) {
        return @{
            Ready = $true
            Source = "bundled"
            NodeExe = $direct
            NodeDir = $runtimeDir
            Version = (& $direct -v)
        }
    }

    if (Test-Path $runtimeDir) {
        $nested = Get-ChildItem -Path $runtimeDir -Directory -ErrorAction SilentlyContinue |
            ForEach-Object { Join-Path $_.FullName "node.exe" } |
            Where-Object { Test-Path $_ } |
            Select-Object -First 1
        if ($nested) {
            return @{
                Ready = $true
                Source = "bundled"
                NodeExe = $nested
                NodeDir = (Split-Path -Parent $nested)
                Version = (& $nested -v)
            }
        }
    }

    $systemNode = Get-Command node -ErrorAction SilentlyContinue
    if ($systemNode) {
        return @{
            Ready = $true
            Source = "system"
            NodeExe = $systemNode.Source
            NodeDir = Split-Path -Parent $systemNode.Source
            Version = (node -v)
        }
    }

    return @{
        Ready = $false
        Source = "none"
        NodeExe = $null
        NodeDir = $null
        Version = $null
    }
}

function Ensure-ProjectNode {
    param(
        [Parameter(Mandatory = $true)][string]$ProjectRoot,
        [switch]$InstallIfMissing
    )

    $info = Get-ProjectNodeInfo -ProjectRoot $ProjectRoot
    if ($info.Ready) { return $info }

    if (-not $InstallIfMissing) {
        throw "Node.js bulunamadı. Kurulum paketi Node indirebilir veya https://nodejs.org LTS kurulmalı."
    }

    $runtimeDir = Join-Path $ProjectRoot "runtime\node"
    New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null

    $zipName = "node-v$NodeVersion-win-x64.zip"
    $nodeZipUrl = "https://nodejs.org/dist/v$NodeVersion/$zipName"
    $tempZip = Join-Path $env:TEMP "languages-speak-$zipName"
    $tempExtract = Join-Path $env:TEMP "languages-speak-node-extract"

    Write-Host "Node.js LTS indiriliyor ($NodeVersion)..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri $nodeZipUrl -OutFile $tempZip -UseBasicParsing

    if (Test-Path $tempExtract) { Remove-Item $tempExtract -Recurse -Force }
    Expand-Archive -Path $tempZip -DestinationPath $tempExtract -Force

    $inner = Get-ChildItem -Path $tempExtract -Directory | Select-Object -First 1
    if (-not $inner) { throw "Node zip içeriği okunamadı" }

    Get-ChildItem -Path $inner.FullName | ForEach-Object {
        Copy-Item $_.FullName -Destination $runtimeDir -Recurse -Force
    }

    Remove-Item $tempZip -Force -ErrorAction SilentlyContinue
    Remove-Item $tempExtract -Recurse -Force -ErrorAction SilentlyContinue

    $info = Get-ProjectNodeInfo -ProjectRoot $ProjectRoot
    if (-not $info.Ready) { throw "Taşınabilir Node kurulamadı" }

    Write-Host "Taşınabilir Node hazır: $($info.Version) -> $runtimeDir" -ForegroundColor Green
    return $info
}

function Use-ProjectNodePath {
    param([Parameter(Mandatory = $true)]$NodeInfo)
    if ($NodeInfo.NodeDir) {
        $env:Path = "$($NodeInfo.NodeDir);$env:Path"
    }
}
