@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke - prueba de rechazos
echo Un contenedor "intruso" dentro de la red interna intenta saltarse la seguridad:
echo   1) llamar directo al backend inventory sin credencial de servicio
echo   2) llamar directo al backend inventory con un secreto falso
echo   3) modificar un producto por el gateway sin iniciar sesion
echo   4) modificar un producto por el gateway con un JWT falsificado
echo.
docker compose -f docker-compose.demo.yml --profile pruebas run --rm intruso
echo.
echo Mira las ventanas de log de fk-inventory, fk-gateway y fk-auth: cada rechazo queda como [RECHAZADO].
pause
