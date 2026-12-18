@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ========================================
echo   shinypoke
echo ========================================
echo.

REM Always port 8000 - same origin as the dev server, so existing saves
REM carry over. Save data lives in the browser localStorage keyed by origin,
REM so a different port would look like a brand new game.
REM That is why this launcher never falls back to another port.
set PORT=8000
set SERVERKIND=
set SERVERCMD=

netstat -ano | findstr /r /c:":!PORT! .*LISTENING" >nul 2>&1
if not errorlevel 1 (
  echo [x] port !PORT! is already in use.
  echo.
  echo     This launcher always uses port !PORT! on purpose:
  echo     your save lives in the browser, keyed by address.
  echo     A different port would look like a brand new game.
  echo.
  echo     Close whatever is on !PORT! and run this again.
  echo       find it:  netstat -ano ^| findstr :!PORT!
  echo       kill it:  taskkill /f /pid ^<PID^>
  echo.
  pause
  exit /b 1
)

REM ---- pick a runtime ----
py -3 --version >nul 2>&1
if not errorlevel 1 (
  set SERVERKIND=Python
  goto :portok
)

python --version >nul 2>&1
if not errorlevel 1 (
  set SERVERKIND=Python
  goto :portok
)

node --version >nul 2>&1
if not errorlevel 1 (
  set SERVERKIND=Node
  goto :portok
)

set SERVERKIND=PowerShell

:portok
if "!SERVERKIND!"=="Python" set SERVERCMD=python -m http.server !PORT! --bind 127.0.0.1
if "!SERVERKIND!"=="Node" set SERVERCMD=node server.js !PORT!
if "!SERVERKIND!"=="PowerShell" set SERVERCMD=powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1 -Port !PORT!

set URL=http://localhost:!PORT!/

echo [i] engine: !SERVERKIND!
echo [i] url:    !URL!
echo.
echo     Keep this window open while playing.
echo     Press any key to stop the server.
echo.

start "shinypoke-server" /min cmd /c "!SERVERCMD!"

set RETRY=0
:waitport
netstat -ano | findstr /r /c:":!PORT! .*LISTENING" >nul 2>&1
if not errorlevel 1 goto :open
set /a RETRY=!RETRY!+1
if !RETRY! gtr 30 (
  echo [x] server did not start, try opening !URL! manually
  pause
  exit /b 1
)
timeout /t 1 /nobreak >nul
goto :waitport

:open
start "" "!URL!"
echo.
pause >nul

echo [i] stopping server...
taskkill /f /fi "WINDOWTITLE eq shinypoke-server*" >nul 2>&1
exit /b 0
