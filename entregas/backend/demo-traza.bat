@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke - seguir una llamada por todos los contenedores
echo En el navegador: Inspeccionar - Red - clic en la llamada - Encabezados de respuesta - X-Correlation-Id
set /p CID=Pega el X-Correlation-Id (bastan los primeros 8 caracteres): 
set CID=%CID:~0,8%
echo.
for %%c in (fk-gateway fk-auth fk-inventory) do (
  echo ===================== %%c =====================
  docker logs %%c 2>&1 | findstr /C:"cid=%CID%"
  echo.
)
pause
