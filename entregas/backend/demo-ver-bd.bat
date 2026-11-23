@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke - tabla productos en el contenedor MySQL
echo Tabla fk_inventory.productos dentro del contenedor fk-mysql:
echo.
docker exec fk-mysql sh -c "MYSQL_PWD=$(cat /run/secrets/db-root) mysql -uroot -t -e \"SELECT nombre, precio, disponible FROM fk_inventory.productos ORDER BY nombre;\""
echo.
pause
