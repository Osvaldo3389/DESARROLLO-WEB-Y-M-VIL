@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke - prueba del modulo 2 con gRPC
echo Prueba de punta a punta: gRPC rechaza llamadas sin credencial, un cliente compra y paga,
echo la cocina lo recibe al instante por gRPC y despacho lo lleva hasta ENTREGADO.
echo.
docker compose -f docker-compose.demo.yml --profile pruebas run --rm prueba-grpc
echo.
echo Mira los logs de fk-orders (gRPC KitchenOrders) y fk-gateway.
pause
