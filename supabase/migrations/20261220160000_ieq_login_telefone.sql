-- Gestão Ormelez — login por telefone e troca obrigatória da senha provisória.
-- A API acha a conta pelo telefone usando um segredo que só ela conhece; o banco guarda
-- apenas o hash. Enquanto a senha for a provisória, ieq_perfil() é nulo e o RLS nega tudo.

create table public.ieq_acessos (
  usuario_id uuid primary key references public.ieq_usuarios(id),
  telefone text not null unique check (telefone ~ '^[1-9][0-9]{9,10}$'),
  senha_provisoria text            -- impressão da senha inicial; deixa de bater quando ela é trocada
);
create table public.ieq_segredos (nome text primary key, hash text not null);
alter table public.ieq_acessos enable row level security;    -- sem políticas: invisíveis pela API
alter table public.ieq_segredos enable row level security;
revoke all on public.ieq_acessos, public.ieq_segredos from public, anon, authenticated;

create or replace function public.ieq_perfil() returns text
language sql stable security definer set search_path = '' as $$
  select u.perfil from public.ieq_usuarios u join auth.users a on a.id = u.id
  where u.id = auth.uid() and u.ativo
    and not exists (select 1 from public.ieq_acessos c where c.usuario_id = u.id and c.senha_provisoria = md5(a.encrypted_password)) $$;

create or replace function public.ieq_eu(p jsonb default '{}') returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'nome', nome, 'perfil', perfil, 'hoje', public.ieq_hoje(), 'trocar_senha', public.ieq_perfil() is null)
  from public.ieq_usuarios where id = auth.uid() and ativo $$;

create or replace function public.ieq_login_email(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('email', a.email)
  from public.ieq_acessos c join public.ieq_usuarios u on u.id = c.usuario_id join auth.users a on a.id = u.id
  where u.ativo and c.telefone = p->>'telefone'
    and exists (select 1 from public.ieq_segredos s where s.nome = 'login_telefone'
      and s.hash = encode(sha256(convert_to(coalesce(p->>'segredo',''), 'UTF8')), 'hex')) $$;

-- Uso administrativo (SQL Editor): libera uma conta já criada no Supabase Auth.
create or replace function public.ieq_cadastrar_acesso(p_email text, p_perfil text, p_nome text, p_telefone text) returns text
language plpgsql security definer set search_path = '' as $$
declare a record; t text := regexp_replace(p_telefone, '\D', '', 'g');
begin
  if length(t) > 11 and left(t, 2) = '55' then t := substr(t, 3); end if;
  select id, encrypted_password s into a from auth.users where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  if a.id is null then raise exception 'Conta não encontrada ou não confirmada: %', p_email; end if;
  insert into public.ieq_usuarios (id, nome, perfil) values (a.id, p_nome, p_perfil);
  insert into public.ieq_acessos values (a.id, t, md5(a.s));
  return p_nome || ' liberado como ' || p_perfil;
end $$;

revoke all on function public.ieq_login_email(jsonb) from public, authenticated;
grant execute on function public.ieq_login_email(jsonb) to anon;
revoke all on function public.ieq_cadastrar_acesso(text, text, text, text) from public, anon, authenticated;
