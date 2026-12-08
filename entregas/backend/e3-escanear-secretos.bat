@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke E3 - escaneo de secretos
echo Busca los valores de secrets\ y patrones de claves en el repositorio, todo el historial git, los logs y la imagen.
echo.
node scripts\e3.js escanear
echo.
pause
