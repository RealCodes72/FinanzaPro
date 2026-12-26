@echo off
title FinanzaPro - Publicar Actualizacion
cd /d "%~dp0"

echo ============================================================
echo   FinanzaPro - Compilar, subir a GitHub y publicar en Railway
echo ============================================================
echo.
set /p MSG="Describe brevemente el cambio (Enter para usar mensaje por defecto): "
if "%MSG%"=="" set MSG=Actualizacion FinanzaPro

echo.
echo [1/3] Compilando y verificando errores...
call npm run build
if errorlevel 1 (
  echo.
  echo ERROR: La compilacion fallo. No se subio nada para proteger tu pagina.
  pause
  exit /b 1
)

echo.
echo [2/3] Subiendo cambios a GitHub...
"C:\Program Files\Git\cmd\git.exe" add .
"C:\Program Files\Git\cmd\git.exe" commit -m "%MSG%"
"C:\Program Files\Git\cmd\git.exe" push

echo.
echo [3/3] Publicando en Railway...
call npx --yes @railway/cli up

echo.
echo ============================================================
echo   LISTO! En ~45 segundos veras tu actualizacion en:
echo   https://finanzapro-web-production.up.railway.app
echo ============================================================
pause
