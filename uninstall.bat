@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1" -Uninstall
set "result=%ERRORLEVEL%"
if not "%result%"=="0" echo Setup failed. Close analysis tabs and read the message above.
if /i not "%~1"=="--quiet" pause
exit /b %result%
