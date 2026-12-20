#!/usr/bin/env bash
# Recria o banco de teste local do zero. Uso: PGURL_ADMIN=postgres://... testes/banco.sh
set -euo pipefail
cd "$(dirname "$0")/.."
ADMIN=${PGURL_ADMIN:-postgres://postgres@127.0.0.1:55432}
psql "$ADMIN/postgres" -qc 'drop database if exists ormelez_teste' -c 'create database ormelez_teste'
DB="$ADMIN/ormelez_teste"
psql "$DB" -v ON_ERROR_STOP=1 -q -f testes/supabase_local.sql
for m in supabase/migrations/*.sql; do psql "$DB" -v ON_ERROR_STOP=1 -q -1 -f "$m"; done
psql "$DB" -v ON_ERROR_STOP=1 -qAt -c "select public.ieq_vincular_usuario('jose@teste.local','ADMIN','Pr. José','(11) 90000-0001')" -c "select public.ieq_vincular_usuario('fran@teste.local','GESTORA','Fran','+55 11 90000-0002')" -c "insert into public.ieq_segredos values ('login_telefone', encode(sha256('segredo-teste'),'hex'))"
