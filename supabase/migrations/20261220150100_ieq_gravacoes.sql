-- Gestão Ormelez — 2/3: gravações. Cada função confere o perfil, valida e grava
-- de forma atômica. Todas recebem um único parâmetro jsonb "p".
-- O id vem do aplicativo: reenviar o mesmo lançamento não duplica nada.

create or replace function public.ieq_exigir(perfil_exigido text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare atual text := public.ieq_perfil();
begin
  if atual is null then
    raise exception 'Usuário sem acesso ao Gestão Ormelez.' using errcode = '42501';
  elsif atual <> perfil_exigido then
    raise exception '%', case perfil_exigido when 'ADMIN' then 'Somente o Pr. José pode aprovar ou rejeitar projetos.'
      else 'Somente a Fran pode fazer lançamentos e alterações.' end using errcode = '42501';
  end if;
  return auth.uid();
end $$;

create or replace function public.ieq_txt(p jsonb, campo text) returns text
language sql immutable set search_path = '' as $$ select nullif(btrim(p ->> campo), '') $$;

create or replace function public.ieq_valor(p jsonb, campo text, minimo numeric default 0.01) returns numeric
language plpgsql immutable set search_path = '' as $$
declare v numeric := nullif(btrim(p ->> campo), '')::numeric;
begin
  if v is null or v < minimo then raise exception 'Informe um valor válido.'; end if;
  if v <> round(v, 2) then raise exception 'O valor deve ter no máximo duas casas decimais.'; end if;
  if v >= 1000000000 then raise exception 'Valor acima do limite permitido.'; end if;
  return round(v, 2);
end $$;

create or replace function public.ieq_data_passada(d date, rotulo text) returns date
language plpgsql stable set search_path = '' as $$
begin
  if d is null then raise exception 'Informe a data (%).', rotulo; end if;
  if d > public.ieq_hoje() then raise exception 'A data (%) não pode estar no futuro.', rotulo; end if;
  return d;
end $$;

-- Configurações -----------------------------------------------------------------
create or replace function public.ieq_config_salvar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.ieq_configuracoes;
begin
  perform public.ieq_exigir('GESTORA');
  select * into c from public.ieq_configuracoes where id = 1 for update;
  if p ? 'igreja_saldo_inicial' then
    c.igreja_saldo_inicial := public.ieq_valor(p, 'igreja_saldo_inicial', -999999999);
    c.igreja_saldo_inicial_data := public.ieq_data_passada(public.ieq_txt(p,'igreja_saldo_inicial_data')::date, 'saldo inicial');
  end if;
  if p ? 'chacara_preco' then
    c.chacara_preco := public.ieq_valor(p, 'chacara_preco', 0);
    c.chacara_valor_jose := public.ieq_valor(p, 'chacara_valor_jose', 0);
    c.chacara_valor_fran := public.ieq_valor(p, 'chacara_valor_fran', 0);
    if c.chacara_valor_jose + c.chacara_valor_fran > c.chacara_preco then
      raise exception 'A soma dos valores de José e Fran não pode passar do preço por participante.';
    end if;
  end if;
  update public.ieq_configuracoes set igreja_saldo_inicial = c.igreja_saldo_inicial,
    igreja_saldo_inicial_data = c.igreja_saldo_inicial_data, chacara_preco = c.chacara_preco,
    chacara_valor_jose = c.chacara_valor_jose, chacara_valor_fran = c.chacara_valor_fran, atualizado_em = now()
  where id = 1;
  return jsonb_build_object('ok', true);
end $$;

-- Igreja ------------------------------------------------------------------------
create or replace function public.ieq_igreja_entrada_criar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.ieq_exigir('GESTORA');
begin
  insert into public.ieq_igreja_entradas (id, data, valor, observacao, criado_por)
  values ((p->>'id')::uuid, public.ieq_data_passada(public.ieq_txt(p,'data')::date, 'entrada'),
          public.ieq_valor(p,'valor'), public.ieq_txt(p,'observacao'), u)
  on conflict (id) do nothing;
  return jsonb_build_object('id', p->>'id');
end $$;

create or replace function public.ieq_igreja_despesa_salvar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public.ieq_exigir('GESTORA');
  d public.ieq_igreja_despesas;
  st text := coalesce(public.ieq_txt(p,'status'), 'PREVISTA');
  pg date;
begin
  if public.ieq_txt(p,'descricao') is null then raise exception 'Informe a descrição da despesa.'; end if;
  if st = 'PAGA' then pg := public.ieq_data_passada(public.ieq_txt(p,'data_pagamento')::date, 'pagamento'); end if;
  select * into d from public.ieq_igreja_despesas where id = (p->>'id')::uuid for update;
  if found then
    if not coalesce((p->>'editar')::boolean, false) then return jsonb_build_object('id', d.id); end if;
    if d.status <> 'PREVISTA' or d.estornado_em is not null then
      raise exception 'Só despesas previstas podem ser editadas. Para corrigir uma despesa paga, faça o estorno.';
    end if;
    update public.ieq_igreja_despesas set descricao = public.ieq_txt(p,'descricao'), valor = public.ieq_valor(p,'valor'),
      data_lancamento = coalesce(public.ieq_txt(p,'data_lancamento')::date, d.data_lancamento),
      vencimento = public.ieq_txt(p,'vencimento')::date, status = st, data_pagamento = pg,
      observacoes = public.ieq_txt(p,'observacoes')
    where id = d.id;
  else
    insert into public.ieq_igreja_despesas (id, descricao, valor, data_lancamento, vencimento, status, data_pagamento, observacoes, criado_por)
    values ((p->>'id')::uuid, public.ieq_txt(p,'descricao'), public.ieq_valor(p,'valor'),
      coalesce(public.ieq_txt(p,'data_lancamento')::date, public.ieq_hoje()), public.ieq_txt(p,'vencimento')::date,
      st, pg, public.ieq_txt(p,'observacoes'), u)
    on conflict (id) do nothing;
  end if;
  return jsonb_build_object('id', p->>'id');
end $$;

create or replace function public.ieq_despesa_pagar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n int; dt date;
begin
  perform public.ieq_exigir('GESTORA');
  dt := public.ieq_data_passada(public.ieq_txt(p,'data_pagamento')::date, 'pagamento');
  if p->>'modulo' = 'IGREJA' then
    update public.ieq_igreja_despesas set status = 'PAGA', data_pagamento = dt
    where id = (p->>'id')::uuid and status = 'PREVISTA' and estornado_em is null;
  elsif p->>'modulo' = 'CRL' then
    update public.ieq_crl_despesas set status = 'PAGA', data_pagamento = dt
    where id = (p->>'id')::uuid and status = 'PREVISTA' and estornado_em is null;
  else raise exception 'Módulo inválido.';
  end if;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Esta despesa não está mais em aberto.'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- Estorno (lançamento efetivado) ou cancelamento (despesa prevista).
create or replace function public.ieq_estornar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public.ieq_exigir('GESTORA');
  i uuid := (p->>'id')::uuid;
  m text := public.ieq_txt(p,'motivo');
  par uuid; n int;
begin
  if m is null or length(m) < 3 then raise exception 'Informe o motivo do estorno.'; end if;
  case p->>'tipo'
  when 'IGREJA_ENTRADA' then
    update public.ieq_igreja_entradas set estornado_em = now(), estornado_por = u, estorno_motivo = m where id = i and estornado_em is null;
  when 'IGREJA_DESPESA' then
    update public.ieq_igreja_despesas set estornado_em = now(), estornado_por = u, estorno_motivo = m where id = i and estornado_em is null;
  when 'CRL_ENTRADA' then
    update public.ieq_crl_despesas set estornado_em = now(), estornado_por = u, estorno_motivo = m where entrada_id = i and estornado_em is null;
    update public.ieq_crl_entradas set estornado_em = now(), estornado_por = u, estorno_motivo = m where id = i and estornado_em is null;
  when 'CRL_DESPESA' then
    -- pagamento direto ao Pr. José: entrada e saída são estornadas juntas
    select entrada_id into par from public.ieq_crl_despesas where id = i;
    if par is not null then
      update public.ieq_crl_entradas set estornado_em = now(), estornado_por = u, estorno_motivo = m where id = par and estornado_em is null;
    end if;
    update public.ieq_crl_despesas set estornado_em = now(), estornado_por = u, estorno_motivo = m where id = i and estornado_em is null;
  else raise exception 'Tipo de lançamento inválido.';
  end case;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Lançamento não encontrado ou já estornado.'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- Projetos ----------------------------------------------------------------------
create or replace function public.ieq_projeto_salvar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public.ieq_exigir('GESTORA');
  a public.ieq_igreja_projetos;
  v numeric := public.ieq_valor(p,'valor_estimado');
  enviar boolean := coalesce((p->>'enviar')::boolean, false);
  st text;
begin
  if public.ieq_txt(p,'nome') is null then raise exception 'Informe o nome do projeto.'; end if;
  select * into a from public.ieq_igreja_projetos where id = (p->>'id')::uuid for update;
  if not found then
    insert into public.ieq_igreja_projetos (id, nome, descricao, responsavel, valor_estimado, data_cadastro, prazo, observacoes, status, criado_por)
    values ((p->>'id')::uuid, public.ieq_txt(p,'nome'), public.ieq_txt(p,'descricao'), public.ieq_txt(p,'responsavel'), v,
      coalesce(public.ieq_txt(p,'data_cadastro')::date, public.ieq_hoje()), public.ieq_txt(p,'prazo')::date,
      public.ieq_txt(p,'observacoes'), case when enviar then 'AGUARDANDO_APROVACAO' else 'EM_ELABORACAO' end, u)
    on conflict (id) do nothing;
    return jsonb_build_object('id', p->>'id');
  end if;
  if not coalesce((p->>'editar')::boolean, false) then return jsonb_build_object('id', a.id); end if;
  if a.status = 'CONCLUIDO' then raise exception 'Projeto concluído não pode ser editado.'; end if;
  -- Mudou o valor de um projeto já aprovado: volta para decisão do Pr. José.
  -- A reserva anterior continua valendo até ele decidir.
  st := case
    when a.status in ('APROVADO','EM_EXECUCAO') and v <> a.valor_estimado then 'AGUARDANDO_APROVACAO'
    when a.status in ('EM_ELABORACAO','REJEITADO') and enviar then 'AGUARDANDO_APROVACAO'
    else a.status end;
  update public.ieq_igreja_projetos set nome = public.ieq_txt(p,'nome'), descricao = public.ieq_txt(p,'descricao'),
    responsavel = public.ieq_txt(p,'responsavel'), valor_estimado = v,
    data_cadastro = coalesce(public.ieq_txt(p,'data_cadastro')::date, a.data_cadastro),
    prazo = public.ieq_txt(p,'prazo')::date, observacoes = public.ieq_txt(p,'observacoes'), status = st
  where id = a.id;
  return jsonb_build_object('id', a.id, 'status', st);
end $$;

create or replace function public.ieq_projeto_pago(projeto uuid) returns numeric
language sql stable set search_path = '' as $$
  select coalesce(sum(d.valor), 0) from public.ieq_igreja_projeto_pagamentos g
  join public.ieq_igreja_despesas d on d.id = g.despesa_id
  where g.projeto_id = projeto and d.estornado_em is null and d.status = 'PAGA' $$;

create or replace function public.ieq_projeto_status(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.ieq_igreja_projetos; novo text := p->>'status';
begin
  perform public.ieq_exigir('GESTORA');
  select * into a from public.ieq_igreja_projetos where id = (p->>'id')::uuid for update;
  if not found then raise exception 'Projeto não encontrado.'; end if;
  if (a.status, novo) not in (('EM_ELABORACAO','AGUARDANDO_APROVACAO'), ('REJEITADO','EM_ELABORACAO'),
      ('APROVADO','EM_EXECUCAO'), ('EM_EXECUCAO','CONCLUIDO')) then
    raise exception 'Esta mudança de situação não é permitida.';
  end if;
  update public.ieq_igreja_projetos set status = novo where id = a.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ieq_projeto_decidir(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public.ieq_exigir('ADMIN');
  a public.ieq_igreja_projetos; dec text := p->>'decisao';
begin
  if dec is null or dec not in ('APROVADO','REJEITADO') then raise exception 'Decisão inválida.'; end if;
  select * into a from public.ieq_igreja_projetos where id = (p->>'id')::uuid for update;
  if not found then raise exception 'Projeto não encontrado.'; end if;
  if a.status <> 'AGUARDANDO_APROVACAO' then raise exception 'Este projeto não está aguardando aprovação.'; end if;
  -- Evita aprovar um valor diferente do que estava na tela.
  if p ? 'valor' and (p->>'valor')::numeric <> a.valor_estimado then
    raise exception 'O valor deste projeto mudou. Confira os dados atualizados antes de decidir.';
  end if;
  if dec = 'APROVADO' and a.valor_estimado < public.ieq_projeto_pago(a.id) then
    raise exception 'O valor do projeto é menor que o total já pago.';
  end if;
  insert into public.ieq_igreja_aprovacoes (projeto_id, decisao, valor, observacao, decidido_por)
  values (a.id, dec, a.valor_estimado, public.ieq_txt(p,'observacao'), u);
  update public.ieq_igreja_projetos set status = dec,
    valor_aprovado = case when dec = 'APROVADO' then a.valor_estimado end where id = a.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ieq_projeto_pagar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public.ieq_exigir('GESTORA');
  a public.ieq_igreja_projetos; v numeric := public.ieq_valor(p,'valor'); aberto numeric;
  i uuid := (p->>'id')::uuid; dt date := public.ieq_data_passada(public.ieq_txt(p,'data')::date, 'pagamento');
begin
  select * into a from public.ieq_igreja_projetos where id = (p->>'projeto_id')::uuid for update;
  if not found then raise exception 'Projeto não encontrado.'; end if;
  if exists (select 1 from public.ieq_igreja_despesas where id = i) then return jsonb_build_object('id', i); end if;
  if a.status not in ('APROVADO','EM_EXECUCAO') then raise exception 'Só projetos aprovados recebem pagamentos.'; end if;
  aberto := a.valor_aprovado - public.ieq_projeto_pago(a.id);
  if v > aberto then
    raise exception 'O pagamento é maior que o saldo a pagar do projeto. Atualize o valor do projeto e peça nova aprovação.';
  end if;
  insert into public.ieq_igreja_despesas (id, descricao, valor, data_lancamento, status, data_pagamento, observacoes, criado_por)
  values (i, 'Projeto: ' || a.nome, v, public.ieq_hoje(), 'PAGA', dt, public.ieq_txt(p,'observacao'), u);
  insert into public.ieq_igreja_projeto_pagamentos (despesa_id, projeto_id) values (i, a.id);
  if a.status = 'APROVADO' then update public.ieq_igreja_projetos set status = 'EM_EXECUCAO' where id = a.id; end if;
  return jsonb_build_object('id', i);
end $$;

-- Chácara -----------------------------------------------------------------------
create or replace function public.ieq_evento_salvar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public.ieq_exigir('GESTORA');
  a public.ieq_chacara_eventos; i uuid := (p->>'id')::uuid;
  pr numeric := public.ieq_valor(p,'preco',0); vj numeric := public.ieq_valor(p,'valor_jose',0); vf numeric := public.ieq_valor(p,'valor_fran',0);
  q int := coalesce(public.ieq_txt(p,'participantes')::int, 0);
  di date := public.ieq_txt(p,'data_inicial')::date; df date := coalesce(public.ieq_txt(p,'data_final')::date, public.ieq_txt(p,'data_inicial')::date);
begin
  if public.ieq_txt(p,'nome') is null then raise exception 'Informe o nome do evento.'; end if;
  if di is null then raise exception 'Informe a data inicial.'; end if;
  if df < di then raise exception 'A data final não pode ser anterior à data inicial.'; end if;
  if q < 0 or q > 100000 then raise exception 'Quantidade de participantes inválida.'; end if;
  if vj + vf > pr then raise exception 'A soma dos valores de José e Fran não pode passar do preço por participante.'; end if;
  select * into a from public.ieq_chacara_eventos where id = i for update;
  if found then
    if not coalesce((p->>'editar')::boolean, false) then return jsonb_build_object('id', i); end if;
    if a.cancelado_em is not null then raise exception 'Evento cancelado não pode ser editado.'; end if;
    update public.ieq_chacara_eventos set nome = public.ieq_txt(p,'nome'), grupo = public.ieq_txt(p,'grupo'), data_inicial = di, data_final = df,
      responsavel = public.ieq_txt(p,'responsavel'), participantes = q, alimentacao = coalesce((p->>'alimentacao')::boolean,false),
      preco = pr, observacoes = public.ieq_txt(p,'observacoes') where id = i;
  else
    insert into public.ieq_chacara_eventos (id, nome, grupo, data_inicial, data_final, responsavel, participantes, alimentacao, preco, observacoes, criado_por)
    values (i, public.ieq_txt(p,'nome'), public.ieq_txt(p,'grupo'), di, df, public.ieq_txt(p,'responsavel'), q,
      coalesce((p->>'alimentacao')::boolean,false), pr, public.ieq_txt(p,'observacoes'), u);
  end if;
  if q <> coalesce(a.participantes, 0) then
    insert into public.ieq_chacara_participacoes (evento_id, quantidade_anterior, quantidade, registrado_por) values (i, coalesce(a.participantes,0), q, u);
  end if;
  insert into public.ieq_chacara_distribuicoes values (i,'JOSE',vj), (i,'FRAN',vf)
  on conflict (evento_id, beneficiario) do update set valor_por_participante = excluded.valor_por_participante;
  return jsonb_build_object('id', i);
end $$;

create or replace function public.ieq_evento_participantes(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.ieq_exigir('GESTORA'); a public.ieq_chacara_eventos; q int := public.ieq_txt(p,'participantes')::int;
begin
  if q is null or q < 0 or q > 100000 then raise exception 'Quantidade de participantes inválida.'; end if;
  select * into a from public.ieq_chacara_eventos where id = (p->>'id')::uuid and cancelado_em is null for update;
  if not found then raise exception 'Evento não encontrado ou cancelado.'; end if;
  if q <> a.participantes then
    update public.ieq_chacara_eventos set participantes = q where id = a.id;
    insert into public.ieq_chacara_participacoes (evento_id, quantidade_anterior, quantidade, registrado_por) values (a.id, a.participantes, q, u);
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ieq_evento_cancelar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.ieq_exigir('GESTORA');
  if public.ieq_txt(p,'motivo') is null then raise exception 'Informe o motivo do cancelamento.'; end if;
  update public.ieq_chacara_eventos set cancelado_em = now(), cancelado_motivo = public.ieq_txt(p,'motivo')
  where id = (p->>'id')::uuid and cancelado_em is null;
  if not found then raise exception 'Evento não encontrado ou já cancelado.'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- CRL ---------------------------------------------------------------------------
create or replace function public.ieq_previsao_paga(previsao uuid) returns numeric
language sql stable set search_path = '' as $$
  select coalesce(sum(e.valor), 0) from public.ieq_crl_pagamentos g
  join public.ieq_crl_entradas e on e.id = g.entrada_id
  where g.previsao_id = previsao and e.estornado_em is null $$;

-- Gera as mensalidades de 'de' até 'ate' (número da parcela). A nº 1 vence na
-- data de entrada e as demais no mesmo dia dos meses seguintes.
create or replace function public.ieq_previsoes_gerar(aluno uuid, entrada date, de int, ate int, valor_mensal numeric, cobrar_desde date) returns void
language sql security definer set search_path = '' as $$
  insert into public.ieq_crl_previsoes (aluno_id, numero, vencimento, valor, cancelada_em, cancelada_motivo)
  select aluno, n, (entrada + make_interval(months => n - 1))::date, valor_mensal,
    case when (entrada + make_interval(months => n - 1))::date < cobrar_desde then now() end,
    case when (entrada + make_interval(months => n - 1))::date < cobrar_desde then 'Anterior ao início da cobrança' end
  from generate_series(de, ate) n
  on conflict (aluno_id, numero) do nothing $$;

create or replace function public.ieq_aluno_salvar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public.ieq_exigir('GESTORA');
  a public.ieq_crl_alunos; i uuid := (p->>'id')::uuid;
  mo text := p->>'modalidade'; v numeric; de date := public.ieq_txt(p,'data_entrada')::date; dp date;
  meses int; hoje date := public.ieq_hoje(); tem_pagto boolean; ultima int;
begin
  if public.ieq_txt(p,'nome') is null then raise exception 'Informe o nome do aluno.'; end if;
  if mo is null or mo not in ('PAGANTE','G5') then raise exception 'Escolha a modalidade.'; end if;
  if de is null then raise exception 'Informe a data de entrada.'; end if;
  v := case when mo = 'G5' then 0 else public.ieq_valor(p,'valor_mensal') end;
  select crl_duracao_meses into meses from public.ieq_configuracoes where id = 1;
  dp := coalesce(public.ieq_txt(p,'data_prevista_saida')::date, (de + make_interval(months => meses))::date);
  if dp <= de then raise exception 'A saída prevista deve ser depois da entrada.'; end if;

  select * into a from public.ieq_crl_alunos where id = i for update;
  if not found then
    insert into public.ieq_crl_alunos (id, nome, data_entrada, data_prevista_saida, modalidade, valor_mensal, observacoes, criado_por)
    values (i, public.ieq_txt(p,'nome'), de, dp, mo, v, public.ieq_txt(p,'observacoes'), u);
    if mo = 'PAGANTE' then
      perform public.ieq_previsoes_gerar(i, de, 1, meses, v, coalesce(public.ieq_txt(p,'cobrar_desde')::date, de));
    end if;
    return jsonb_build_object('id', i);
  end if;
  if not coalesce((p->>'editar')::boolean, false) then return jsonb_build_object('id', i); end if;

  tem_pagto := exists (select 1 from public.ieq_crl_previsoes r where r.aluno_id = i and public.ieq_previsao_paga(r.id) > 0);
  if de <> a.data_entrada and tem_pagto then
    raise exception 'A data de entrada não pode mudar porque já há mensalidades pagas.';
  end if;
  if a.status <> 'ATIVO' and (mo <> a.modalidade or v <> a.valor_mensal or de <> a.data_entrada) then
    raise exception 'Aluno fora do programa: só nome e observações podem ser alterados.';
  end if;
  update public.ieq_crl_alunos set nome = public.ieq_txt(p,'nome'), data_entrada = de, data_prevista_saida = dp,
    modalidade = mo, valor_mensal = v, observacoes = public.ieq_txt(p,'observacoes') where id = i;

  if a.status = 'ATIVO' then
    if de <> a.data_entrada then
      update public.ieq_crl_previsoes set vencimento = (de + make_interval(months => numero - 1))::date where aluno_id = i;
    end if;
    if mo = 'G5' and a.modalidade = 'PAGANTE' then
      update public.ieq_crl_previsoes r set cancelada_em = now(), cancelada_motivo = 'Aluno passou para G5'
      where aluno_id = i and cancelada_em is null and vencimento >= hoje and public.ieq_previsao_paga(r.id) = 0;
    elsif mo = 'PAGANTE' and a.modalidade = 'G5' then
      select greatest(meses, coalesce(max(numero),0)) into ultima from public.ieq_crl_previsoes where aluno_id = i;
      perform public.ieq_previsoes_gerar(i, de, 1, ultima, v, hoje);
      update public.ieq_crl_previsoes set cancelada_em = null, cancelada_motivo = null, valor = v
      where aluno_id = i and cancelada_motivo = 'Aluno passou para G5' and vencimento >= hoje;
    elsif v <> a.valor_mensal then
      -- novo valor só nas mensalidades sem pagamento que ainda vão vencer
      update public.ieq_crl_previsoes r set valor = v
      where aluno_id = i and cancelada_em is null and vencimento >= hoje and public.ieq_previsao_paga(r.id) = 0;
    end if;
  end if;
  return jsonb_build_object('id', i);
end $$;

-- A situação do aluno só muda aqui, por confirmação da Fran.
create or replace function public.ieq_aluno_situacao(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.ieq_crl_alunos; ac text := p->>'acao'; dt date := public.ieq_txt(p,'data')::date; m int; ultima int;
begin
  perform public.ieq_exigir('GESTORA');
  select * into a from public.ieq_crl_alunos where id = (p->>'id')::uuid for update;
  if not found then raise exception 'Aluno não encontrado.'; end if;
  if a.status <> 'ATIVO' then raise exception 'Este aluno já saiu do programa.'; end if;
  if ac in ('CONCLUIDO','DESLIGADO') then
    dt := public.ieq_data_passada(dt, 'saída');
    if dt < a.data_entrada then raise exception 'A saída não pode ser anterior à entrada.'; end if;
    update public.ieq_crl_alunos set status = ac, data_saida = dt where id = a.id;
    update public.ieq_crl_previsoes r set cancelada_em = now(), cancelada_motivo = 'Aluno saiu do programa'
    where aluno_id = a.id and cancelada_em is null and vencimento > dt and public.ieq_previsao_paga(r.id) = 0;
  elsif ac = 'PRORROGAR' then
    m := public.ieq_txt(p,'meses')::int;
    if m is null or m not between 1 and 24 then raise exception 'Informe de 1 a 24 meses.'; end if;
    update public.ieq_crl_alunos set data_prevista_saida = (a.data_prevista_saida + make_interval(months => m))::date where id = a.id;
    if a.modalidade = 'PAGANTE' then
      select coalesce(max(numero),0) into ultima from public.ieq_crl_previsoes where aluno_id = a.id;
      perform public.ieq_previsoes_gerar(a.id, a.data_entrada, ultima + 1, ultima + m, a.valor_mensal, a.data_entrada);
    end if;
  else raise exception 'Ação inválida.';
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ieq_crl_entrada_criar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public.ieq_exigir('GESTORA');
  i uuid := (p->>'id')::uuid; v numeric := public.ieq_valor(p,'valor');
  dt date := public.ieq_data_passada(public.ieq_txt(p,'data')::date, 'entrada');
  r public.ieq_crl_previsoes; al uuid := public.ieq_txt(p,'aluno_id')::uuid; nome_aluno text;
  direto boolean := coalesce((p->>'direto_jose')::boolean, false); de text := public.ieq_txt(p,'descricao');
begin
  if public.ieq_txt(p,'previsao_id') is not null then
    select * into r from public.ieq_crl_previsoes where id = (p->>'previsao_id')::uuid for update;
    if not found then raise exception 'Mensalidade não encontrada.'; end if;
    al := r.aluno_id;
  end if;
  if exists (select 1 from public.ieq_crl_entradas where id = i) then return jsonb_build_object('id', i); end if;
  if r.id is not null then
    if r.cancelada_em is not null then raise exception 'Esta mensalidade está cancelada.'; end if;
    if v > r.valor - public.ieq_previsao_paga(r.id) then raise exception 'O pagamento é maior que o valor em aberto desta mensalidade.'; end if;
    de := coalesce(de, 'Mensalidade ' || r.numero);
  end if;
  if al is not null then
    select nome into nome_aluno from public.ieq_crl_alunos where id = al;
    if not found then raise exception 'Aluno não encontrado.'; end if;
  elsif public.ieq_txt(p,'origem') is null then raise exception 'Informe o aluno ou a origem do valor.';
  end if;
  if direto and al is null then raise exception 'Escolha o aluno que pagou diretamente ao Pr. José.'; end if;
  insert into public.ieq_crl_entradas (id, data, valor, tipo, aluno_id, origem, descricao, observacao, direto_jose, criado_por)
  values (i, dt, v, case when r.id is null then 'OUTRA' else 'MENSALIDADE' end, al, public.ieq_txt(p,'origem'),
    coalesce(de, 'Contribuição'), public.ieq_txt(p,'observacao'), direto, u);
  if r.id is not null then insert into public.ieq_crl_pagamentos (entrada_id, previsao_id) values (i, r.id); end if;
  -- Regra obrigatória: pagou direto ao Pr. José → entrada e saída iguais, juntas.
  if direto then
    insert into public.ieq_crl_despesas (id, categoria, descricao, valor, data, status, data_pagamento, destinatario, observacao, entrada_id, criado_por)
    values (gen_random_uuid(), 'DIRETO_JOSE', 'Pagamento direto ao Pr. José — ' || nome_aluno, v, dt, 'PAGA', dt, 'Pr. José', public.ieq_txt(p,'observacao'), i, u);
  end if;
  return jsonb_build_object('id', i);
end $$;

create or replace function public.ieq_crl_despesa_salvar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public.ieq_exigir('GESTORA'); d public.ieq_crl_despesas;
  st text := coalesce(public.ieq_txt(p,'status'),'PREVISTA'); pg date; cat text := coalesce(p->>'categoria','OUTROS');
begin
  if cat = 'DIRETO_JOSE' then raise exception 'Pagamento direto ao Pr. José é lançado pela entrada do aluno.'; end if;
  if public.ieq_txt(p,'descricao') is null then raise exception 'Informe a descrição.'; end if;
  if st = 'PAGA' then pg := public.ieq_data_passada(public.ieq_txt(p,'data_pagamento')::date, 'pagamento'); end if;
  select * into d from public.ieq_crl_despesas where id = (p->>'id')::uuid for update;
  if found then
    if not coalesce((p->>'editar')::boolean, false) then return jsonb_build_object('id', d.id); end if;
    if d.status <> 'PREVISTA' or d.estornado_em is not null then
      raise exception 'Só despesas previstas podem ser editadas. Para corrigir uma despesa paga, faça o estorno.';
    end if;
    update public.ieq_crl_despesas set categoria = cat, descricao = public.ieq_txt(p,'descricao'), valor = public.ieq_valor(p,'valor'),
      data = coalesce(public.ieq_txt(p,'data')::date, d.data), vencimento = public.ieq_txt(p,'vencimento')::date, status = st,
      data_pagamento = pg, destinatario = public.ieq_txt(p,'destinatario'), observacao = public.ieq_txt(p,'observacao') where id = d.id;
  else
    insert into public.ieq_crl_despesas (id, categoria, descricao, valor, data, vencimento, status, data_pagamento, destinatario, observacao, criado_por)
    values ((p->>'id')::uuid, cat, public.ieq_txt(p,'descricao'), public.ieq_valor(p,'valor'), coalesce(public.ieq_txt(p,'data')::date, public.ieq_hoje()),
      public.ieq_txt(p,'vencimento')::date, st, pg, public.ieq_txt(p,'destinatario'), public.ieq_txt(p,'observacao'), u)
    on conflict (id) do nothing;
  end if;
  return jsonb_build_object('id', p->>'id');
end $$;

-- Agenda e notificações ---------------------------------------------------------
create or replace function public.ieq_agenda_salvar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.ieq_exigir('GESTORA');
begin
  if public.ieq_txt(p,'titulo') is null then raise exception 'Informe o título do compromisso.'; end if;
  if public.ieq_txt(p,'data') is null then raise exception 'Informe a data.'; end if;
  if public.ieq_txt(p,'hora_fim') is not null and (public.ieq_txt(p,'hora_inicio') is null
     or public.ieq_txt(p,'hora_fim')::time < public.ieq_txt(p,'hora_inicio')::time) then
    raise exception 'O horário final deve ser depois do horário inicial.';
  end if;
  insert into public.ieq_agenda (id, titulo, categoria, data, hora_inicio, hora_fim, local, responsavel, descricao, observacoes, importante, criado_por)
  values ((p->>'id')::uuid, public.ieq_txt(p,'titulo'), coalesce(p->>'categoria','GERAIS'), (p->>'data')::date, public.ieq_txt(p,'hora_inicio')::time,
    public.ieq_txt(p,'hora_fim')::time, public.ieq_txt(p,'local'), public.ieq_txt(p,'responsavel'), public.ieq_txt(p,'descricao'),
    public.ieq_txt(p,'observacoes'), coalesce((p->>'importante')::boolean,false), u)
  on conflict (id) do update set titulo = excluded.titulo, categoria = excluded.categoria, data = excluded.data, hora_inicio = excluded.hora_inicio,
    hora_fim = excluded.hora_fim, local = excluded.local, responsavel = excluded.responsavel, descricao = excluded.descricao,
    observacoes = excluded.observacoes, importante = excluded.importante
  where ieq_agenda.cancelado_em is null;
  return jsonb_build_object('id', p->>'id');
end $$;

create or replace function public.ieq_agenda_cancelar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.ieq_exigir('GESTORA');
  update public.ieq_agenda set cancelado_em = now() where id = (p->>'id')::uuid and cancelado_em is null;
  if not found then raise exception 'Compromisso não encontrado.'; end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ieq_notificacoes_ler(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if public.ieq_perfil() is null then raise exception 'Usuário sem acesso ao Gestão Ormelez.' using errcode = '42501'; end if;
  if jsonb_array_length(p->'chaves') > 500 then raise exception 'Lista muito grande.'; end if;
  insert into public.ieq_notificacoes (usuario_id, chave)
  select distinct auth.uid(), c from jsonb_array_elements_text(p->'chaves') c on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- Vincula uma conta já criada no Supabase Auth a um dos dois perfis.
-- Uso administrativo (SQL Editor). Nenhum usuário do aplicativo pode chamar.
create or replace function public.ieq_vincular_usuario(p_email text, p_perfil text, p_nome text) returns text
language plpgsql security definer set search_path = '' as $$
declare i uuid;
begin
  select id into i from auth.users where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  if i is null then raise exception 'Conta % não existe ou o e-mail ainda não foi confirmado.', p_email; end if;
  insert into public.ieq_usuarios (id, nome, perfil) values (i, p_nome, p_perfil);
  return p_nome || ' vinculado como ' || p_perfil;
end $$;
