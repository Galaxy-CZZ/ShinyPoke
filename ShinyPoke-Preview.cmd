@echo off
cd /d "%~dp0"
if not exist "output\ui-client\index.html" (
  pushd pokerogue-src
  node node_modules\vite\bin\vite.js build --config vite.preview.config.ts
  if errorlevel 1 (
    popd
    pause
    exit /b 1
  )
  popd
)
python tools\ui-preview\serve.py --open
if errorlevel 1 pause
