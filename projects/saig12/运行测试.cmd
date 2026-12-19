@echo off
cd /d "%~dp0"
chcp 65001 >nul
python -B -X utf8 verify_fresh.py
pause
