@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke - cuentas para la demo
node scripts\demo-cuentas.js
pause
