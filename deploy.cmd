@echo off
title Seas AI - Cloudflare Pages deploy
cd /d "%~dp0"

echo ============================================
echo   Seas AI - Cloudflare Pages deploy
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [X] Node.js nahi mila. https://nodejs.org se LTS install karein, phir dobara chalayein.
  pause
  exit /b 1
)
node -v
echo.

call npx --yes wrangler whoami >nul 2>nul
if errorlevel 1 (
  echo [1/3] Cloudflare login ^(browser khulega, Allow dabayein^):
  call npx --yes wrangler login
  if errorlevel 1 (
    echo [X] Login fail hua. Internet / browser check karein.
    pause
    exit /b 1
  )
) else (
  echo [1/3] Cloudflare login: pehle se logged in
)
echo.

echo [2/3] Build ^(dist-web^):
call npm run web:build
if errorlevel 1 (
  echo [X] Build fail hua. Upar wala error dekhein.
  pause
  exit /b 1
)
echo.

echo [3/3] Upload to Cloudflare Pages ^(project: seas-ai-agent^):
call npm run web:deploy
if errorlevel 1 (
  echo.
  echo [X] Deploy fail hua. Upar wala error dekhein.
  echo     Yaad rahe: yahan "npx wrangler deploy" nahi chalana - yeh Pages project hai,
  echo     is liye "npx wrangler pages deploy dist-web --project-name seas-ai-agent" chalta hai.
  pause
  exit /b 1
)

echo.
echo [OK] Deploy ho gaya. Check karein:
echo      https://seas-ai-agent.pages.dev/
echo      https://seas-ai-agent.pages.dev/api/status
echo.
pause
