import { chamar, qs } from './api'
import { CATEGORIA_CRL, data, dataHora, dinheiro, mesAno, numero, SITUACAO, somar, type Reg } from './formato'

export type Tipo = 'texto' | 'dinheiro' | 'data' | 'numero'
export type Secao = { titulo: string; colunas: [string, Tipo][]; linhas: unknown[][]; total?: unknown[] }
export type Relatorio = { titulo: string; periodo: string; resumo: [string, unknown, Tipo][]; secoes: Secao[] }
export const celula = (v: unknown, t: Tipo) => v === null || v === undefined || v === '' ? '' : t === 'dinheiro' ? dinheiro(v) : t === 'data' ? data(String(v)) : t === 'numero' ? numero(v) : String(v)

const LIMITE = 5000
async function tudo(rota: string, f: Reg) { const itens: Reg[] = []; for (let pagina = 1; ; pagina++) { const r = await chamar(rota + qs({ ...f, por_pagina: LIMITE, pagina })); itens.push(...r.itens); if (itens.length >= r.total || !r.itens.length) return itens } }
const sit = (s: string) => SITUACAO[s]?.[0] ?? s

export async function montar(modulo: string, ini: string, fim: string): Promise<Relatorio> {
  const p = { ini, fim }, periodo = `${data(ini)} a ${data(fim)}`
  if (modulo === 'igreja') {
    const [r, e, d, j] = await Promise.all([chamar('/igreja/resumo' + qs(p)), tudo('/igreja/entradas', { ...p, status: 'CONFIRMADA' }), tudo('/igreja/despesas', { ...p, status: 'PAGA,PREVISTA,VENCIDA' }), tudo('/igreja/projetos', {})])
    const pagas = d.filter(x => x.situacao === 'PAGA'), abertas = d.filter(x => x.situacao !== 'PAGA')
    return { titulo: 'Relatório da Igreja', periodo, resumo: [['Saldo no início do período', r.saldo_anterior, 'dinheiro'], ['Entradas', r.entradas, 'dinheiro'], ['Despesas pagas', r.despesas_pagas, 'dinheiro'], ['Saldo no fim do período', r.saldo_final, 'dinheiro'], ['Saldo atual', r.saldo, 'dinheiro'], ['Reservado para projetos', r.reservado, 'dinheiro'], ['Saldo livre', r.saldo_livre, 'dinheiro']], secoes: [
      { titulo: 'Entradas', colunas: [['Data', 'data'], ['Observação', 'texto'], ['Valor', 'dinheiro']], linhas: e.map(x => [x.data, x.observacao, x.valor]), total: ['', 'Total', somar(e, 'valor')] },
      { titulo: 'Despesas pagas', colunas: [['Pagamento', 'data'], ['Descrição', 'texto'], ['Valor', 'dinheiro']], linhas: pagas.map(x => [x.data_pagamento, x.descricao, x.valor]), total: ['', 'Total', somar(pagas, 'valor')] },
      { titulo: 'Despesas em aberto', colunas: [['Vencimento', 'data'], ['Descrição', 'texto'], ['Situação', 'texto'], ['Valor', 'dinheiro']], linhas: abertas.map(x => [x.vencimento, x.descricao, sit(x.situacao), x.valor]), total: ['', 'Total', '', somar(abertas, 'valor')] },
      { titulo: 'Projetos', colunas: [['Projeto', 'texto'], ['Situação', 'texto'], ['Valor', 'dinheiro'], ['Pago', 'dinheiro'], ['Reservado', 'dinheiro']], linhas: j.map(x => [x.nome, sit(x.status), x.valor_aprovado ?? x.valor_estimado, x.pago, x.reservado]), total: ['Total', '', '', somar(j, 'pago'), somar(j, 'reservado')] }] }
  }
  if (modulo === 'chacara') {
    const ano = fim.slice(0, 4), [r, ev] = await Promise.all([chamar('/chacara/resumo?ano=' + ano), tudo('/chacara/eventos', { ...p, status: 'REALIZADO,AGENDADO' })]), f = ev.filter(x => x.situacao === 'REALIZADO'), part = f.reduce((t, x) => t + x.participantes, 0)
    return { titulo: 'Relatório da Chácara', periodo, resumo: [['Eventos realizados', f.length, 'numero'], ['Eventos agendados', ev.length - f.length, 'numero'], ['Participantes', part, 'numero'], ['Média por evento', f.length ? part / f.length : 0, 'numero'], ['Receita', somar(f, 'receita'), 'dinheiro'], ['Apurado para José', somar(f, 'total_jose'), 'dinheiro'], ['Apurado para Fran', somar(f, 'total_fran'), 'dinheiro'], [`Meta de ${ano}`, `${numero(r.participantes_ano)} de ${numero(r.meta)} (${numero(r.meta_percentual)}%)`, 'texto']], secoes: [
      { titulo: 'Eventos', colunas: [['Início', 'data'], ['Evento', 'texto'], ['Situação', 'texto'], ['Participantes', 'numero'], ['Preço', 'dinheiro'], ['Receita', 'dinheiro'], ['José', 'dinheiro'], ['Fran', 'dinheiro']], linhas: ev.map(x => [x.data_inicial, x.nome, sit(x.situacao), x.participantes, x.preco, x.receita, x.total_jose, x.total_fran]), total: ['', 'Total realizado', '', part, '', somar(f, 'receita'), somar(f, 'total_jose'), somar(f, 'total_fran')] },
      { titulo: `Evolução da meta em ${ano}`, colunas: [['Mês', 'texto'], ['Eventos', 'numero'], ['Participantes', 'numero'], ['Acumulado', 'numero']], linhas: r.meses.map((m: Reg) => [mesAno(`${ano}-${String(m.mes).padStart(2, '0')}-01`), m.eventos, m.participantes, m.acumulado]) }] }
  }
  const [r, a, m, e, d] = await Promise.all([chamar('/crl/resumo' + qs(p)), tudo('/crl/alunos', { status: 'ATIVO' }), tudo('/crl/mensalidades', { ...p, status: 'ATRASADA,PARCIAL,PREVISTA' }), tudo('/crl/entradas', { ...p, status: 'CONFIRMADA' }), tudo('/crl/despesas', { ...p, status: 'PAGA,PREVISTA,VENCIDA' })]), pagas = d.filter(x => x.situacao === 'PAGA'), abertas = d.filter(x => x.situacao !== 'PAGA')
  return { titulo: 'Relatório do CRL', periodo, resumo: [['Alunos ativos', r.ativos, 'numero'], ['Pagantes', r.pagantes, 'numero'], ['G5', r.g5, 'numero'], ['Saldo no início do período', r.saldo_anterior, 'dinheiro'], ['Entradas', r.entradas, 'dinheiro'], ['Mensalidades recebidas', r.mensalidades, 'dinheiro'], ['Saídas', r.saidas, 'dinheiro'], ['Pago direto ao Pr. José', r.direto_jose, 'dinheiro'], ['Saldo no fim do período', r.saldo_final, 'dinheiro'], ['Mensalidades pendentes', somar(m, 'aberto'), 'dinheiro']], secoes: [
    { titulo: 'Entradas', colunas: [['Data', 'data'], ['Aluno ou origem', 'texto'], ['Descrição', 'texto'], ['Direto ao Pr. José', 'texto'], ['Valor', 'dinheiro']], linhas: e.map(x => [x.data, x.origem, x.descricao, x.direto_jose ? 'Sim' : '', x.valor]), total: ['', 'Total', '', '', somar(e, 'valor')] },
    { titulo: 'Saídas', colunas: [['Pagamento', 'data'], ['Tipo', 'texto'], ['Descrição', 'texto'], ['Destinatário', 'texto'], ['Valor', 'dinheiro']], linhas: pagas.map(x => [x.data_pagamento, CATEGORIA_CRL[x.categoria], x.descricao, x.destinatario, x.valor]), total: ['', 'Total', '', '', somar(pagas, 'valor')] },
    { titulo: 'Despesas em aberto', colunas: [['Vencimento', 'data'], ['Descrição', 'texto'], ['Situação', 'texto'], ['Valor', 'dinheiro']], linhas: abertas.map(x => [x.vencimento, x.descricao, sit(x.situacao), x.valor]), total: ['', 'Total', '', somar(abertas, 'valor')] },
    { titulo: 'Mensalidades pendentes', colunas: [['Vencimento', 'data'], ['Aluno', 'texto'], ['Parcela', 'numero'], ['Situação', 'texto'], ['Em aberto', 'dinheiro']], linhas: m.map(x => [x.vencimento, x.aluno, x.numero, sit(x.situacao), x.aberto]), total: ['', 'Total', '', '', somar(m, 'aberto')] },
    { titulo: 'Alunos ativos', colunas: [['Nome', 'texto'], ['Modalidade', 'texto'], ['Entrada', 'data'], ['Saída prevista', 'data'], ['Mensalidade', 'dinheiro']], linhas: a.map(x => [x.nome, x.modalidade === 'G5' ? 'G5' : 'Pagante', x.data_entrada, x.data_prevista_saida, x.valor_mensal]) }] }
}

