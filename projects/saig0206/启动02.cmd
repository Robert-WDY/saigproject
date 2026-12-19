@echo off
cd /d "%~dp0"
runtime\python.exe -B server.py 18626 02
if errorlevel 1 (
 echo If already open, visit http://127.0.0.1:18626/#02
 pause
)
