@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke E3 - detener
echo Detiene el despliegue E3. Con "e3-detener.bat borrar" tambien borra bases, Vault y sus credenciales.
node scripts\e3.js detener %*
echo.
pause
