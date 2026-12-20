-- Gestão Ormelez — 3/3: consultas (rodam com as permissões de quem chama, RLS ativo)
-- e permissões de execução.

create or replace function public.ieq_eu(p jsonb default '{}') returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', id, 'nome', nome, 'perfil', perfil, 'hoje', public.ieq_hoje())
  from public.ieq_usuarios where id = auth.uid() and ativo $$;

create or replace function public.ieq_config(p jsonb default '{}') returns jsonb
language sql stable set search_path = '' as $$ select to_jsonb(c) - 'id' from public.ieq_configuracoes c $$;

-- Projetos com pago, reservado e saldo a pagar (fonte única desses números).
create or replace view public.ieq_v_projetos with (security_invoker = true) as
select p.*, g.pago,
  greatest(coalesce(p.valor_aprovado, p.valor_estimado) - g.pago, 0) as a_pagar,
  case when p.valor_aprovado is not null and p.status in ('APROVADO','EM_EXECUCAO','AGUARDANDO_APROVACAO')
       then greatest(p.valor_aprovado - g.pago, 0) else 0 end as reservado
from public.ieq_igreja_projetos p
cross join lateral (select coalesce(sum(d.valor),0) as pago from public.ieq_igreja_projeto_pagamentos x
  join public.ieq_igreja_despesas d on d.id = x.despesa_id
  where x.projeto_id = p.id and d.estornado_em is null and d.status = 'PAGA') g;

create or replace view public.ieq_v_eventos with (security_invoker = true) as
select e.*, j.valor_por_participante as valor_jose, f.valor_por_participante as valor_fran,
  e.participantes * e.preco as receita,
  e.participantes * j.valor_por_participante as total_jose,
  e.participantes * f.valor_por_participante as total_fran,
  case when e.cancelado_em is not null then 'CANCELADO'
       when e.data_final <= public.ieq_hoje() then 'REALIZADO'
       else 'AGENDADO' end as situacao
from public.ieq_chacara_eventos e
join public.ieq_chacara_distribuicoes j on j.evento_id = e.id and j.beneficiario = 'JOSE'
join public.ieq_chacara_distribuicoes f on f.evento_id = e.id and f.beneficiario = 'FRAN';

create or replace view public.ieq_v_previsoes with (security_invoker = true) as
select r.*, a.nome as aluno, a.status as aluno_status, g.pago, r.valor - g.pago as aberto,
  case when r.cancelada_em is not null then 'CANCELADA'
       when g.pago >= r.valor then 'PAGA'
       when r.vencimento < public.ieq_hoje() then 'ATRASADA'
       when g.pago > 0 then 'PARCIAL'
       else 'PREVISTA' end as situacao
from public.ieq_crl_previsoes r
join public.ieq_crl_alunos a on a.id = r.aluno_id
cross join lateral (select coalesce(sum(e.valor),0) as pago from public.ieq_crl_pagamentos x
  join public.ieq_crl_entradas e on e.id = x.entrada_id where x.previsao_id = r.id and e.estornado_em is null) g;

revoke all on public.ieq_v_projetos, public.ieq_v_eventos, public.ieq_v_previsoes from anon, authenticated;
grant select on public.ieq_v_projetos, public.ieq_v_eventos, public.ieq_v_previsoes to authenticated;

create or replace function public.ieq_despesa_situacao(st text, venc date, estorno timestamptz) returns text
language sql stable set search_path = '' as $$
  select case when estorno is not null and st = 'PAGA' then 'ESTORNADA' when estorno is not null then 'CANCELADA'
    when st = 'PAGA' then 'PAGA' when venc < public.ieq_hoje() then 'VENCIDA' else 'PREVISTA' end $$;

