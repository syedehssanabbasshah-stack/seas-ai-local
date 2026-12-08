# Seas AI deploy launcher — site Cloudflare Pages project "seas-ai-agent" par jati hai.
#   powershell -ExecutionPolicy Bypass -File .\deploy.ps1

$root = Split-Path -Parent $PSScriptRoot
& powershell -ExecutionPolicy Bypass -File (Join-Path $root 'deploy.ps1')
