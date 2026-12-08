@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke E3 - restaurar estado inicial
echo Borra los datos de MySQL y MongoDB del despliegue E3 y vuelve a cargar la carta y las cuentas del local.
echo Vault y las versiones de los secretos se conservan.
echo.
node scripts\e3.js restaurar
echo.
pause
