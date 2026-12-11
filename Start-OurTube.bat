@echo off
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo Building OurTube web UI...
  call npm run build
)
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000"
echo Starting OurTube Web App on http://localhost:3000 ...
node server/index.mjs
