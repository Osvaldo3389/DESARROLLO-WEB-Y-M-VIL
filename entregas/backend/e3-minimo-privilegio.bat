@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke E3 - minimo privilegio
echo Comprueba AppRoles de Vault, /run/secrets de cada contenedor, usuarios de MySQL y MongoDB y la red.
echo.
node scripts\e3.js privilegios
echo.
pause
