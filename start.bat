@echo off
echo ========================================
echo  Trading Bot Dashboard - Iniciando...
echo ========================================
echo.

REM Verificar se node_modules existe
if not exist "node_modules\" (
    echo [1/2] Instalando dependencias...
    call npm install
    echo.
) else (
    echo [OK] Dependencias ja instaladas!
    echo.
)

echo [2/2] Iniciando servidor de desenvolvimento...
echo.
echo Dashboard sera aberto em: http://localhost:5173
echo.
echo Pressione Ctrl+C para parar o servidor
echo ========================================
echo.

call npm run dev

pause

