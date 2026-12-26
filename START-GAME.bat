@echo off
setlocal
cd /d "%~dp0"
title FameFight Arena - Shorts Browser Game
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install Node.js LTS from https://nodejs.org/ then run this again.
  pause
  exit /b 1
)
if not exist package.json (
  echo package.json missing. Extract the full ZIP before running.
  pause
  exit /b 1
)
if not exist node_modules\vite\bin\vite.js (
  echo Installing game dependencies for first run. Please wait...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo Install failed. Check internet and send a screenshot of this window.
    pause
    exit /b 1
  )
)
echo Starting FameFight Arena...
start "FameFight Arena Server" /min cmd /c "cd /d "%~dp0" && npm run dev -- --host 127.0.0.1"
timeout /t 5 /nobreak >nul
start "" "http://127.0.0.1:5173/?autoplay=1^&stream=1^&shorts=1"
echo Keep the server window running while the game is open or streaming.
pause
