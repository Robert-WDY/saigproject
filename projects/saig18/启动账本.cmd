@echo off
cd /d "%~dp0"
runtime\python.exe -B server.py --open
if errorlevel 1 pause
