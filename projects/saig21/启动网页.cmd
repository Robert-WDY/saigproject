@echo off
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
set "OPEN=--open"
if "%~1"=="--no-browser" set "OPEN="
python -c "import sys; assert sys.version_info >= (3, 10)" >nul 2>&1
if not errorlevel 1 (
  python app.py %OPEN%
) else if exist "%LOCALAPPDATA%\Python\pythoncore-3.14-64\python.exe" (
  "%LOCALAPPDATA%\Python\pythoncore-3.14-64\python.exe" app.py %OPEN%
) else (
  py -3 app.py %OPEN%
)
if errorlevel 1 pause
