@echo off
setlocal
cd /d "%~dp0"
echo Current T02 with live models: https://projects.wuduoyi.cn/t02/
echo Local evidence guide: http://127.0.0.1:19502/t02/explain.html
echo Local, no model, classic archive: http://127.0.0.1:19502/t02/?classic
echo Keep this window open while using the demo. Press Ctrl+C to stop.
python -S -c "import sys;sys.exit(sys.version_info[:2] < (3,11))" >nul 2>&1
if not errorlevel 1 goto usepython
py -3 -S -c "import sys;sys.exit(sys.version_info[:2] < (3,11))" >nul 2>&1
if not errorlevel 1 goto usepy
echo Cannot find a working Python 3.11 or later. See README.md.
pause
exit /b 1
:usepython
python -S -X utf8 start.py
goto done
:usepy
py -3 -S -X utf8 start.py
:done
if errorlevel 1 pause
endlocal
