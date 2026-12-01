@echo off
title Sistema de Controle de Caixa - Loja Balcao
cd /d "%~dp0"

echo ================================================================
echo    INICIANDO SISTEMA DE CONTROLE DE CAIXA E FLUXO FINANCEIRO
echo ================================================================
echo.

:: Verifica se a pasta node_modules existe
if not exist "node_modules\" (
    echo [1/3] Primeira execucao detectada. Instalando dependencias locais...
    call npm install --no-audit --no-fund
    if errorlevel 1 (
        echo [ERRO] Falha ao instalar pacotes. Verifique se o Node.js esta instalado.
        pause
        exit /b 1
    )
)

echo [2/3] Abrindo o painel no seu navegador padrao...
:: Aguarda 2 segundos e abre o navegador automaticamente
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000"

echo [3/3] Iniciando o servidor Node.js + SQLite Local...
echo.
echo Para fechar o sistema, basta fechar esta janela.
echo ----------------------------------------------------------------
echo Servidor pronto em: http://localhost:3000
echo ----------------------------------------------------------------
node server.js

pause