-- Resumos -----------------------------------------------------------------------
create or replace function public.ieq_igreja_resumo(p jsonb default '{}') returns jsonb
language sql stable set search_path = '' as $$
with per as (select coalesce(public.ieq_txt(p,'ini')::date, date_trunc('month', public.ieq_hoje())::date) ini,
    coalesce(public.ieq_txt(p,'fim')::date, (date_trunc('month', public.ieq_hoje()) + interval '1 month - 1 day')::date) fim),
 e as (select coalesce(sum(valor),0) tot, coalesce(sum(valor) filter (where data between ini and fim),0) periodo,
    coalesce(sum(valor) filter (where data < ini),0) antes, coalesce(sum(valor) filter (where data <= fim),0) ate
  from public.ieq_igreja_entradas, per where estornado_em is null),
 d as (select coalesce(sum(valor) filter (where status='PAGA'),0) tot,
    coalesce(sum(valor) filter (where data_pagamento between ini and fim),0) periodo,
    coalesce(sum(valor) filter (where data_pagamento < ini),0) antes, coalesce(sum(valor) filter (where data_pagamento <= fim),0) ate,
    coalesce(sum(valor) filter (where status='PREVISTA'),0) previstas, count(*) filter (where status='PREVISTA') previstas_qtd,
    coalesce(sum(valor) filter (where status='PREVISTA' and coalesce(vencimento, data_lancamento) between ini and fim),0) previstas_periodo,
    coalesce(sum(valor) filter (where status='PREVISTA' and vencimento < public.ieq_hoje()),0) vencidas,
    count(*) filter (where status='PREVISTA' and vencimento < public.ieq_hoje()) vencidas_qtd
  from public.ieq_igreja_despesas, per where estornado_em is null),
 pr as (select coalesce(sum(reservado),0) reservado, count(*) filter (where status='AGUARDANDO_APROVACAO') aguardando,
    coalesce(sum(valor_estimado) filter (where status='AGUARDANDO_APROVACAO'),0) aguardando_valor,
    count(*) filter (where status in ('APROVADO','EM_EXECUCAO')) aprovados,
    coalesce(sum(valor_aprovado) filter (where status in ('APROVADO','EM_EXECUCAO')),0) aprovados_valor from public.ieq_v_projetos),
 c as (select igreja_saldo_inicial, coalesce(igreja_saldo_inicial,0) si from public.ieq_configuracoes)
select jsonb_build_object('ini', ini, 'fim', fim, 'saldo_inicial_informado', igreja_saldo_inicial is not null, 'saldo_inicial', si,
  'saldo', si + e.tot - d.tot, 'entradas', e.periodo, 'despesas_pagas', d.periodo, 'despesas_mes', d.periodo + d.previstas_periodo,
  'previstas', d.previstas, 'previstas_qtd', d.previstas_qtd, 'previstas_periodo', d.previstas_periodo,
  'vencidas', d.vencidas, 'vencidas_qtd', d.vencidas_qtd,
  'reservado', pr.reservado, 'saldo_livre', si + e.tot - d.tot - pr.reservado,
  'projetos_aguardando', pr.aguardando, 'projetos_aguardando_valor', pr.aguardando_valor,
  'projetos_aprovados', pr.aprovados, 'projetos_aprovados_valor', pr.aprovados_valor,
  'saldo_anterior', si + e.antes - d.antes, 'saldo_final', si + e.ate - d.ate,
  'meses', (select jsonb_agg(jsonb_build_object('mes', m::date,
      'entradas', (select coalesce(sum(valor),0) from public.ieq_igreja_entradas where estornado_em is null and data >= m and data < m + interval '1 month'),
      'saidas', (select coalesce(sum(valor),0) from public.ieq_igreja_despesas where estornado_em is null and data_pagamento >= m and data_pagamento < m + interval '1 month')) order by m)
    from generate_series(date_trunc('month', public.ieq_hoje()::timestamp) - interval '5 months', date_trunc('month', public.ieq_hoje()::timestamp), interval '1 month') m),
  'proximos', (select jsonb_agg(jsonb_build_object('mes', m::date,
      'valor', (select coalesce(sum(valor),0) from public.ieq_igreja_despesas where estornado_em is null and status='PREVISTA' and vencimento >= m and vencimento < m + interval '1 month')) order by m)
    from generate_series(date_trunc('month', public.ieq_hoje()::timestamp), date_trunc('month', public.ieq_hoje()::timestamp) + interval '5 months', interval '1 month') m))
from per, e, d, pr, c $$;

