#!/bin/bash
# Script de inicialização em 1 clique para Linux / macOS

cd "$(dirname "$0")"

echo "================================================================"
echo "   INICIANDO SISTEMA DE CONTROLE DE CAIXA E FLUXO FINANCEIRO"
echo "================================================================"

# Verifica dependências
if [ ! -d "node_modules" ]; then
    echo "[1/3] Primeira execução detectada. Instalando dependências..."
    npm install --no-audit --no-fund
    if [ $? -ne 0 ]; then
        echo "[ERRO] Falha ao instalar pacotes."
        exit 1
    fi
fi

echo "[2/3] Abrindo o painel no navegador padrão..."
(
    sleep 2
    if which xdg-open > /dev/null; then
        xdg-open "http://localhost:3000"
    elif which open > /dev/null; then
        open "http://localhost:3000"
    fi
) &

echo "[3/3] Iniciando o servidor Node.js + SQLite Local..."
echo "Acesse: http://localhost:3000"
node server.js

