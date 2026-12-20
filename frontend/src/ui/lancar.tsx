'use client'
import { useState, type ReactNode } from 'react'
import { chamar, qs, useApi } from '@/lib/api'
import { CATEGORIA_CRL, data, dinheiro, hoje, type Reg } from '@/lib/formato'
import { emTexto, Formulario, type Campo } from './formulario'

type F = { onFechar: () => void; x?: Reg }
const salvar = (rota: string, x?: Reg) => (v: Reg) => x?.id ? chamar(`${rota}/${x.id}`, v, 'PUT') : chamar(rota, v)
const status: Campo[] = [
  { n: 'status', r: 'Situação', t: 'opcoes', op: [['PREVISTA', 'Prevista (ainda não paga)'], ['PAGA', 'Já foi paga']], obr: true },
  { n: 'vencimento', r: 'Vencimento', t: 'data', meio: true }, { n: 'data_pagamento', r: 'Data do pagamento', t: 'data', obr: true, meio: true, se: v => v.status === 'PAGA' }]
const pagoHoje = (n: string, v: Reg) => n === 'status' ? { ...v, data_pagamento: v.status === 'PAGA' ? hoje() : '' } : v

export const NovaEntrada = ({ onFechar }: F) => <Formulario titulo="Nova entrada da igreja" onFechar={onFechar} inicial={{ data: hoje() }} enviar={salvar('/igreja/entradas')} sucesso="Entrada registrada." campos={[
  { n: 'valor', r: 'Valor', t: 'dinheiro', obr: true }, { n: 'data', r: 'Data', t: 'data', obr: true, max: hoje() }, { n: 'observacao', r: 'Observação' }]} />

export const FormDespesa = ({ onFechar, x }: F) => <Formulario titulo={x ? 'Editar despesa prevista' : 'Nova despesa da igreja'} onFechar={onFechar} aoMudar={pagoHoje} sucesso="Despesa salva."
  inicial={x ? { ...x, valor: emTexto(x.valor) } : { status: 'PREVISTA', data_lancamento: hoje() }} enviar={salvar('/igreja/despesas', x)} campos={[
    { n: 'descricao', r: 'Descrição', obr: true }, { n: 'valor', r: 'Valor', t: 'dinheiro', obr: true }, ...status, { n: 'data_lancamento', r: 'Data do lançamento', t: 'data', meio: true, obr: true }, { n: 'observacoes', r: 'Observações', t: 'area' }]} />

export const FormDespesaCrl = ({ onFechar, x }: F) => <Formulario titulo={x ? 'Editar saída prevista' : 'Nova saída do CRL'} onFechar={onFechar} sucesso="Saída salva." inicial={x ? { ...x, valor: emTexto(x.valor) } : { status: 'PREVISTA', data: hoje() }}
  aoMudar={(n, v) => n === 'categoria' && (!v.descricao || Object.values(CATEGORIA_CRL).includes(v.descricao)) ? { ...v, descricao: v.categoria === 'OUTROS' ? '' : CATEGORIA_CRL[v.categoria] } : pagoHoje(n, v)} enviar={salvar('/crl/despesas', x)} campos={[
    { n: 'categoria', r: 'Tipo', t: 'opcoes', obr: true, op: Object.entries(CATEGORIA_CRL).filter(([k]) => k !== 'DIRETO_JOSE') }, { n: 'descricao', r: 'Descrição', obr: true }, { n: 'valor', r: 'Valor', t: 'dinheiro', obr: true },
    { n: 'destinatario', r: 'Destinatário' }, ...status, { n: 'data', r: 'Data', t: 'data', obr: true, meio: true }, { n: 'observacao', r: 'Observação', t: 'area' }]} />

export const FormPagar = ({ onFechar, x, rota }: F & { rota: string }) => <Formulario titulo="Registrar pagamento" botao="Confirmar pagamento" onFechar={onFechar} sucesso="Pagamento registrado." inicial={{ data_pagamento: hoje() }} enviar={v => chamar(`${rota}/${x!.id}/pagar`, v)}
  campos={[{ n: 'data_pagamento', r: 'Data do pagamento', t: 'data', obr: true, max: hoje(), dica: `${x!.descricao} · ${dinheiro(x!.valor)}` }]} />

