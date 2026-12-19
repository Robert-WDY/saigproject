@echo off
cd /d "%~dp0"
set PYTHONUTF8=1
python server.py 8811 --open
if errorlevel 1 pause
