@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke - logs de todos los contenedores
REM Todos los logs en una sola ventana; cada linea lleva el nombre de su contenedor. Ctrl+C para salir.
docker compose -f docker-compose.demo.yml logs -f --tail 20 frontend gateway auth inventory clients orders payments graphql mail-sandbox servipag-sandbox mysql
