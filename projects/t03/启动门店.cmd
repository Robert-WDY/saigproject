@echo off
setlocal
cd /d "%~dp0"
set "APP_PY=%~dp0runtime\python.exe"
if not exist "%APP_PY%" set "APP_PY=%LOCALAPPDATA%\Python\pythoncore-3.14-64\python.exe"
if not exist "%APP_PY%" set "APP_PY=python"
chcp 65001 >nul
"%APP_PY%" -X utf8 -B "%~dp0launch.py" local
if errorlevel 1 pause
endlocal
