param([switch]$NoBrowser)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$py=Join-Path $env:LOCALAPPDATA 'Python\pythoncore-3.14-64\python.exe'
if(!(Test-Path $py)){ $py='python' }
& $py -c "import socket,sys;s=socket.socket();s.settimeout(0.3);sys.exit(s.connect_ex(('127.0.0.1',18332))==0)"
if($LASTEXITCODE){
    throw 'Port 18332 is occupied. Close the other app or use a different port.'
}
& $py -c "import importlib.util,sys;sys.exit(any(not importlib.util.find_spec(x) for x in ('fastapi','uvicorn','requests')))"
if($LASTEXITCODE){
    & $py -m pip install -r requirements.txt
    if($LASTEXITCODE){throw 'Dependency installation failed.'}
}
Write-Host 'Local lookup by default. See README for optional model configuration.'
if(!$NoBrowser){$env:SAIG_OPEN_BROWSER='1'}
& $py app.py
