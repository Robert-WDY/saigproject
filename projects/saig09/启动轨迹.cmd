@echo off
cd /d "%~dp0"
if exist runtime\python.exe (
  runtime\python.exe -B trace_server.py
) else (
  python -B trace_server.py
)
if errorlevel 1 pause
