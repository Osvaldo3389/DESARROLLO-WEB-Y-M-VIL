@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke - Demo Modulo 1 (Login + Productos)
echo ================================================================
echo   FUKUSUKE - DEMO MODULO 1: LOGIN + PRODUCTOS (en contenedores)
echo   frontend -^> api-gateway -^> auth-service -^> inventory -^> MySQL
echo ================================================================
echo.
where docker >nul 2>nul
if errorlevel 1 (
  echo [X] Docker no esta instalado en este PC.
  echo     Instala Docker Desktop: https://www.docker.com/products/docker-desktop/
  echo     Al terminar, abre Docker Desktop y vuelve a ejecutar este archivo.
  pause
  exit /b 1
)
docker info >nul 2>nul
if errorlevel 1 (
  echo [X] Docker Desktop no esta encendido.
  echo     Abrelo, espera a que diga "Engine running" y vuelve a ejecutar este archivo.
  pause
  exit /b 1
)
if not exist "secrets\gw-auth-token" (
  echo Generando secretos de desarrollo en la carpeta secrets ...
  node scripts\gen-secrets.js
  if errorlevel 1 ( echo [X] No se pudieron generar los secretos. & pause & exit /b 1 )
)
echo Construyendo y levantando los contenedores (la primera vez descarga imagenes: puede tardar varios minutos)...
echo.
set MODULOS=auth,inventory,clients
docker compose -f docker-compose.demo.yml --profile productos --profile cuentas up -d --build
if errorlevel 1 (
  echo.
  echo [X] No se pudieron levantar los contenedores. Revisa el mensaje de arriba.
  echo     Si dice que el puerto 8000 u 8080 esta ocupado, cierra el programa que lo usa y reintenta.
  pause
  exit /b 1
)
echo.
echo Esperando que el API Gateway responda...
for /l %%i in (1,1,60) do (
  curl -s -o nul http://localhost:8000/health && goto listo
  ping -n 3 127.0.0.1 >nul
)
echo [!] El gateway aun no responde. Revisa: docker logs fk-gateway
pause
exit /b 1
:listo
echo.
docker ps --filter "name=fk-" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
echo.
echo ================================================================
echo   LISTO
echo   Pagina (contenedor frontend):   http://localhost:8080
echo   API Gateway (contenedor):       http://localhost:8000
echo   Correos de prueba (activar cuentas): http://localhost:8025
echo.
echo   Usuarios: admin, dueno, despacho y cliente. Contrasenas: demo-cuentas.bat
echo.
echo   Logs por contenedor:  demo-logs.bat   (una ventana por contenedor)
echo   Prueba de rechazos:   demo-intruso.bat
echo   Seguir una llamada:   demo-traza.bat
echo   Ver la tabla en MySQL: demo-ver-bd.bat
echo   Detener:              demo-detener.bat
echo ================================================================
start "" http://localhost:8080
pause
