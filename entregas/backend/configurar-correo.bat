@echo off
REM Correos reales con Resend (como ConviData): pide la API key de Resend y el remitente, y manda un correo de prueba.
REM La API key queda solo en secrets\resend-api-key (no se sube a git). Sin API key los correos llegan a http://localhost:8025
chcp 65001 >nul
cd /d "%~dp0"
node scripts\correo.js %*
pause
