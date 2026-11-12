@echo off
REM Prueba rapida (sin datos ficticios): pedido, pago, boleta PDF, reporte PDF/Excel, bitacora y bases de MongoDB.
REM Requiere Fukusuke corriendo (iniciar.bat en otra ventana).
chcp 65001 >nul
cd /d "%~dp0"
node scripts\humo.js
pause
