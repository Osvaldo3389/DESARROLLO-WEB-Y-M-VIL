@echo off
chcp 65001 >nul
cd /d "%~dp0"
REM demo-detener.bat         detiene los contenedores y CONSERVA la base de datos
REM demo-detener.bat borrar  ademas borra la base (la proxima vez parte con la carta real y las cuentas del local)
if /i "%~1"=="borrar" (
  docker compose -f docker-compose.demo.yml --profile productos --profile cuentas --profile pedidos --profile pruebas --profile observabilidad down -v
) else (
  docker compose -f docker-compose.demo.yml --profile productos --profile cuentas --profile pedidos --profile pruebas --profile observabilidad down
)
pause
