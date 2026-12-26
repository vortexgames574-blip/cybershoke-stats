@echo off
chcp 65001 >nul
cd /d "%~dp0"
node refresh-profiles.js
if errorlevel 1 goto failed
echo Profiles updated. No matches downloaded.
pause
exit /b 0
:failed
echo Update stopped. See the message above.
pause
exit /b 1
