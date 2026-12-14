@echo off
cd /d "%~dp0"
if not exist node_modules\qrcode\package.json call npm.cmd ci
if errorlevel 1 goto fail
node devices.cjs --open
if not errorlevel 1 exit /b 0
:fail
echo Periksa Node.js, jaringan Wi-Fi dan port 4173.
pause
