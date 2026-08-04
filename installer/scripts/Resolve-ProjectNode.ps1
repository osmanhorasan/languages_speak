#Requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$projectRoot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
. (Join-Path $PSScriptRoot "Ensure-Node.ps1")

$info = Get-ProjectNodeInfo -ProjectRoot $projectRoot
if (-not $info.Ready) {
    Write-Error "Node.js bulunamadı. Kurulum paketini çalıştırın veya runtime/node ekleyin."
}

Use-ProjectNodePath -NodeInfo $info
Write-Host "Node: $($info.Version) [$($info.Source)]" -ForegroundColor Green
return $info
