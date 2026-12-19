param([switch]$NoBrowser)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$env:PYTHONUTF8='1'
$py=Join-Path $env:LOCALAPPDATA 'Python\pythoncore-3.14-64\python.exe'
if(!(Test-Path $py)){ $py='python' }
$url='http://127.0.0.1:8716/'
try{$state=Invoke-RestMethod ($url+'status') -TimeoutSec 2}catch{$state=$null}
if($state.app -eq 'saig16'){
  if(!$state.configured){Write-Host 'Restart offline server to change API key.'}
  if(!$NoBrowser){Start-Process $url}
  exit 0
}
& $py -c "import importlib.util,sys;sys.exit(not importlib.util.find_spec('requests'))"
if($LASTEXITCODE){& $py -m pip install -r requirements.txt
  if($LASTEXITCODE){throw 'Could not install requests'}
}
$keyfile=Join-Path $env:LOCALAPPDATA 'SAIG32-029.key'
if(!$env:SAIG_API_KEY -and (Test-Path $keyfile)){
  try{$env:SAIG_API_KEY=[Net.NetworkCredential]::new('',(Get-Content $keyfile | ConvertTo-SecureString)).Password}catch{Write-Warning "Set SAIG_API_KEY for live mode"}
}
if($NoBrowser){& $py server.py}else{& $py server.py --open}

