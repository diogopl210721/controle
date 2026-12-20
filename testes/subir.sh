#!/usr/bin/env bash
# Recria o banco e sobe o Supabase falso + API locais. ALVO=net10.0 se não houver o SDK 9.
set -euo pipefail
cd "$(dirname "$0")/.."
pkill -f falso_supabase.mjs || true; pkill -f GestaoOrmelez.Api.dll || true
testes/banco.sh
dotnet build backend -c Release ${ALVO:+-p:AlvoTeste=$ALVO} -v q --nologo
(cd testes && npm i --silent)
nohup node testes/falso_supabase.mjs > /tmp/supabase.log 2>&1 &
DLL=$(ls -t backend/bin/Release/*/GestaoOrmelez.Api.dll | head -1)
SUPABASE_URL=http://127.0.0.1:54999 SUPABASE_PUBLISHABLE_KEY=teste LOGIN_TELEFONE_SEGREDO=segredo-teste CORS_ORIGINS=http://localhost:3000 PORT=5080 nohup dotnet "$DLL" > /tmp/api.log 2>&1 &
for i in $(seq 30); do curl -sf http://127.0.0.1:5080/health >/dev/null && break; sleep 1; done
curl -s http://127.0.0.1:5080/health; echo
