@echo off
title FinanzaPro - Servidor Local
cd /d "%~dp0"
echo Iniciando FinanzaPro en http://localhost:3000 ...
start "" http://localhost:3000
npm start
pause
