@echo off
chcp 65001 >nul
cd /d "%~dp0"
REM OPCIONAL: visor web de logs (Dozzle) para ver todos los contenedores en el navegador.
docker compose -f docker-compose.demo.yml --profile observabilidad up -d dozzle
if errorlevel 1 ( echo [X] No se pudo levantar el visor de logs. & pause & exit /b 1 )
start "" http://localhost:9999