create or replace function public.ieq_igreja_simular(p jsonb) returns jsonb
language sql stable set search_path = '' as $$
with r as (select public.ieq_igreja_resumo() j, public.ieq_valor(p,'valor') v),
 n as (select v, (j->>'saldo')::numeric saldo, (j->>'reservado')::numeric reservado, (j->>'previstas')::numeric previstas from r)
select jsonb_build_object('saldo', saldo, 'valor', v, 'saldo_projetado', saldo - v, 'reservado', reservado, 'previstas', previstas,
  'comprometido', reservado + previstas, 'livre_hoje', saldo - reservado, 'livre_apos', saldo - reservado - v,
  'apos_compromissos', saldo - reservado - previstas - v,
  'impacto_percentual', case when saldo > 0 then round(v * 100 / saldo, 1) end) from n $$;

create or replace function public.ieq_chacara_resumo(p jsonb default '{}') returns jsonb
language sql stable set search_path = '' as $$
with b as (select coalesce(public.ieq_txt(p,'ano')::int, extract(year from public.ieq_hoje())::int) ano, public.ieq_hoje() hoje),
 ev as (select v.* from public.ieq_v_eventos v, b where extract(year from data_inicial) = ano and situacao <> 'CANCELADO'),
 t as (select count(*) filter (where situacao='REALIZADO') realizados, count(*) filter (where situacao='AGENDADO') agendados,
   coalesce(sum(participantes) filter (where situacao='REALIZADO'),0) part, coalesce(sum(participantes) filter (where situacao='AGENDADO'),0) part_ag,
   coalesce(sum(receita) filter (where situacao='REALIZADO'),0) receita, coalesce(sum(receita) filter (where situacao='AGENDADO'),0) receita_ag,
   coalesce(sum(total_jose) filter (where situacao='REALIZADO'),0) jose, coalesce(sum(total_fran) filter (where situacao='REALIZADO'),0) fran,
   coalesce(sum(participantes) filter (where situacao='REALIZADO' and date_trunc('month',data_inicial)=date_trunc('month',hoje)),0) part_mes,
   count(*) filter (where date_trunc('month',data_inicial)=date_trunc('month',hoje)) eventos_mes from ev, b)
select jsonb_build_object('ano', ano, 'realizados', realizados, 'agendados', agendados, 'participantes_mes', part_mes, 'participantes_ano', part,
  'participantes_agendados', part_ag, 'media', case when realizados > 0 then round(part::numeric / realizados, 1) else 0 end,
  'meta', chacara_meta_anual, 'meta_percentual', round(part * 100.0 / chacara_meta_anual, 1), 'eventos_mes', eventos_mes, 'meta_eventos_mes', chacara_meta_eventos_mes,
  'receita', receita, 'receita_agendada', receita_ag, 'total_jose', jose, 'total_fran', fran, 'outros', receita - jose - fran,
  'meses', (select jsonb_agg(jsonb_build_object('mes', m, 'eventos', (select count(*) from ev where extract(month from data_inicial)=m),
     'participantes', (select coalesce(sum(participantes),0) from ev where situacao='REALIZADO' and extract(month from data_inicial)=m),
     'acumulado', (select coalesce(sum(participantes),0) from ev where situacao='REALIZADO' and extract(month from data_inicial)<=m)) order by m) from generate_series(1,12) m))
from b, t, public.ieq_configuracoes $$;

