@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Fukusuke E3 - estado
node scripts\e3.js estado
echo.
pause
