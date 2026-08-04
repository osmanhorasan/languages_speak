#Requires -Version 5.1
<#
.SYNOPSIS
  VB-Audio Virtual Cable kurulu mu kontrol eder.
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Test-VBCableInstalled {
    $paths = @(
        "HKLM:\SOFTWARE\VB-Audio\CABLE",
        "HKLM:\SOFTWARE\WOW6432Node\VB-Audio\CABLE"
    )
    foreach ($p in $paths) {
        if (Test-Path $p) { return $true }
    }

    $devices = Get-PnpDevice -Class Media -ErrorAction SilentlyContinue |
        Where-Object { $_.FriendlyName -match "CABLE Input|CABLE Output" }
    return [bool]$devices
}

if (Test-VBCableInstalled) {
    Write-Output "installed"
    exit 0
}

Write-Output "missing"
exit 1