create or replace function public.ieq_crl_resumo(p jsonb default '{}') returns jsonb
language sql stable set search_path = '' as $$
with per as (select coalesce(public.ieq_txt(p,'ini')::date, date_trunc('month', public.ieq_hoje())::date) ini,
    coalesce(public.ieq_txt(p,'fim')::date, (date_trunc('month', public.ieq_hoje()) + interval '1 month - 1 day')::date) fim),
 a as (select count(*) ativos, count(*) filter (where modalidade='PAGANTE') pagantes, count(*) filter (where modalidade='G5') g5,
    count(*) filter (where data_prevista_saida <= public.ieq_hoje() + 30) proximos from public.ieq_crl_alunos where status='ATIVO'),
 e as (select coalesce(sum(valor),0) tot, coalesce(sum(valor) filter (where data between ini and fim),0) periodo, coalesce(sum(valor) filter (where data<ini),0) antes,
    coalesce(sum(valor) filter (where data<=fim),0) ate, coalesce(sum(valor) filter (where direto_jose and data between ini and fim),0) direto,
    coalesce(sum(valor) filter (where tipo='MENSALIDADE' and data between ini and fim),0) mensalidades
  from public.ieq_crl_entradas, per where estornado_em is null),
 d as (select coalesce(sum(valor) filter (where status='PAGA'),0) tot, coalesce(sum(valor) filter (where data_pagamento between ini and fim),0) periodo,
    coalesce(sum(valor) filter (where data_pagamento<ini),0) antes, coalesce(sum(valor) filter (where data_pagamento<=fim),0) ate,
    coalesce(sum(valor) filter (where status='PREVISTA'),0) previstas,
    count(*) filter (where status='PREVISTA' and vencimento < public.ieq_hoje()) vencidas_qtd,
    coalesce(sum(valor) filter (where status='PREVISTA' and vencimento < public.ieq_hoje()),0) vencidas
  from public.ieq_crl_despesas, per where estornado_em is null),
 m as (select coalesce(sum(valor) filter (where vencimento between ini and fim),0) prevista,
    coalesce(sum(aberto) filter (where situacao='ATRASADA'),0) atrasadas, count(*) filter (where situacao='ATRASADA') atrasadas_qtd,
    coalesce(sum(aberto) filter (where situacao in ('ATRASADA','PARCIAL','PREVISTA') and vencimento <= fim),0) pendentes,
    count(*) filter (where situacao in ('ATRASADA','PARCIAL','PREVISTA') and vencimento <= fim) pendentes_qtd
  from public.ieq_v_previsoes, per where cancelada_em is null)
select jsonb_build_object('ini', ini, 'fim', fim, 'ativos', ativos, 'pagantes', pagantes, 'g5', g5, 'proximos_saida', proximos,
  'entradas', e.periodo, 'saidas', d.periodo, 'saldo', e.tot - d.tot, 'direto_jose', direto, 'mensalidades', mensalidades,
  'receita_prevista', prevista, 'pendentes', pendentes, 'pendentes_qtd', pendentes_qtd, 'atrasadas', atrasadas, 'atrasadas_qtd', atrasadas_qtd,
  'despesas_previstas', previstas, 'vencidas', vencidas, 'vencidas_qtd', vencidas_qtd, 'saldo_anterior', e.antes - d.antes, 'saldo_final', e.ate - d.ate)
from per, a, e, d, m $$;

-- Listagens paginadas -------------------------------------------------------------
-- p: ini, fim, status, busca, pagina (1..), por_pagina (até 5000)
create or replace function public.ieq_pagina(p jsonb) returns table (lim int, des int, pag int)
language sql immutable set search_path = '' as $$
  select l, l * (g - 1), g from (select least(greatest(coalesce(nullif(p->>'por_pagina','')::int, 20), 1), 5000) l,
    greatest(coalesce(nullif(p->>'pagina','')::int, 1), 1) g) x $$;

