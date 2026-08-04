#Requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$projectRoot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
. (Join-Path $PSScriptRoot "Ensure-Node.ps1")

$info = Get-ProjectNodeInfo -ProjectRoot $projectRoot
if ($info.Ready -and $info.Source -eq "bundled") {
    Write-Host "Taşınabilir Node zaten kurulu: $($info.Version)"
    exit 0
}

Ensure-ProjectNode -ProjectRoot $projectRoot -InstallIfMissing | Out-Null
exit 0
