param([int]$Port=18765, [switch]$Offline)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$python=Join-Path $env:LOCALAPPDATA 'Python\pythoncore-3.14-64\python.exe'
if (!(Test-Path $python)) { $python=(Get-Command python).Source }
$env:PYTHONUTF8='1'
if ($Offline) { $env:SAIG_API_KEY='' }
$keyFile=Join-Path $env:LOCALAPPDATA 'SAIG32-029.key'
if (!$Offline -and !$env:SAIG_API_KEY -and (Test-Path $keyFile)) {
    try {
        $env:SAIG_API_KEY=[Net.NetworkCredential]::new('',(Get-Content -LiteralPath $keyFile | ConvertTo-SecureString)).Password
    } catch { Write-Warning 'Local credential unavailable. Set SAIG_API_KEY or use offline mode.' }
}
if (!$env:SAIG_API_KEY) { Write-Host 'Local knowledge only' }
& $python -m uvicorn saig_core.server:app --host 127.0.0.1 --port $Port --no-access-log