create or replace function public.ieq_listar(p jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  t text := p->>'lista'; base text; ordem text; valor text := 'valor'; r jsonb;
  -- nomes de tabela e colunas são fixos abaixo; os filtros entram só por parâmetro
begin
  case t
  when 'igreja_entradas' then
    base := $q$select id, data, valor, observacao, case when estornado_em is null then 'CONFIRMADA' else 'ESTORNADA' end situacao, estorno_motivo,
      data as _d, coalesce(observacao,'') as _b, estornado_em is null as _v, criado_em from public.ieq_igreja_entradas$q$;
    ordem := '_d desc, criado_em desc';
  when 'igreja_despesas' then
    base := $q$select d.id, d.descricao, d.valor, d.data_lancamento, d.vencimento, d.status, d.data_pagamento, d.observacoes, d.estorno_motivo,
      public.ieq_despesa_situacao(d.status, d.vencimento, d.estornado_em) situacao, g.projeto_id,
      coalesce(d.data_pagamento, d.vencimento, d.data_lancamento) as _d, d.descricao || ' ' || coalesce(d.observacoes,'') as _b, d.estornado_em is null as _v, d.criado_em
      from public.ieq_igreja_despesas d left join public.ieq_igreja_projeto_pagamentos g on g.despesa_id = d.id$q$;
    ordem := $q$(situacao='VENCIDA') desc, (situacao='PREVISTA') desc, case when status='PREVISTA' then _d end asc, _d desc, criado_em desc$q$;
  when 'projetos' then
    base := $q$select v.*, v.status as situacao, data_cadastro as _d, v.nome || ' ' || coalesce(v.responsavel,'') as _b, true as _v,
      (select jsonb_agg(jsonb_build_object('decisao', x.decisao, 'valor', x.valor, 'observacao', x.observacao, 'em', x.decidido_em) order by x.id desc)
       from public.ieq_igreja_aprovacoes x where x.projeto_id = v.id) as decisoes,
      (select jsonb_agg(jsonb_build_object('id', d.id, 'data', d.data_pagamento, 'valor', d.valor, 'observacao', d.observacoes, 'estornado', d.estornado_em is not null) order by d.data_pagamento desc)
       from public.ieq_igreja_projeto_pagamentos y join public.ieq_igreja_despesas d on d.id = y.despesa_id where y.projeto_id = v.id) as pagamentos
      from public.ieq_v_projetos v$q$;
    ordem := $q$(situacao='AGUARDANDO_APROVACAO') desc, (situacao in ('EM_EXECUCAO','APROVADO')) desc, criado_em desc$q$;
    valor := 'coalesce(valor_aprovado, valor_estimado)';
  when 'eventos' then
    base := $q$select v.*, data_inicial as _d, v.nome || ' ' || coalesce(grupo,'') || ' ' || coalesce(responsavel,'') as _b, cancelado_em is null as _v from public.ieq_v_eventos v$q$;
    ordem := $q$(situacao='AGENDADO') desc, case when situacao='AGENDADO' then _d end asc, _d desc$q$; valor := 'receita';
  when 'alunos' then
    base := $q$select a.*, a.status as situacao, a.data_entrada as _d, a.nome as _b, true as _v,
      a.status='ATIVO' and a.data_prevista_saida <= public.ieq_hoje() + 30 as perto_saida,
      (select count(*) from public.ieq_v_previsoes r where r.aluno_id=a.id and r.situacao='ATRASADA') as atrasadas from public.ieq_crl_alunos a$q$;
    ordem := $q$(situacao='ATIVO') desc, nome$q$; valor := 'valor_mensal';
  when 'previsoes' then
    base := $q$select v.*, vencimento as _d, aluno as _b, cancelada_em is null as _v from public.ieq_v_previsoes v$q$;
    ordem := '_d, aluno, numero';
  when 'crl_entradas' then
    base := $q$select e.id, e.data, e.valor, e.tipo, e.aluno_id, coalesce(a.nome, e.origem) as origem, e.descricao, e.observacao, e.direto_jose, e.estorno_motivo,
      case when e.estornado_em is null then 'CONFIRMADA' else 'ESTORNADA' end situacao, e.data as _d,
      e.descricao || ' ' || coalesce(a.nome,'') || ' ' || coalesce(e.origem,'') as _b, e.estornado_em is null as _v, e.criado_em
      from public.ieq_crl_entradas e left join public.ieq_crl_alunos a on a.id = e.aluno_id$q$;
    ordem := '_d desc, criado_em desc';
  when 'crl_despesas' then
    base := $q$select d.*, public.ieq_despesa_situacao(d.status, d.vencimento, d.estornado_em) situacao, coalesce(d.data_pagamento, d.vencimento, d.data) as _d,
      d.descricao || ' ' || coalesce(d.destinatario,'') as _b, d.estornado_em is null as _v from public.ieq_crl_despesas d$q$;
    ordem := $q$(situacao='VENCIDA') desc, (situacao='PREVISTA') desc, case when status='PREVISTA' then _d end asc, _d desc, criado_em desc$q$;
  else raise exception 'Lista inválida.';
  end case;
  execute format($q$
    with f as (select * from (%s) b where ($1->>'ini' is null or _d >= ($1->>'ini')::date) and ($1->>'fim' is null or _d <= ($1->>'fim')::date)
        and ($1->>'status' is null or situacao = any (string_to_array($1->>'status', ',')))
        and ($1->>'id' is null or id = ($1->>'id')::uuid)
        and ($1->>'busca' is null or position(lower($1->>'busca') in lower(_b)) > 0)
        and ($1->>'aluno_id' is null or to_jsonb(b)->>'aluno_id' = $1->>'aluno_id')),
      pg as (select f.*, row_number() over (order by %s) as _n from f order by _n limit (select lim from public.ieq_pagina($1)) offset (select des from public.ieq_pagina($1)))
    select jsonb_build_object('itens', coalesce((select jsonb_agg(to_jsonb(pg) - '{_d,_b,_v,_n,criado_por,estornado_por}'::text[] order by _n) from pg), '[]'::jsonb),
      'total', (select count(*) from f), 'soma', (select coalesce(sum(%s) filter (where _v),0) from f),
      'pagina', (select pag from public.ieq_pagina($1)), 'por_pagina', (select lim from public.ieq_pagina($1)))$q$, base, ordem, valor)
  into r using jsonb_strip_nulls(p);
  return r;
end $$;

create or replace function public.ieq_historico_listar(p jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('acao', h.acao, 'em', h.registrado_em, 'usuario', u.nome, 'antes', h.antes, 'depois', h.depois) order by h.id desc), '[]')
  from public.ieq_historico h left join public.ieq_usuarios u on u.id = h.usuario_id
  where h.tabela = p->>'tabela' and h.registro_id = p->>'id' $$;

