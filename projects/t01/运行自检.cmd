@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
set "RUNNER=runtime\python.exe"
if not exist "%RUNNER%" set "RUNNER=python"
"%RUNNER%" -B -X utf8 -u verify_t01_10.py
set "RESULT=%errorlevel%"
pause
exit /b %RESULT%

