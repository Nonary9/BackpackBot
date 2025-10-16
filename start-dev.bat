@echo off
echo ========================================
echo  Trading Bot - Iniciando Servidor
echo ========================================
echo.
echo Instalando dependencias se necessario...
call npm install
echo.
echo ========================================
echo  Iniciando Backend + Frontend
echo ========================================
echo.
echo Backend: http://localhost:3001
echo Frontend: http://localhost:5173
echo.
echo Pressione Ctrl+C para parar os servidores
echo ========================================
echo.
call npm start