-- Agenda: compromissos + eventos da chácara (sem cadastrar duas vezes) --------------
create or replace function public.ieq_agenda_listar(p jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.data, x.hora_inicio nulls first, x.titulo), '[]') from (
    select id, 'AGENDA' origem, titulo, categoria, data, data as data_final, to_char(hora_inicio,'HH24:MI') hora_inicio, to_char(hora_fim,'HH24:MI') hora_fim,
      local, responsavel, descricao, observacoes, importante
    from public.ieq_agenda where cancelado_em is null and data between (p->>'ini')::date and (p->>'fim')::date
    union all
    select id, 'EVENTO', nome, 'CHACARA', data_inicial, data_final, null, null, 'Chácara', responsavel, grupo, observacoes, true
    from public.ieq_chacara_eventos where cancelado_em is null and data_inicial <= (p->>'fim')::date and data_final >= (p->>'ini')::date) x $$;

-- Alertas calculados na hora --------------------------------------------------------
create or replace function public.ieq_notificacoes_listar(p jsonb default '{}') returns jsonb
language sql stable set search_path = '' as $$
with h as (select public.ieq_hoje() d), n as (
  select 'venc:i:'||id||':'||vencimento chave, 'IGREJA' modulo, 1 grau, 'Despesa vencida' titulo, descricao texto, valor, vencimento data, '/igreja/despesas?status=VENCIDA' rota
    from public.ieq_igreja_despesas, h where status='PREVISTA' and estornado_em is null and vencimento < d
  union all select 'prox:i:'||id||':'||vencimento, 'IGREJA', 2, 'Despesa perto do vencimento', descricao, valor, vencimento, '/igreja/despesas?status=PREVISTA'
    from public.ieq_igreja_despesas, h where status='PREVISTA' and estornado_em is null and vencimento between d and d+7
  union all select 'venc:c:'||id||':'||vencimento, 'CRL', 1, 'Despesa do CRL vencida', descricao, valor, vencimento, '/crl/saidas?status=VENCIDA'
    from public.ieq_crl_despesas, h where status='PREVISTA' and estornado_em is null and vencimento < d
  union all select 'prox:c:'||id||':'||vencimento, 'CRL', 2, 'Despesa do CRL perto do vencimento', descricao, valor, vencimento, '/crl/saidas?status=PREVISTA'
    from public.ieq_crl_despesas, h where status='PREVISTA' and estornado_em is null and vencimento between d and d+7
  union all select 'proj:a:'||id||':'||valor_estimado, 'IGREJA', 1, 'Projeto aguardando aprovação', nome, valor_estimado, data_cadastro, '/igreja/projetos?status=AGUARDANDO_APROVACAO'
    from public.ieq_igreja_projetos where status='AGUARDANDO_APROVACAO'
  union all select 'proj:d:'||a.id, 'IGREJA', 3, case a.decisao when 'APROVADO' then 'Projeto aprovado' else 'Projeto rejeitado' end, q.nome, a.valor,
      (a.decidido_em at time zone 'America/Sao_Paulo')::date, '/igreja/projetos?id='||q.id
    from public.ieq_igreja_aprovacoes a join public.ieq_igreja_projetos q on q.id=a.projeto_id, h where a.decidido_em > d - 15
  union all select 'evt:'||id||':'||data_inicial, 'CHACARA', 2, 'Evento próximo na chácara', nome, null, data_inicial, '/chacara/eventos'
    from public.ieq_chacara_eventos, h where cancelado_em is null and data_inicial between d and d+15
  union all select 'meta:'||extract(year from d)||':'||f.faixa, 'CHACARA', 3, case when f.faixa=100 then 'Meta anual da chácara alcançada' else 'Meta anual da chácara: '||f.faixa||'% alcançado' end,
      s.part||' de '||c.chacara_meta_anual||' participações', null, d, '/chacara'
    from h, public.ieq_configuracoes c, lateral (select coalesce(sum(participantes),0) part from public.ieq_v_eventos where situacao='REALIZADO' and extract(year from data_inicial)=extract(year from d)) s,
      lateral (select max(x) faixa from unnest(array[25,50,75,100]) x where s.part*100 >= x*c.chacara_meta_anual) f where f.faixa is not null
  union all select 'mens:'||id, 'CRL', case when vencimento < d then 1 else 2 end, case when vencimento < d then 'Mensalidade atrasada' else 'Mensalidade a vencer' end,
      aluno||' — parcela '||numero, aberto, vencimento, '/crl/mensalidades'
    from public.ieq_v_previsoes, h where situacao in ('ATRASADA','PARCIAL','PREVISTA') and vencimento <= d+5
  union all select 'saida:'||id||':'||data_prevista_saida||':'||(data_prevista_saida <= d), 'CRL', case when data_prevista_saida <= d then 1 else 2 end,
      case when data_prevista_saida <= d then 'Aluno completou o período' else 'Aluno perto de completar o período' end, nome, null, data_prevista_saida, '/crl/alunos?id='||id
    from public.ieq_crl_alunos, h where status='ATIVO' and data_prevista_saida <= d+30
  union all select 'ag:'||id||':'||data, categoria, 3, case when data = d then 'Compromisso hoje' else 'Compromisso próximo' end,
      titulo||coalesce(' — '||to_char(hora_inicio,'HH24:MI'),''), null, data, '/agenda?data='||data
    from public.ieq_agenda, h where cancelado_em is null and data between d and d + case when importante then 7 else 2 end)
