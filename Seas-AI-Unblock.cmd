@echo off
rem Seas AI - remove the "from the internet" mark from the installer.
rem Windows Smart App Control and SmartScreen block a downloaded installer that
rem carries this mark. Unblocking removes the mark, so the installer runs.
rem Smart App Control itself can only be turned off by you, in Windows Security.
title Seas AI - installer unblock
setlocal

echo.
echo  Seas AI - installer unblock
echo  -----------------------------
echo  This removes the download mark from Seas-AI-*-Setup.exe in Downloads,
echo  Desktop and the current folder. Then it opens Smart App Control settings.
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
 "$dirs = @($env:USERPROFILE + '\Downloads', $env:USERPROFILE + '\Desktop', '%~dp0');" ^
 "$found = 0;" ^
 "foreach ($d in $dirs) { if (Test-Path $d) { Get-ChildItem -LiteralPath $d -Filter 'Seas-AI-*-Setup.exe' -ErrorAction SilentlyContinue | ForEach-Object { Unblock-File -LiteralPath $_.FullName; Write-Host ('  unblocked: ' + $_.FullName); $found++ } } };" ^
 "if ($found -eq 0) { Write-Host '  No Seas-AI-*-Setup.exe found. Copy the installer here and run this file again.' } else { Write-Host ('  ' + $found + ' file(s) unblocked.') }"

echo.
echo  If Windows still says Smart App Control blocked it:
echo    1. Open Windows Security.
echo    2. Go to App and browser control - Smart App Control - Settings.
echo    3. Choose Off. This needs your permission and may need a Windows restart.
echo.
echo  More detail: docs\windows-install.md
echo.
pause
