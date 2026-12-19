param([switch]$NoBrowser)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$py=Join-Path $env:LOCALAPPDATA 'Python\pythoncore-3.14-64\python.exe'
if(!(Test-Path $py)){ $py='python' }
& $py -c "import socket,sys;s=socket.socket();s.settimeout(0.3);sys.exit(s.connect_ex(('127.0.0.1',8732))==0)"
if($LASTEXITCODE){
    Write-Host 'Port 8732 is in use. Check http://127.0.0.1:8732/'
    if(!$NoBrowser){& $py -m webbrowser 'http://127.0.0.1:8732/'}
    exit 0
}
& $py -c "import importlib.util,sys;sys.exit(any(not importlib.util.find_spec(x) for x in ('fastapi','uvicorn','requests')))"
if($LASTEXITCODE){
    & $py -m pip install -r requirements.txt
    if($LASTEXITCODE){throw 'Dependency installation failed.'}
}
$file=Join-Path $env:LOCALAPPDATA 'SAIG32-029.key'
if(!$env:SAIG_API_KEY -and (Test-Path $file)){
    $env:SAIG_API_KEY=[Net.NetworkCredential]::new('',(Get-Content $file | ConvertTo-SecureString)).Password
}
if(!$env:SAIG_API_KEY){ Write-Host 'Offline matching enabled. Set SAIG_API_KEY for SAIG model access.' }
if(!$NoBrowser){$env:SAIG_OPEN_BROWSER='1'}
& $py app.py
