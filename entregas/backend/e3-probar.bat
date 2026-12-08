@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke E3 - protocolo de validacion
echo Ejecuta el protocolo E3 (PR01-PR22) desde el frontend y la API. Uso: e3-probar.bat RUN02  [--solo PR01,PR04]
echo Evidencias en evidencias\RUNxx (registro.md, indice.csv, capturas, red, logs, consultas a la BD).
echo.
node scripts\e3.js probar %*
echo.
pause
