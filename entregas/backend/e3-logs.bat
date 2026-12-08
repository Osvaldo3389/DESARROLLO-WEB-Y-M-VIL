@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke E3 - logs
echo Logs de todos los contenedores del despliegue E3 (Ctrl+C para salir).
docker compose -f docker-compose.e3.yml logs -f --tail 40
echo.
pause
