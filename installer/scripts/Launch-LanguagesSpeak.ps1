#Requires -Version 5.1
<#
.SYNOPSIS
  Languages Speak sunucusunu başlatır ve tarayıcıyı açar.
  Sistem Node yoksa runtime\node (taşınabilir) kullanılır.
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$scriptsDir = $PSScriptRoot
$appRoot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent

Set-Location $appRoot
. (Join-Path $scriptsDir "Ensure-Node.ps1")

$nodeInfo = Get-ProjectNodeInfo -ProjectRoot $appRoot
if (-not $nodeInfo.Ready) {
    Write-Host "Node.js bulunamadi - tasinabilir runtime indiriliyor..." -ForegroundColor Yellow
    $nodeInfo = Ensure-ProjectNode -ProjectRoot $appRoot -InstallIfMissing
}

Use-ProjectNodePath -NodeInfo $nodeInfo

$port = if ($env:PORT) { $env:PORT } else { "3001" }
$launchUrl = "http://localhost:$port"
$nodeExe = $nodeInfo.NodeExe

if (-not (Test-Path (Join-Path $appRoot "dist\index.html"))) {
    Write-Host "Production build yok - npm run build calistiriliyor..." -ForegroundColor Yellow
    npm run build
}

Write-Host "Languages Speak baslatiliyor: $launchUrl" -ForegroundColor Green
Write-Host "Node: $($nodeInfo.Version) ($($nodeInfo.Source))" -ForegroundColor DarkGray
Start-Process $launchUrl
$env:NODE_ENV = "production"
& $nodeExe (Join-Path $appRoot "server\index.js") --production
