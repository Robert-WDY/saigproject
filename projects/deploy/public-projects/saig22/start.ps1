$ErrorActionPreference='Stop'
$dir=Join-Path $env:LOCALAPPDATA 'SAIG22Studio'
if (!(Test-Path -LiteralPath (Join-Path $dir 'worker.key'))) { throw 'SAIG22 worker has not been provisioned' }
if (Get-NetTCPConnection -State Bound -LocalPort 19283 -ErrorAction SilentlyContinue) {exit}
$python=(Get-Command python.exe).Source
$process=Start-Process -FilePath $python -ArgumentList @('-u','worker.py') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $dir 'client.log') -RedirectStandardError (Join-Path $dir 'client.err') -PassThru
$process.Id | Set-Content -LiteralPath (Join-Path $dir 'worker.pid')


