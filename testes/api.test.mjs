// Testes de ponta a ponta da API (API .NET + banco local com RLS). Uso: node --test testes/api.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { randomUUID as id } from 'node:crypto'
const API = process.env.API ?? 'http://127.0.0.1:5080', SB = process.env.SB ?? 'http://127.0.0.1:54999'
const login = async e => (await (await fetch(SB + '/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: e, password: 'teste' }) })).json()).access_token
const trocar = async (e, s) => fetch(SB + '/auth/v1/user', { method: 'PUT', headers: { authorization: 'Bearer ' + await login(e) }, body: JSON.stringify({ password: s }) })
const T = { jose: await login('jose@teste.local'), fran: await login('fran@teste.local'), intruso: await login('intruso@teste.local') }
const ch = quem => async (m, r, b) => { const x = await fetch(API + '/api' + r, { method: m, headers: { ...(quem && { authorization: 'Bearer ' + T[quem] }), 'content-type': 'application/json' }, body: b && JSON.stringify(b) }); return { s: x.status, j: await x.json() } }
const fran = ch('fran'), jose = ch('jose'), ok = async p => { const r = await p; assert.equal(r.s, 200, JSON.stringify(r.j)); return r.j }, nega = async (p, s, re) => { const r = await p; assert.equal(r.s, s, JSON.stringify(r.j)); if (re) assert.match(r.j.erro, re) }
test('senha provisória não abre nenhum dado', async () => {
  for (const q of ['jose', 'fran']) { assert.equal((await ok(ch(q)('GET', '/eu'))).trocar_senha, true); await nega(ch(q)('GET', '/painel'), 403, /Crie a sua senha/) }
  const d = await fetch(SB + '/rest/v1/rpc/ieq_painel', { method: 'POST', headers: { authorization: 'Bearer ' + T.jose }, body: '{}' }).then(r => r.json()); assert.equal(d.igreja, null)
  for (const q of ['jose', 'fran']) { await trocar(q + '@teste.local', 'minha-senha'); assert.equal((await ok(ch(q)('GET', '/eu'))).trocar_senha, false) }
})
const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()), mais = (d, n) => { const x = new Date(d + 'T12:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
const ig = () => ok(jose('GET', '/igreja/resumo')), crl = () => ok(jose('GET', '/crl/resumo'))

test('acesso: sem login, token falso, conta de outro sistema', async () => {
  await nega(ch(null)('GET', '/painel'), 401)
  T.falso = T.fran.slice(0, -4) + 'AAAA'; await nega(ch('falso')('GET', '/painel'), 401)
  await nega(ch('intruso')('GET', '/painel'), 403); await nega(ch('intruso')('POST', '/igreja/entradas', { id: id(), data: hoje, valor: 1 }), 403)
  const direto = await fetch(SB + '/rest/v1/rpc/ieq_painel', { method: 'POST', headers: { authorization: 'Bearer ' + T.intruso }, body: '{}' }).then(r => r.json())
  assert.equal(direto.igreja, null); assert.deepEqual(direto.agenda, [])
})
test('perfis: José não lança, Fran não aprova (API e banco)', async () => {
  await nega(jose('POST', '/igreja/entradas', { id: id(), data: hoje, valor: 10 }), 403); await nega(jose('POST', '/agenda', { id: id(), titulo: 'x', categoria: 'CRL', data: hoje }), 403)
  const direto = await fetch(SB + '/rest/v1/rpc/ieq_igreja_entrada_criar', { method: 'POST', headers: { authorization: 'Bearer ' + T.jose }, body: JSON.stringify({ p: { id: id(), data: hoje, valor: 1 } }) }); assert.equal(direto.status, 403)
  await nega(fran('POST', `/igreja/projetos/${id()}/decisao`, { decisao: 'APROVADO', valor: 1 }), 403)
})
test('igreja: saldo, despesas, idempotência e estorno', async () => {
  await ok(fran('PUT', '/config/saldo-inicial', { igreja_saldo_inicial: '1000.10', igreja_saldo_inicial_data: hoje }))
  const e = { id: id(), data: hoje, valor: '500.20' }; await ok(fran('POST', '/igreja/entradas', e)); await ok(fran('POST', '/igreja/entradas', e))
  const prev = id(), venc = id()
  await ok(fran('POST', '/igreja/despesas', { id: prev, descricao: 'Luz', valor: 200, vencimento: mais(hoje, 5), status: 'PREVISTA' }))
  await ok(fran('POST', '/igreja/despesas', { id: venc, descricao: 'Água', valor: 50, vencimento: mais(hoje, -3), status: 'PREVISTA' }))
  let r = await ig(); assert.equal(r.saldo, 1500.30); assert.equal(r.previstas, 250); assert.equal(r.vencidas, 50); assert.equal(r.vencidas_qtd, 1)
  await ok(fran('POST', `/igreja/despesas/${prev}/pagar`, { data_pagamento: hoje })); r = await ig(); assert.equal(r.saldo, 1300.30); assert.equal(r.despesas_pagas, 200)
  await nega(fran('POST', `/igreja/despesas/${prev}/pagar`, { data_pagamento: hoje }), 422)
  await nega(fran('PUT', `/igreja/despesas/${prev}`, { id: prev, descricao: 'Luz', valor: 1, status: 'PREVISTA' }), 422, /estorno/)
  await ok(fran('POST', '/estornos', { tipo: 'IGREJA_DESPESA', id: prev, motivo: 'valor errado' })); assert.equal((await ig()).saldo, 1500.30)
  await nega(fran('POST', '/estornos', { tipo: 'IGREJA_DESPESA', id: prev, motivo: 'de novo' }), 422)
  const h = await ok(jose('GET', `/historico/igreja-despesas/${prev}`)); assert.equal(h.length, 3); assert.equal(h[0].usuario, 'Fran')
  assert.equal((await ok(fran('GET', '/igreja/despesas?status=ESTORNADA'))).total, 1)
  for (const v of [0, -5, 1.001, 'abc', null]) assert.ok((await fran('POST', '/igreja/entradas', { id: id(), data: hoje, valor: v })).s >= 400)
  await nega(fran('POST', '/igreja/entradas', { id: id(), data: mais(hoje, 2), valor: 5 }), 422, /futuro/)
  const s = await ok(jose('GET', '/igreja/simulacao?valor=300.30')); assert.equal(s.saldo_projetado, 1200); assert.equal((await ig()).saldo, 1500.30)
})
test('projetos: aprovação, reserva, pagamento sem desconto duplo', async () => {
  const p = id(), dados = { id: p, nome: 'Pintura', valor_estimado: 600, enviar: true }; await ok(fran('POST', '/igreja/projetos', dados))
  await nega(fran('POST', `/igreja/projetos/${p}/pagamentos`, { id: id(), data: hoje, valor: 10 }), 422)
  assert.equal((await ig()).reservado, 0); await nega(jose('POST', `/igreja/projetos/${p}/decisao`, { decisao: 'APROVADO', valor: 999 }), 422)
  await ok(jose('POST', `/igreja/projetos/${p}/decisao`, { decisao: 'APROVADO', valor: 600 }))
  let r = await ig(); assert.deepEqual([r.saldo, r.reservado, r.saldo_livre], [1500.30, 600, 900.30])
  const pg = id(); await ok(fran('POST', `/igreja/projetos/${p}/pagamentos`, { id: pg, data: hoje, valor: 250 }))
  r = await ig(); assert.deepEqual([r.saldo, r.reservado, r.saldo_livre], [1250.30, 350, 900.30])
  await nega(fran('POST', `/igreja/projetos/${p}/pagamentos`, { id: id(), data: hoje, valor: 350.01 }), 422)
  let v = (await ok(jose('GET', '/igreja/projetos?id=' + p))).itens[0]; assert.deepEqual([v.pago, v.a_pagar, v.status], [250, 350, 'EM_EXECUCAO'])
  await ok(fran('PUT', `/igreja/projetos/${p}`, { ...dados, valor_estimado: 700 })); v = (await ok(jose('GET', '/igreja/projetos?id=' + p))).itens[0]; assert.deepEqual([v.status, v.reservado], ['AGUARDANDO_APROVACAO', 350])
  await ok(jose('POST', `/igreja/projetos/${p}/decisao`, { decisao: 'APROVADO', valor: 700 })); assert.equal((await ig()).reservado, 450)
  await ok(fran('POST', '/estornos', { tipo: 'IGREJA_DESPESA', id: pg, motivo: 'pago errado' })); r = await ig(); assert.deepEqual([r.saldo, r.reservado, r.saldo_livre], [1500.30, 700, 800.30])
  const q = id(); await ok(fran('POST', '/igreja/projetos', { ...dados, id: q })); await ok(jose('POST', `/igreja/projetos/${q}/decisao`, { decisao: 'REJEITADO', valor: 600, observacao: 'depois' })); assert.equal((await ig()).reservado, 700)
})
test('chácara: distribuição 80 x 95, histórico e participações', async () => {
  const ano = +hoje.slice(0, 4), d = ano + '-01-01', e = { id: id(), nome: 'Retiro', data_inicial: d, data_final: d, participantes: 80, preco: 95, valor_jose: 70, valor_fran: 25 }
  await ok(fran('POST', '/chacara/eventos', e)); await ok(fran('POST', '/chacara/eventos', { ...e, id: id(), participantes: 20, preco: 150, alimentacao: true }))
  await ok(fran('POST', '/chacara/eventos', { ...e, id: id(), data_inicial: ano + 1 + '-02-01', data_final: ano + 1 + '-02-03' }))
  const v = (await ok(jose('GET', '/chacara/eventos?id=' + e.id))).itens[0]; assert.deepEqual([v.receita, v.total_jose, v.total_fran], [7600, 5600, 2000])
  let r = await ok(jose('GET', '/chacara/resumo')); assert.deepEqual([r.participantes_ano, r.receita, r.total_jose, r.total_fran, r.outros, r.media, r.meta_percentual], [100, 10600, 7000, 2500, 1100, 50, 5])
  await ok(fran('PUT', '/config/chacara', { chacara_preco: 120, chacara_valor_jose: 80, chacara_valor_fran: 40 })); assert.equal((await ok(jose('GET', '/chacara/resumo'))).receita, 10600)
  await ok(fran('POST', `/chacara/eventos/${e.id}/participantes`, { participantes: 90 })); assert.equal((await ok(jose('GET', '/chacara/resumo'))).participantes_ano, 110)
  await nega(fran('POST', '/chacara/eventos', { ...e, id: id(), valor_jose: 90 }), 422)
  await ok(fran('PUT', '/config/chacara', { chacara_preco: 95, chacara_valor_jose: 70, chacara_valor_fran: 25 }))
})
test('CRL: nove meses, G5, pagamentos, direto ao Pr. José', async () => {
  const a = { id: id(), nome: 'Aluno Teste', modalidade: 'PAGANTE', valor_mensal: 500, data_entrada: mais(hoje, -40) }; await ok(fran('POST', '/crl/alunos', a))
  let m = (await ok(fran('GET', '/crl/mensalidades?aluno_id=' + a.id))).itens; assert.equal(m.length, 9); assert.equal(m[0].vencimento, a.data_entrada); assert.equal(m.filter(x => x.situacao === 'ATRASADA').length, 2)
  const g = { id: id(), nome: 'Aluno G5', modalidade: 'G5', data_entrada: hoje }; await ok(fran('POST', '/crl/alunos', g)); assert.equal((await ok(fran('GET', '/crl/mensalidades?aluno_id=' + g.id))).total, 0)
  let r = await crl(); assert.deepEqual([r.ativos, r.pagantes, r.g5], [2, 1, 1])
  await ok(fran('POST', '/crl/entradas', { id: id(), data: hoje, valor: 200, previsao_id: m[0].id })); m = (await ok(fran('GET', '/crl/mensalidades?aluno_id=' + a.id))).itens; assert.equal(m[0].aberto, 300)
  await nega(fran('POST', '/crl/entradas', { id: id(), data: hoje, valor: 301, previsao_id: m[0].id }), 422)
  const antes = await crl(), e = id(); await ok(fran('POST', '/crl/entradas', { id: e, data: hoje, valor: 500, previsao_id: m[1].id, direto_jose: true })); r = await crl()
  assert.equal(r.entradas - antes.entradas, 500); assert.equal(r.saidas - antes.saidas, 500); assert.equal(r.saldo, antes.saldo); assert.equal(r.direto_jose, 500)
  const s = (await ok(jose('GET', '/crl/despesas'))).itens.find(x => x.entrada_id === e); assert.equal(s.categoria, 'DIRETO_JOSE'); assert.match(s.descricao, /Pagamento direto ao Pr. José/)
  await ok(fran('POST', '/estornos', { tipo: 'CRL_DESPESA', id: s.id, motivo: 'não ocorreu' })); r = await crl(); assert.equal(r.direto_jose, 0); assert.equal(r.saldo, antes.saldo); assert.equal(r.entradas, antes.entradas)
  await ok(fran('PUT', '/crl/alunos/' + a.id, { ...a, valor_mensal: 600 })); m = (await ok(fran('GET', '/crl/mensalidades?aluno_id=' + a.id))).itens; assert.equal(m[0].valor, 500); assert.equal(m[8].valor, 600)
  await ok(fran('POST', `/crl/alunos/${a.id}/situacao`, { acao: 'PRORROGAR', meses: 2 })); assert.equal((await ok(fran('GET', '/crl/mensalidades?aluno_id=' + a.id))).total, 11)
  await ok(fran('POST', `/crl/alunos/${a.id}/situacao`, { acao: 'CONCLUIDO', data: hoje })); m = (await ok(fran('GET', '/crl/mensalidades?aluno_id=' + a.id))).itens; assert.equal(m.at(-1).situacao, 'CANCELADA'); assert.equal((await crl()).ativos, 1)
  const velho = { id: id(), nome: 'Veterano', modalidade: 'PAGANTE', valor_mensal: 400, data_entrada: mais(hoje, -262), cobrar_desde: hoje }; await ok(fran('POST', '/crl/alunos', velho))
  assert.equal((await ok(fran('GET', '/crl/mensalidades?status=ATRASADA&aluno_id=' + velho.id))).total, 0); assert.equal((await crl()).proximos_saida, 1)
  await ok(fran('POST', '/crl/despesas', { id: id(), categoria: 'SALARIO', descricao: 'Salário', destinatario: 'Colaborador', valor: 1500, vencimento: mais(hoje, 3), status: 'PREVISTA' })); assert.equal((await crl()).despesas_previstas, 1500)
})
test('agenda e notificações', async () => {
  const c = { id: id(), titulo: 'Culto', categoria: 'IGREJA', data: hoje, hora_inicio: '19:00', hora_fim: '21:00' }; await ok(fran('POST', '/agenda', c)); await nega(fran('POST', '/agenda', { ...c, id: id(), hora_fim: '18:00' }), 422)
  const l = await ok(jose('GET', `/agenda?ini=${hoje}&fim=${mais(hoje, 7)}`)); assert.ok(l.some(x => x.id === c.id && x.hora_inicio === '19:00'))
  const n = await ok(jose('GET', '/notificacoes')), t = n.itens.map(x => x.titulo); for (const x of ['Despesa vencida', 'Projeto aprovado', 'Projeto rejeitado', 'Compromisso hoje', 'Aluno perto de completar o período', 'Despesa do CRL perto do vencimento']) assert.ok(t.includes(x), x + ' em ' + t)
  await ok(jose('POST', '/notificacoes/lidas', { chaves: n.itens.map(x => x.chave) })); assert.equal((await ok(jose('GET', '/notificacoes'))).nao_lidas, 0); assert.ok((await ok(fran('GET', '/notificacoes'))).nao_lidas > 0)
  await ok(fran('POST', `/agenda/${c.id}/cancelar`))
})
test('login por telefone', async () => {
  const entrar = (telefone, senha) => fetch(API + '/entrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ telefone, senha }) })
  for (const f of ['(11) 90000-0002', '+55 11 900000002']) { const r = await entrar(f, 'minha-senha'); assert.equal(r.status, 200); T.tel = (await r.json()).access_token; assert.equal((await ok(ch('tel')('GET', '/eu'))).perfil, 'GESTORA') }
  const a = await entrar('11900000001', 'errada'), b = await entrar('11955555555', 'errada'); assert.equal(a.status, 401); assert.equal(await a.text(), await b.text())
  const v = await fetch(SB + '/rest/v1/rpc/ieq_login_email', { method: 'POST', body: JSON.stringify({ p: { telefone: '11900000001', segredo: 'chute' } }) }); assert.equal(await v.json(), null)
  for (let i = 0; i < 9; i++) await entrar('11900000001', 'errada'); assert.equal((await entrar('11900000001', 'minha-senha')).status, 429)
})
