@echo off
setlocal
title Seas AI - setup
cd /d "%~dp0"

echo.
echo   SEAS AI - one-click setup
echo   -------------------------
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   Node.js is not installed.
  echo   Install the LTS build from https://nodejs.org ^(20 or newer^), then run this file again.
  echo.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -p "process.versions.node"') do set NODEVER=%%v
echo   Node.js %NODEVER% found.
echo.

if exist node_modules (
  echo   Dependencies already installed - skipping npm install.
) else (
  echo   Installing dependencies ^(Electron, about 1-2 minutes^)...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo   npm install failed. Check the internet connection and run this file again.
    echo.
    pause
    exit /b 1
  )
)

echo.
echo   Starting Seas AI.
echo   The offline brain ^(Qwen2.5 3B, about 2.1 GB^) downloads by itself the first
echo   time the window opens. No command, no key - leave the window open.
echo.
call npm start
if errorlevel 1 (
  echo.
  echo   The app exited with an error. Run "npm start" in this folder to see the details.
  echo.
  pause
)
endlocal
