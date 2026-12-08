@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke E3 - rotacion de una credencial interna (C5)
echo Rota payments-orders-token en Vault mientras un ciclo de compra y pago sigue corriendo: la credencial anterior
echo se acepta solo durante la gracia y despues se rechaza; el pago no se corta. Resultado en evidencias\C5.
echo.
node scripts\e3.js rotacion %*
echo.
pause