const nomeArquivo = (r: Relatorio, ext: string) => `${r.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '')} ${r.periodo.replaceAll('/', '-')}.${ext}`
function baixar(b: Blob, nome: string) { const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000) }

export async function pdf(r: Relatorio) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]), d = new jsPDF({ orientation: r.secoes.some(s => s.colunas.length > 6) ? 'landscape' : 'portrait' })
  d.setFontSize(17).text(r.titulo, 14, 18); d.setFontSize(10).setTextColor(90).text(`Gestão Ormelez · IEQ Vila Real · ${r.periodo}`, 14, 24)
  autoTable(d, { startY: 30, theme: 'plain', body: r.resumo.map(([k, v, t]) => [k, celula(v, t)]), columnStyles: { 0: { cellWidth: 70 }, 1: { fontStyle: 'bold' } }, styles: { fontSize: 10, cellPadding: 1.2 } })
  for (const s of r.secoes) {
    const y = ((d as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY) + 11, novo = y > d.internal.pageSize.getHeight() - 40; if (novo) d.addPage()
    const t = novo ? 18 : y; d.setFontSize(12).setTextColor(20).text(s.titulo, 14, t)
    const al = Object.fromEntries(s.colunas.map(([, k], i) => [i, { halign: k === 'dinheiro' || k === 'numero' ? 'right' as const : 'left' as const }]))
    autoTable(d, { startY: t + 3, head: [s.colunas.map(c => c[0])], body: s.linhas.length ? s.linhas.map(l => l.map((v, i) => celula(v, s.colunas[i][1]))) : [[{ content: 'Nenhum registro no período.', colSpan: s.colunas.length }]], foot: s.total && s.linhas.length ? [s.total.map((v, i) => typeof v === 'string' ? v : celula(v, s.colunas[i][1]))] : undefined, showFoot: 'lastPage',
      columnStyles: al, styles: { fontSize: 9 }, headStyles: { fillColor: [22, 32, 44] }, footStyles: { fillColor: [232, 236, 240], textColor: 20 }, didParseCell: c => { if (c.section !== 'body') c.cell.styles.halign = al[c.column.index]?.halign } })
  }
  const n = d.getNumberOfPages(); for (let i = 1; i <= n; i++) { d.setPage(i); d.setFontSize(8).setTextColor(110).text(`Emitido em ${dataHora(new Date().toISOString())} · página ${i} de ${n}`, 14, d.internal.pageSize.getHeight() - 8) }
  baixar(d.output('blob'), nomeArquivo(r, 'pdf'))
}

