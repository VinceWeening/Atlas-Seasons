@echo off
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 (
  echo Installeer Node.js 24 of hoger via https://nodejs.org/
  pause
  exit /b 1
)
set "DATA_DIR=data/local"
set "PORT=8792"
set "HOST=127.0.0.1"
node pair.js
if errorlevel 1 exit /b 1
echo Dit is je lokale installatie met eigen data. Houd dit venster open.
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:8792"
node server.js
pause
