@echo off
cd /d "%~dp0"
runtime\python.exe -B -X utf8 -u server.py --clues
if errorlevel 1 pause