export const FormEstorno = ({ onFechar, x, tipo, previsto }: F & { tipo: string; previsto?: boolean }) => <Formulario titulo={previsto ? 'Cancelar despesa prevista' : 'Estornar lançamento'} perigo botao={previsto ? 'Cancelar despesa' : 'Estornar'} sucesso={previsto ? 'Despesa cancelada.' : 'Lançamento estornado.'} onFechar={onFechar}
  enviar={v => chamar('/estornos', { tipo, id: x!.id, motivo: v.motivo })} campos={[{ n: 'motivo', r: 'Motivo', obr: true, dica: previsto ? 'Ela sai das previsões e continua no histórico.' : x!.direto_jose || x!.entrada_id ? 'A entrada e a saída do pagamento direto ao Pr. José serão estornadas juntas.' : 'O valor deixa de contar no saldo e o registro continua no histórico. Depois, lance o valor correto.' }]} />

export function NovaEntradaCrl({ onFechar, x }: F) {
  const alunos = useApi('/crl/alunos' + qs({ por_pagina: 1000 })), abertas = useApi('/crl/mensalidades' + qs({ por_pagina: 5000, status: 'ATRASADA,PARCIAL,PREVISTA' }))
  if (!alunos.dados || !abertas.dados) return null
  const m: Reg[] = abertas.dados.itens, de = (a: string) => m.filter(p => p.aluno_id === a).map(p => [p.id, `Parcela ${p.numero} · vence ${data(p.vencimento)} · ${dinheiro(p.aberto)}`] as [string, string])
  return <Formulario titulo="Nova entrada do CRL" onFechar={onFechar} sucesso="Entrada registrada." inicial={{ quem: 'ALUNO', data: hoje(), ...(x && { aluno_id: x.aluno_id, previsao_id: x.id, valor: emTexto(x.aberto) }) }}
    aoMudar={(n, v) => { if (n === 'aluno_id') { const p = m.find(k => k.aluno_id === v.aluno_id); return { ...v, previsao_id: p?.id ?? 'OUTRA', valor: p ? emTexto(p.aberto) : v.valor } } if (n === 'previsao_id') { const p = m.find(k => k.id === v.previsao_id); return p ? { ...v, valor: emTexto(p.aberto) } : v } return v }}
    enviar={v => chamar('/crl/entradas', v.quem === 'ALUNO' ? { ...v, origem: null, previsao_id: v.previsao_id === 'OUTRA' ? null : v.previsao_id } : { ...v, aluno_id: null, previsao_id: null, direto_jose: false })}
    rodape={v => v.quem === 'ALUNO' && v.direto_jose ? <p className="nota">Serão registradas, juntas, uma entrada e uma saída de {dinheiro(v.valor)}, identificadas como pagamento direto ao Pr. José.</p> : null}
    campos={[{ n: 'quem', r: 'Quem contribuiu', t: 'opcoes', obr: true, op: [['ALUNO', 'Aluno do programa'], ['OUTRO', 'Outra pessoa ou instituição']] },
      { n: 'aluno_id', r: 'Aluno', t: 'opcoes', obr: true, se: v => v.quem === 'ALUNO', op: alunos.dados.itens.map((a: Reg) => [a.id, a.nome + (a.modalidade === 'G5' ? ' (G5)' : '')]) }, { n: 'origem', r: 'Origem', obr: true, se: v => v.quem === 'OUTRO' },
      { n: 'previsao_id', r: 'Referente a', t: 'opcoes', obr: true, se: v => v.quem === 'ALUNO' && !!v.aluno_id, op: v => [...de(v.aluno_id), ['OUTRA', 'Outra contribuição (sem mensalidade)']] }, { n: 'valor', r: 'Valor recebido', t: 'dinheiro', obr: true, dica: 'Somente dinheiro. Doações de alimentos, roupas ou móveis não entram aqui.' }, { n: 'data', r: 'Data', t: 'data', obr: true, max: hoje() },
      { n: 'direto_jose', r: 'Foi pago diretamente ao Pr. José', t: 'sim', se: v => v.quem === 'ALUNO' }, { n: 'descricao', r: 'Descrição' }, { n: 'observacao', r: 'Observação' }]} />
}
export function BotaoForm({ rotulo, form, classe = 'botao', icone }: { rotulo: ReactNode; form: (fechar: () => void) => ReactNode; classe?: string; icone?: ReactNode }) {
  const [a, setA] = useState(false)
  return <><button type="button" className={classe} onClick={() => setA(true)}>{icone}{rotulo}</button>{a && form(() => setA(false))}</>
}
