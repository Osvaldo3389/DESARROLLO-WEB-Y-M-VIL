@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke E3 - despliegue completo con Vault
echo Despliegue E3: Vault (modo servidor), MySQL, MongoDB, API Gateway, Auth, GraphQL, inventory, orders (gRPC),
echo clients, payments, analytics, audit, frontend y simuladores de Servipag y correo. Requiere Docker Desktop y Node.js.
echo.
node scripts\e3.js desplegar
echo.
pause
