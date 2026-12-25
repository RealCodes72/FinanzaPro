@echo off
title FinanzaPro - Link Publico (Cloudflare Tunnel)
echo ============================================================
echo   Abriendo link publico HTTPS para compartir con amigos...
echo   (Asegurate de tener abierto 1-Iniciar-FinanzaPro.bat)
echo ============================================================
echo.
"C:\Users\venen\.local\bin\cloudflared.exe" tunnel --url http://localhost:3000
pause
