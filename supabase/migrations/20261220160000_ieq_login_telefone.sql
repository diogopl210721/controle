-- Gestão Ormelez — login por telefone (além do e-mail), com a mesma senha do Supabase Auth.
-- A API descobre o e-mail pelo telefone usando um segredo que só ela conhece. O banco
-- guarda apenas o hash do segredo, então ninguém consegue consultar e-mails por telefone.

alter table public.ieq_usuarios add column telefone text unique check (telefone ~ '^[1-9][0-9]{9,10}$');

create table public.ieq_segredos (
  nome text primary key,
  hash text not null
);
alter table public.ieq_segredos enable row level security;   -- sem políticas: ninguém lê pela API
revoke all on public.ieq_segredos from public, anon, authenticated;

create or replace function public.ieq_login_email(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('email', a.email)
  from public.ieq_usuarios u join auth.users a on a.id = u.id
  where u.ativo and u.telefone = p->>'telefone'
    and exists (select 1 from public.ieq_segredos s where s.nome = 'login_telefone'
      and s.hash = encode(sha256(convert_to(coalesce(p->>'segredo',''), 'UTF8')), 'hex')) $$;
revoke all on function public.ieq_login_email(jsonb) from public, authenticated;
grant execute on function public.ieq_login_email(jsonb) to anon;

drop function public.ieq_vincular_usuario(text, text, text);
create function public.ieq_vincular_usuario(p_email text, p_perfil text, p_nome text, p_telefone text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare i uuid; t text := nullif(regexp_replace(coalesce(p_telefone,''), '\D', '', 'g'), '');
begin
  if length(t) > 11 and left(t, 2) = '55' then t := substr(t, 3); end if;
  select id into i from auth.users where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  if i is null then raise exception 'Conta % não existe ou o e-mail ainda não foi confirmado.', p_email; end if;
  insert into public.ieq_usuarios (id, nome, perfil, telefone) values (i, p_nome, p_perfil, t)
  on conflict (id) do update set nome = excluded.nome, perfil = excluded.perfil, telefone = excluded.telefone;
  return p_nome || ' vinculado como ' || p_perfil;
end $$;
revoke all on function public.ieq_vincular_usuario(text, text, text, text) from public, anon, authenticated;
