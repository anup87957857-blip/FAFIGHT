@echo off
setlocal
cd /d "%~dp0"
title FameFight Arena - Desktop Launcher

echo ==============================================
echo          FAMEFIGHT ARENA - DESKTOP
 echo ==============================================

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install Node.js LTS from https://nodejs.org/ and reopen this file.
  pause
  exit /b 1
)

if not exist package.json (
  echo package.json not found. Please extract the complete ZIP folder first.
  pause
  exit /b 1
)

if not exist node_modules\vite\bin\vite.js (
  echo First-time setup: installing game dependencies. Please wait...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo Dependency installation failed. Check internet connection and send this window's error screenshot.
    pause
    exit /b 1
  )
)

echo Starting FameFight Arena...
start "FameFight Arena Server" /min cmd /c "cd /d "%~dp0" && npm run dev -- --host 127.0.0.1"
timeout /t 5 /nobreak >nul

set "URL=http://127.0.0.1:5173/?autoplay=1&stream=1"
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if exist "%EDGE%" (
  start "" "%EDGE%" --app="%URL%"
) else (
  start "" "%URL%"
)
echo FameFight Arena has been opened. Keep the server window running while you play or stream.
echo Close the game window to stop viewing; close the minimized server window to stop the game server.
endlocal