export async function excel(r: Relatorio) {
  const { default: E } = await import('exceljs'), w = new E.Workbook(); w.creator = 'Gestão Ormelez'
  const fmt = { dinheiro: '"R$" #,##0.00', data: 'dd/mm/yyyy', numero: '#,##0.##', texto: '@' }, conv = (v: unknown, t: Tipo) => v === null || v === undefined || v === '' ? null : t === 'data' ? new Date(String(v).slice(0, 10) + 'T00:00:00Z') : t === 'texto' ? String(v) : Number(v)
  const a = w.addWorksheet('Resumo'); a.columns = [{ width: 34 }, { width: 26 }]; a.addRow([r.titulo]).font = { bold: true, size: 15 }; a.addRow([r.periodo]); a.addRow([])
  for (const [k, v, t] of r.resumo) { const l = a.addRow([k, conv(v, t)]); l.getCell(2).numFmt = fmt[t]; l.getCell(2).alignment = { horizontal: 'right' }; l.getCell(2).font = { bold: true } }
  for (const s of r.secoes) {
    const f = w.addWorksheet(s.titulo.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] }); f.columns = s.colunas.map(([h, t]) => ({ header: h, width: t === 'texto' ? 30 : 16, style: { numFmt: fmt[t] } })); f.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }; f.getRow(1).eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF16202C' } } })
    for (const l of s.linhas) f.addRow(l.map((v, i) => conv(v, s.colunas[i][1])))
    if (s.linhas.length) { f.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1 + s.linhas.length, column: s.colunas.length } }; if (s.total) { const l = f.addRow([]); s.total.forEach((v, i) => { if (v !== '') l.getCell(i + 1).value = v as string | number }); l.font = { bold: true } } }
  }
  baixar(new Blob([await w.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nomeArquivo(r, 'xlsx'))
}
