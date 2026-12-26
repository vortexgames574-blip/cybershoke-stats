@echo off
setlocal
cd /d "%~dp0"

where py >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Python Launcher (py.exe) was not found.
  echo Install Python 3.11 or newer from https://www.python.org/downloads/windows/
  echo During installation, enable the Python Launcher.
  pause
  exit /b 1
)

py -3.11 --version >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Python 3.11 was not found. Install Python 3.11 from python.org.
  pause
  exit /b 1
)

if not exist "venv\Scripts\python.exe" (
  echo [1/2] Creating virtual environment...
  py -3.11 -m venv venv
  if errorlevel 1 goto failed
) else (
  echo [1/2] Existing venv found.
)

echo [2/2] Installing parser dependencies...
"venv\Scripts\python.exe" -m pip install --upgrade pip
if errorlevel 1 goto failed
"venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 goto failed
"venv\Scripts\python.exe" -c "from awpy import Demo; print('awpy is ready')"
if errorlevel 1 goto failed

echo.
echo [OK] Python environment is ready. You can run: npm run collect
pause
exit /b 0

:failed
echo.
echo [ERROR] Python setup failed. Check the message above and your internet connection.
pause
exit /b 1