select jsonb_build_object('nao_lidas', count(*) filter (where l.chave is null),
  'itens', coalesce(jsonb_agg((to_jsonb(n) || jsonb_build_object('lida', l.chave is not null)) order by (l.chave is not null), n.grau, n.data), '[]'))
from n left join public.ieq_notificacoes l on l.chave = n.chave and l.usuario_id = auth.uid() $$;

create or replace function public.ieq_painel(p jsonb default '{}') returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('igreja', public.ieq_igreja_resumo(), 'chacara', public.ieq_chacara_resumo(), 'crl', public.ieq_crl_resumo(),
    'agenda', public.ieq_agenda_listar(jsonb_build_object('ini', public.ieq_hoje(), 'fim', public.ieq_hoje() + 60)),
    'notificacoes', public.ieq_notificacoes_listar()) $$;

-- Execução: nada para anônimos; para logados, só o que o aplicativo usa ---------------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as assinatura, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'ieq\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.assinatura);
    if f.proname not in ('ieq_auditar','ieq_bloquear','ieq_proteger_lancamento','ieq_exigir','ieq_vincular_usuario',
        'ieq_previsoes_gerar','ieq_projeto_pago','ieq_previsao_paga','ieq_data_passada') then
      execute format('grant execute on function %s to authenticated', f.assinatura);
    end if;
  end loop;
end $$;
