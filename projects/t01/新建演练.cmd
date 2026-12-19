@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
set "RUNNER=runtime\python.exe"
if not exist "%RUNNER%" set "RUNNER=python"
"%RUNNER%" -B -X utf8 -u server.py --practice --open
set "RESULT=%errorlevel%"
if not "%RESULT%"=="0" pause
exit /b %RESULT%

