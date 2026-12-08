# Seas AI - Cloudflare Pages deploy (PowerShell)
#   powershell -ExecutionPolicy Bypass -File .\deploy.ps1

$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot

Write-Host "============================================"
Write-Host "  Seas AI - Cloudflare Pages deploy"
Write-Host "============================================"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "[X] Node.js nahi mila. https://nodejs.org se LTS install karein." -ForegroundColor Red
  exit 1
}
node -v

npx --yes wrangler whoami *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host "[1/3] Cloudflare login (browser khulega, Allow dabayein):"
  npx --yes wrangler login
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[X] Login fail hua." -ForegroundColor Red
    exit 1
  }
} else {
  Write-Host "[1/3] Cloudflare login: pehle se logged in"
}

Write-Host "[2/3] Build (dist-web):"
npm run web:build
if ($LASTEXITCODE -ne 0) {
  Write-Host "[X] Build fail hua." -ForegroundColor Red
  exit 1
}

Write-Host "[3/3] Upload to Cloudflare Pages (project: seas-ai-agent):"
npm run web:deploy
if ($LASTEXITCODE -ne 0) {
  Write-Host "[X] Deploy fail hua." -ForegroundColor Red
  Write-Host "    Yaad rahe: yahan 'npx wrangler deploy' nahi chalana - yeh Pages project hai,"
  Write-Host "    is liye 'npx wrangler pages deploy dist-web --project-name seas-ai-agent' chalta hai."
  exit 1
}

Write-Host ""
Write-Host "[OK] Deploy ho gaya. Check karein:" -ForegroundColor Green
Write-Host "     https://seas-ai-agent.pages.dev/"
Write-Host "     https://seas-ai-agent.pages.dev/api/status"
