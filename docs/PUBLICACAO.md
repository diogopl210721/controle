# Publicação

## 1. Banco (Supabase)
Aplique os arquivos de `supabase/migrations/` em ordem. Eles só criam objetos com prefixo `ieq_`.

Depois gere um segredo (`openssl rand -hex 32`), guarde-o na variável `LOGIN_TELEFONE_SEGREDO` da API e grave o hash:

```sql
insert into ieq_segredos values ('login_telefone', encode(sha256('O_SEGREDO'), 'hex'))
on conflict (nome) do update set hash = excluded.hash;
```

## 2. Contas
1. Em Authentication > Users > Add user > Create new user, crie a conta com um e-mail, uma senha provisória e **Auto Confirm User** marcado. O e-mail serve só de identificador interno; use um domínio próprio.
2. No SQL Editor, libere o acesso:

```sql
select ieq_cadastrar_acesso('EMAIL_DA_CONTA', 'GESTORA', 'Fran', 'TELEFONE');
select ieq_cadastrar_acesso('EMAIL_DA_CONTA', 'ADMIN', 'Pr. José', 'TELEFONE');
```

Esqueceu a senha: defina outra na tela Users do Supabase e force uma nova troca com
`update ieq_acessos c set senha_provisoria = md5(a.encrypted_password) from auth.users a where a.id = c.usuario_id and c.telefone = 'TELEFONE';`

## 3. API (Render)
Serviço Docker com pasta `backend`, health check `/health` e as variáveis de `.env.example`. No plano gratuito o serviço dorme após 15 minutos sem uso, e a primeira abertura leva até um minuto. O plano pago elimina a espera.

## 4. Site (Vercel)
Projeto ligado a este repositório, pasta `frontend`, com as variáveis de `frontend/.env.example`. Cada envio para `main` publica.

## 5. Endereço no domínio da igreja
- **ieqvilareal.com.br/controle** (ativo): página de entrada no repositório `app-igreja-vila-real`, pasta `controle/`, que leva ao endereço da Vercel. O GitHub Pages não faz proxy, então a barra do navegador passa a mostrar o endereço final.
- **controle.ieqvilareal.com.br** (falta o DNS): já está no projeto da Vercel e em `CORS_ORIGINS`. No Registro.br, adicione o registro CNAME `controle` apontando para `fdbc52b3b9a03432.vercel-dns-017.com`. Depois, troque o destino na página `controle/`.
