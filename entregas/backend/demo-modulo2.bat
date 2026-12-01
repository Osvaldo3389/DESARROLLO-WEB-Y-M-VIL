@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke - Demo Modulo 2 (Pedidos + pago + despacho en vivo con gRPC)
echo ================================================================
echo   FUKUSUKE - DEMO MODULO 2: PEDIDOS + PAGO + DESPACHO EN VIVO
echo   cliente compra y paga -^> orders avisa por gRPC -^> la cocina lo ve al instante
echo ================================================================
echo.
where docker >nul 2>nul
if errorlevel 1 ( echo [X] Docker no esta instalado. & pause & exit /b 1 )
docker info >nul 2>nul
if errorlevel 1 ( echo [X] Abre Docker Desktop y espera "Engine running". & pause & exit /b 1 )
if not exist "secrets\gw-auth-token" ( node scripts\gen-secrets.js )
echo Construyendo y levantando los contenedores...
set MODULOS=auth,inventory,clients,orders,payments,graphql
docker compose -f docker-compose.demo.yml --profile productos --profile cuentas --profile pedidos up -d --build
if errorlevel 1 ( echo [X] No se pudieron levantar los contenedores. & pause & exit /b 1 )
echo Esperando que el API Gateway responda...
for /l %%i in (1,1,60) do (
  curl -s -o nul http://localhost:8000/health && goto listo
  ping -n 3 127.0.0.1 >nul
)
:listo
echo.
docker ps --filter "name=fk-" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
echo.
echo ================================================================
echo   Pagina:            http://localhost:8080
echo   Cocina en vivo:    entra como  despacho  y abre Despacho
echo   Pago de prueba:    http://localhost:8090 (Servipag simulado)
echo   Correos:           http://localhost:8025
echo   Usuarios:          demo-cuentas.bat
echo   Prueba automatica: demo-grpc.bat
echo ================================================================
start "" http://localhost:8080
pause
