-- Gestão Ormelez — 1/3: tabelas, constraints, índices, auditoria e RLS.
-- Todos os objetos usam o prefixo ieq_. Nada fora desse prefixo é alterado.

create or replace function public.ieq_hoje() returns date
language sql stable set search_path = '' as
$$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- 1. Usuários e perfis -------------------------------------------------------
create table public.ieq_usuarios (
  id uuid primary key references auth.users(id) on delete restrict,
  nome text not null check (length(btrim(nome)) > 0),
  perfil text not null check (perfil in ('ADMIN','GESTORA')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  constraint ieq_usuarios_um_por_perfil unique (perfil)  -- só existem dois acessos
);

-- 2. Configurações gerais ----------------------------------------------------
create table public.ieq_configuracoes (
  id smallint primary key default 1 check (id = 1),
  igreja_saldo_inicial numeric(14,2),
  igreja_saldo_inicial_data date,
  chacara_preco numeric(14,2) not null default 95 check (chacara_preco >= 0),
  chacara_valor_jose numeric(14,2) not null default 70 check (chacara_valor_jose >= 0),
  chacara_valor_fran numeric(14,2) not null default 25 check (chacara_valor_fran >= 0),
  chacara_meta_anual integer not null default 2000 check (chacara_meta_anual > 0),
  chacara_meta_eventos_mes integer not null default 2 check (chacara_meta_eventos_mes > 0),
  crl_duracao_meses integer not null default 9 check (crl_duracao_meses between 1 and 36),
  atualizado_em timestamptz not null default now(),
  check (chacara_valor_jose + chacara_valor_fran <= chacara_preco)
);
insert into public.ieq_configuracoes (id) values (1);

-- 3. Igreja --------------------------------------------------------------------
create table public.ieq_igreja_entradas (
  id uuid primary key,
  data date not null,
  valor numeric(14,2) not null check (valor > 0),
  observacao text,
  estornado_em timestamptz, estornado_por uuid references public.ieq_usuarios(id), estorno_motivo text,
  criado_por uuid not null references public.ieq_usuarios(id),
  criado_em timestamptz not null default now(),
  check ((estornado_em is null) = (estorno_motivo is null))
);
create index ieq_igreja_entradas_data on public.ieq_igreja_entradas (data desc);

create table public.ieq_igreja_projetos (
  id uuid primary key,
  nome text not null check (length(btrim(nome)) > 0),
  descricao text,
  responsavel text,
  valor_estimado numeric(14,2) not null check (valor_estimado > 0),
  valor_aprovado numeric(14,2) check (valor_aprovado > 0),
  data_cadastro date not null,
  prazo date,
  observacoes text,
  status text not null default 'EM_ELABORACAO' check (status in
    ('EM_ELABORACAO','AGUARDANDO_APROVACAO','APROVADO','REJEITADO','EM_EXECUCAO','CONCLUIDO')),
  criado_por uuid not null references public.ieq_usuarios(id),
  criado_em timestamptz not null default now(),
  check (status not in ('APROVADO','EM_EXECUCAO','CONCLUIDO') or valor_aprovado is not null)
);
create index ieq_igreja_projetos_status on public.ieq_igreja_projetos (status);

create table public.ieq_igreja_aprovacoes (
  id bigint generated always as identity primary key,
  projeto_id uuid not null references public.ieq_igreja_projetos(id),
  decisao text not null check (decisao in ('APROVADO','REJEITADO')),
  valor numeric(14,2) not null,
  observacao text,
  decidido_por uuid not null references public.ieq_usuarios(id),
  decidido_em timestamptz not null default now()
);
create index ieq_igreja_aprovacoes_projeto on public.ieq_igreja_aprovacoes (projeto_id);

create table public.ieq_igreja_despesas (
  id uuid primary key,
  descricao text not null check (length(btrim(descricao)) > 0),
  valor numeric(14,2) not null check (valor > 0),
  data_lancamento date not null,
  vencimento date,
  status text not null check (status in ('PREVISTA','PAGA')),
  data_pagamento date,
  observacoes text,
  estornado_em timestamptz, estornado_por uuid references public.ieq_usuarios(id), estorno_motivo text,
  criado_por uuid not null references public.ieq_usuarios(id),
  criado_em timestamptz not null default now(),
  check ((status = 'PAGA') = (data_pagamento is not null)),
  check ((estornado_em is null) = (estorno_motivo is null))
);
create index ieq_igreja_despesas_pagamento on public.ieq_igreja_despesas (data_pagamento desc);
create index ieq_igreja_despesas_vencimento on public.ieq_igreja_despesas (vencimento);

-- O valor pago mora na despesa: o pagamento só faz o vínculo, então o caixa
-- é descontado uma única vez.
create table public.ieq_igreja_projeto_pagamentos (
  despesa_id uuid primary key references public.ieq_igreja_despesas(id),
  projeto_id uuid not null references public.ieq_igreja_projetos(id)
);
create index ieq_igreja_projeto_pagamentos_projeto on public.ieq_igreja_projeto_pagamentos (projeto_id);

-- 4. Chácara -------------------------------------------------------------------
create table public.ieq_chacara_eventos (
  id uuid primary key,
  nome text not null check (length(btrim(nome)) > 0),
  grupo text,
  data_inicial date not null,
  data_final date not null,
  responsavel text,
  participantes integer not null default 0 check (participantes >= 0),
  alimentacao boolean not null default false,
  preco numeric(14,2) not null check (preco >= 0),
  observacoes text,
  cancelado_em timestamptz, cancelado_motivo text,
  criado_por uuid not null references public.ieq_usuarios(id),
  criado_em timestamptz not null default now(),
  check (data_final >= data_inicial)
);
create index ieq_chacara_eventos_datas on public.ieq_chacara_eventos (data_inicial, data_final);

create table public.ieq_chacara_distribuicoes (
  evento_id uuid not null references public.ieq_chacara_eventos(id),
  beneficiario text not null check (beneficiario in ('JOSE','FRAN')),
  valor_por_participante numeric(14,2) not null check (valor_por_participante >= 0),
  primary key (evento_id, beneficiario)
);

-- Cada alteração na quantidade de participantes fica registrada.
create table public.ieq_chacara_participacoes (
  id bigint generated always as identity primary key,
  evento_id uuid not null references public.ieq_chacara_eventos(id),
  quantidade_anterior integer not null,
  quantidade integer not null,
  registrado_por uuid references public.ieq_usuarios(id),
  registrado_em timestamptz not null default now()
);
create index ieq_chacara_participacoes_evento on public.ieq_chacara_participacoes (evento_id);

-- 5. CRL -----------------------------------------------------------------------
create table public.ieq_crl_alunos (
  id uuid primary key,
  nome text not null check (length(btrim(nome)) > 0),
  data_entrada date not null,
  data_prevista_saida date not null,
  data_saida date,
  modalidade text not null check (modalidade in ('PAGANTE','G5')),
  valor_mensal numeric(14,2) not null,
  status text not null default 'ATIVO' check (status in ('ATIVO','CONCLUIDO','DESLIGADO')),
  observacoes text,
  criado_por uuid not null references public.ieq_usuarios(id),
  criado_em timestamptz not null default now(),
  check ((modalidade = 'G5' and valor_mensal = 0) or (modalidade = 'PAGANTE' and valor_mensal > 0)),
  check (data_prevista_saida > data_entrada),
  check (data_saida is null or data_saida >= data_entrada),
  check ((status = 'ATIVO') = (data_saida is null))
);
create index ieq_crl_alunos_status on public.ieq_crl_alunos (status, data_prevista_saida);

create table public.ieq_crl_previsoes (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.ieq_crl_alunos(id),
  numero integer not null check (numero > 0),
  vencimento date not null,
  valor numeric(14,2) not null check (valor > 0),
  cancelada_em timestamptz, cancelada_motivo text,
  unique (aluno_id, numero)
);
create index ieq_crl_previsoes_vencimento on public.ieq_crl_previsoes (vencimento) where cancelada_em is null;

create table public.ieq_crl_entradas (
  id uuid primary key,
  data date not null,
  valor numeric(14,2) not null check (valor > 0),
  tipo text not null check (tipo in ('MENSALIDADE','OUTRA')),
  aluno_id uuid references public.ieq_crl_alunos(id),
  origem text,
  descricao text not null,
  observacao text,
  direto_jose boolean not null default false,
  estornado_em timestamptz, estornado_por uuid references public.ieq_usuarios(id), estorno_motivo text,
  criado_por uuid not null references public.ieq_usuarios(id),
  criado_em timestamptz not null default now(),
  check (tipo <> 'MENSALIDADE' or aluno_id is not null),
  check (aluno_id is not null or origem is not null),
  check ((estornado_em is null) = (estorno_motivo is null))
);
create index ieq_crl_entradas_data on public.ieq_crl_entradas (data desc);
create index ieq_crl_entradas_aluno on public.ieq_crl_entradas (aluno_id);

-- Liga a entrada à mensalidade que ela quita (aceita pagamento parcial).
create table public.ieq_crl_pagamentos (
  entrada_id uuid primary key references public.ieq_crl_entradas(id),
  previsao_id uuid not null references public.ieq_crl_previsoes(id)
);
create index ieq_crl_pagamentos_previsao on public.ieq_crl_pagamentos (previsao_id);

create table public.ieq_crl_despesas (
  id uuid primary key,
  categoria text not null check (categoria in
    ('ENERGIA','COMBUSTIVEL','OPERACIONAL','SALARIO','DIRETO_JOSE','OUTROS')),
  descricao text not null check (length(btrim(descricao)) > 0),
  valor numeric(14,2) not null check (valor > 0),
  data date not null,
  vencimento date,
  status text not null check (status in ('PREVISTA','PAGA')),
  data_pagamento date,
  destinatario text,
  observacao text,
  entrada_id uuid unique references public.ieq_crl_entradas(id),
  estornado_em timestamptz, estornado_por uuid references public.ieq_usuarios(id), estorno_motivo text,
  criado_por uuid not null references public.ieq_usuarios(id),
  criado_em timestamptz not null default now(),
  check ((status = 'PAGA') = (data_pagamento is not null)),
  check ((categoria = 'DIRETO_JOSE') = (entrada_id is not null)),
  check ((estornado_em is null) = (estorno_motivo is null))
);
create index ieq_crl_despesas_pagamento on public.ieq_crl_despesas (data_pagamento desc);
create index ieq_crl_despesas_vencimento on public.ieq_crl_despesas (vencimento);

-- 6. Agenda e notificações -----------------------------------------------------
create table public.ieq_agenda (
  id uuid primary key,
  titulo text not null check (length(btrim(titulo)) > 0),
  categoria text not null check (categoria in ('IGREJA','CHACARA','CRL','GERAIS')),
  data date not null,
  hora_inicio time,
  hora_fim time,
  local text,
  responsavel text,
  descricao text,
  observacoes text,
  importante boolean not null default false,
  cancelado_em timestamptz,
  criado_por uuid not null references public.ieq_usuarios(id),
  criado_em timestamptz not null default now(),
  check (hora_fim is null or (hora_inicio is not null and hora_fim >= hora_inicio))
);
create index ieq_agenda_data on public.ieq_agenda (data) where cancelado_em is null;

-- Os alertas são calculados na hora (nunca ficam velhos). Aqui fica só o "lido".
create table public.ieq_notificacoes (
  usuario_id uuid not null references public.ieq_usuarios(id),
  chave text not null check (length(chave) between 1 and 120),
  lida_em timestamptz not null default now(),
  primary key (usuario_id, chave)
);

-- 7. Histórico de alterações ---------------------------------------------------
create table public.ieq_historico (
  id bigint generated always as identity primary key,
  tabela text not null,
  registro_id text not null,
  acao text not null,
  antes jsonb,
  depois jsonb,
  usuario_id uuid,
  registrado_em timestamptz not null default now()
);
create index ieq_historico_registro on public.ieq_historico (tabela, registro_id, id);

create or replace function public.ieq_auditar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and to_jsonb(new) = to_jsonb(old) then return null; end if;
  insert into public.ieq_historico (tabela, registro_id, acao, antes, depois, usuario_id)
  values (tg_table_name,
          coalesce(case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id', '-'),
          case tg_op when 'INSERT' then 'CRIADO' when 'UPDATE' then 'ALTERADO' else 'REMOVIDO' end,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end,
          auth.uid());
  return null;
end $$;

create or replace function public.ieq_bloquear() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Registros de % não podem ser apagados. Use estorno ou cancelamento.', tg_table_name
    using errcode = 'P0001';
end $$;

-- Lançamento pago ou estornado não muda de valor, data nem descrição.
create or replace function public.ieq_proteger_lancamento() returns trigger
language plpgsql set search_path = '' as $$
declare
  livres text[] := array['estornado_em','estornado_por','estorno_motivo'];
begin
  if old.estornado_em is not null then
    raise exception 'Este lançamento já foi estornado e não pode mais ser alterado.';
  end if;
  if (to_jsonb(old) ->> 'status') is distinct from 'PREVISTA'
     and (to_jsonb(new) - livres) is distinct from (to_jsonb(old) - livres) then
    raise exception 'Lançamento efetivado não pode ser editado. Faça o estorno e lance novamente.';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['ieq_configuracoes','ieq_igreja_entradas','ieq_igreja_projetos','ieq_igreja_despesas',
    'ieq_chacara_eventos','ieq_crl_alunos','ieq_crl_previsoes','ieq_crl_entradas','ieq_crl_despesas','ieq_agenda',
    'ieq_usuarios'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.ieq_auditar()', t||'_auditoria', t);
  end loop;
  foreach t in array array['ieq_igreja_entradas','ieq_igreja_despesas','ieq_igreja_projetos','ieq_igreja_aprovacoes',
    'ieq_igreja_projeto_pagamentos','ieq_chacara_eventos','ieq_crl_alunos','ieq_crl_entradas','ieq_crl_despesas',
    'ieq_crl_pagamentos','ieq_historico'] loop
    execute format('create trigger %I before delete on public.%I for each row execute function public.ieq_bloquear()', t||'_sem_exclusao', t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function public.ieq_bloquear()', t||'_sem_truncate', t);
  end loop;
  foreach t in array array['ieq_igreja_entradas','ieq_igreja_despesas','ieq_crl_entradas','ieq_crl_despesas'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.ieq_proteger_lancamento()', t||'_protecao', t);
  end loop;
end $$;

-- 8. Permissões ------------------------------------------------------------------
-- A autorização vem SEMPRE de ieq_usuarios, nunca de user_metadata.
create or replace function public.ieq_perfil() returns text
language sql stable security definer set search_path = '' as
$$ select perfil from public.ieq_usuarios where id = auth.uid() and ativo $$;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'ieq\_%' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    if t = 'ieq_notificacoes' then
      execute format('create policy ieq_leitura on public.%I for select to authenticated using (usuario_id = (select auth.uid()) and (select public.ieq_perfil()) is not null)', t);
    else
      execute format('create policy ieq_leitura on public.%I for select to authenticated using ((select public.ieq_perfil()) is not null)', t);
    end if;
  end loop;
end $$;
-- Sem políticas de escrita: gravações só pelas funções da migration 2, que
-- conferem o perfil antes de qualquer coisa.
