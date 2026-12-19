@echo off
setlocal
cd /d "%~dp0"
title T05 - Changji
set "PYTHONIOENCODING=utf-8"
set "PYTHONUTF8=1"
set "PYTHONPATH="
set "PYTHONHOME="
if exist "runtime\python.exe" (
    "runtime\python.exe" -B -X utf8 server.py %*
) else if exist "%LOCALAPPDATA%\Python\pythoncore-3.14-64\python.exe" (
    "%LOCALAPPDATA%\Python\pythoncore-3.14-64\python.exe" -E -s -B -X utf8 server.py %*
) else (
    py -3.14 -E -s -B -X utf8 server.py %*
)
if errorlevel 1 (
    echo.
    echo T05 did not start. Extract the complete Windows x64 package before running.
    pause
)
endlocal
