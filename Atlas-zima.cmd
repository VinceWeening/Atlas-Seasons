@echo off
cd /d "%~dp0"
echo Werkt Atlas Seasons op ZimaOS bij. Typ je ZimaOS-wachtwoord als daarom wordt gevraagd.
echo Daarna opent de app op je telefoon met de nieuwe versie. Op deze pc: http://127.0.0.1:8794
node zima.js %1
pause
