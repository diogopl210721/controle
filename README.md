# Gestão Ormelez — IEQ Vila Real

Sistema de administração da igreja, da chácara e do CRL, com agenda compartilhada. Dois acessos: Pr. José (consulta e aprova) e Fran (lança e atualiza).

| Parte | Tecnologia | Onde roda | Pasta |
|---|---|---|---|
| Site | Next.js, TypeScript | Vercel | `frontend/` |
| API | .NET 9 (REST) | Render, via Docker | `backend/` |
| Banco e login | PostgreSQL, RLS, Auth | Supabase, projeto CRM Clientes | `supabase/migrations/` |
| Testes | Node e Playwright | GitHub Actions e local | `testes/` |

- [Publicação, contas e domínio](docs/PUBLICACAO.md)
- [Decisões técnicas e regras](docs/DECISOES.md)

## Rodar no computador

Requer .NET SDK 9, Node 22 e PostgreSQL 16 ou mais novo.

```bash
export PGURL_ADMIN=postgres://postgres@127.0.0.1:55432   # um banco local de teste
testes/subir.sh                    # cria o banco de teste e sobe login falso e API
node --test testes/api.test.mjs    # regras financeiras e permissões
cd frontend && cp .env.example .env.local && npm install && npm run dev
```

No `.env.local` de teste use `http://127.0.0.1:54999` (Supabase), `teste` (chave) e `http://127.0.0.1:5080` (API). `testes/tela.py` percorre as telas com os dois perfis. Rode `testes/subir.sh` antes dele, porque ele começa pelo primeiro acesso. Os testes nunca usam o banco de produção.

## API

`GET /health` é público e `POST /entrar` faz o login por telefone. Todo o resto exige `Authorization: Bearer <token>` de um dos dois usuários.

| Área | Consultas | Gravações |
|---|---|---|
| Geral | `/api/eu`, `/api/painel`, `/api/config`, `/api/historico/{tipo}/{id}` | `PUT /api/config/saldo-inicial`, `PUT /api/config/chacara`, `POST /api/estornos` |
| Igreja | `/api/igreja/` + `resumo`, `simulacao`, `entradas`, `despesas`, `projetos` | `POST` entradas, despesas, projetos; `/pagar`, `/status`, `/decisao` (só Pr. José), `/pagamentos` |
| Chácara | `/api/chacara/` + `resumo`, `eventos` | `POST`/`PUT` eventos; `/participantes`, `/cancelar` |
| CRL | `/api/crl/` + `resumo`, `alunos`, `mensalidades`, `entradas`, `despesas` | `POST`/`PUT` alunos e despesas; `/situacao`, `/pagar`; `POST` entradas |
| Agenda e alertas | `/api/agenda`, `/api/notificacoes` | `POST`/`PUT` agenda; `/cancelar`; `POST /api/notificacoes/lidas` |

Listas aceitam `ini`, `fim`, `status`, `busca`, `pagina` e `por_pagina`. Erros voltam como `{ "erro": "mensagem" }`.
