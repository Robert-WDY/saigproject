@echo off
cd /d "%~dp0"
set PYTHONUTF8=1
python test_modules.py >evidence\modules.txt 2>&1
if errorlevel 1 goto error
type evidence\modules.txt
python verify.py
if errorlevel 1 goto error
python probe.py
if errorlevel 1 goto error
if not defined NODE_PATH for /f "delims=" %%D in ('powershell.exe -NoProfile -Command "(Get-AppxPackage *CodexPrimaryRuntime*).InstallLocation"') do if exist "%%D\dependencies\node\node_modules\playwright\package.json" set "NODE_PATH=%%D\dependencies\node\node_modules" 
node browser.cjs
if errorlevel 1 goto error
python report.py
if errorlevel 1 goto error
echo PASS - open report.html to review.
goto end
:error
echo FAILED - inspect console and evidence folder. Do not rely on a previous report.
:end
pause
