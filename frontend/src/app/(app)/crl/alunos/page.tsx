'use client'
import { Plus } from 'lucide-react'
import { chamar, useApi } from '@/lib/api'
import { useFran } from '@/lib/sessao'
import { data, dinheiro, hoje, inicioMes, plural, type Reg } from '@/lib/formato'
import { Carregando, Janela, Selo, Titulo } from '@/ui/base'
import { emTexto, Formulario } from '@/ui/formulario'
import { BotaoForm, NovaEntradaCrl } from '@/ui/lancar'
import { Detalhes, Historico, Lista } from '@/ui/lista'

const maisMeses = (d: string, n: number) => { const [a, m, dia] = d.split('-').map(Number), fim = new Date(Date.UTC(a, m - 1 + n + 1, 0)).getUTCDate(); return new Date(Date.UTC(a, m - 1 + n, Math.min(dia, fim), 12)).toISOString().slice(0, 10) }
function Form({ x, onFechar }: { x?: Reg; onFechar: () => void }) {
  const c = useApi('/config').dados; if (!c) return null
  return <Formulario titulo={x ? 'Editar aluno' : 'Novo aluno'} onFechar={onFechar} sucesso="Aluno salvo." enviar={v => x ? chamar('/crl/alunos/' + x.id, v, 'PUT') : chamar('/crl/alunos', v)}
    inicial={x ? { ...x, valor_mensal: emTexto(x.valor_mensal) } : { modalidade: 'PAGANTE', data_entrada: hoje(), data_prevista_saida: maisMeses(hoje(), c.crl_duracao_meses) }}
    aoMudar={(n, v) => n === 'data_entrada' && /^\d{4}-/.test(v.data_entrada) ? { ...v, data_prevista_saida: maisMeses(v.data_entrada, c.crl_duracao_meses) } : v}
    rodape={v => v.modalidade === 'G5' ? <p className="nota">Aluno G5 não paga mensalidade e não gera receita prevista.</p> : !x ? <p className="nota">Serão geradas {c.crl_duracao_meses} mensalidades, a primeira na data de entrada.</p> : <p className="nota">Um novo valor mensal vale só para as mensalidades em aberto que ainda vão vencer.</p>}
    campos={[{ n: 'nome', r: 'Nome', obr: true }, { n: 'modalidade', r: 'Modalidade', t: 'opcoes', obr: true, op: [['PAGANTE', 'Pagante'], ['G5', 'G5 (não paga mensalidade)']] }, { n: 'valor_mensal', r: 'Valor mensal', t: 'dinheiro', obr: true, se: v => v.modalidade === 'PAGANTE' }, { n: 'data_entrada', r: 'Data de entrada', t: 'data', obr: true, meio: true }, { n: 'data_prevista_saida', r: 'Saída prevista', t: 'data', obr: true, meio: true },
      { n: 'cobrar_desde', r: 'Cobrar mensalidades a partir de', t: 'data', se: v => !x && v.modalidade === 'PAGANTE' && v.data_entrada < inicioMes(hoje()), dica: 'Para quem já estava no programa antes do sistema. As parcelas anteriores a esta data não ficam como atrasadas.' }, { n: 'observacoes', r: 'Observações', t: 'area' }]} />
}
const Situacao = ({ x, onFechar }: { x: Reg; onFechar: () => void }) => <Formulario titulo="Atualizar situação" botao="Confirmar" sucesso="Situação atualizada." onFechar={onFechar} inicial={{ data: hoje(), meses: '1' }} enviar={v => chamar(`/crl/alunos/${x.id}/situacao`, v.acao === 'PRORROGAR' ? { acao: v.acao, meses: Number(v.meses) } : { acao: v.acao, data: v.data })}
  rodape={v => v.acao && v.acao !== 'PRORROGAR' ? <p className="nota">As mensalidades em aberto que vencem depois da saída serão canceladas. As atrasadas continuam pendentes.</p> : null}
  campos={[{ n: 'acao', r: 'O que aconteceu', t: 'opcoes', obr: true, op: [['CONCLUIDO', 'Concluiu o programa'], ['DESLIGADO', 'Saiu antes de concluir'], ['PRORROGAR', 'Vai continuar por mais tempo']] }, { n: 'data', r: 'Data de saída', t: 'data', obr: true, max: hoje(), se: v => !!v.acao && v.acao !== 'PRORROGAR' }, { n: 'meses', r: 'Quantos meses a mais', t: 'inteiro', obr: true, se: v => v.acao === 'PRORROGAR' }]} />
function Mensalidades({ x, fran }: { x: Reg; fran: boolean }) {
  const m = useApi(`/crl/mensalidades?por_pagina=60&aluno_id=${x.id}`).dados; if (!m) return <Carregando />
  return <><h3>Mensalidades</h3><ul className="mini">{m.itens.map((p: Reg) => <li key={p.id}><span>{p.numero}. {data(p.vencimento)} <Selo s={p.situacao} /></span><span>{p.pago > 0 && p.aberto > 0 && <small>falta {dinheiro(p.aberto)} </small>}<b>{dinheiro(p.valor)}</b>{fran && ['ATRASADA', 'PREVISTA', 'PARCIAL'].includes(p.situacao) && <BotaoForm classe="botao texto" rotulo="Receber" form={g => <NovaEntradaCrl x={p} onFechar={g} />} />}</span></li>)}</ul></>
}
export default function Pagina() {
  const fran = useFran()
  return <><Titulo acao={fran && <BotaoForm rotulo="Novo aluno" icone={<Plus aria-hidden />} form={f => <Form onFechar={f} />} />}>Alunos</Titulo>
    <Lista rota="/crl/alunos" situacoes={['ATIVO', 'CONCLUIDO', 'DESLIGADO']} busca="Buscar aluno" vazio="Nenhum aluno cadastrado."
      linha={x => ({ titulo: x.nome, sub: [`Entrou em ${data(x.data_entrada)}`, x.status === 'ATIVO' ? x.perto_saida && `completa o período em ${data(x.data_prevista_saida)}` : `saiu em ${data(x.data_saida)}`, x.atrasadas > 0 && plural(x.atrasadas, 'mensalidade atrasada', 'mensalidades atrasadas')].filter(Boolean).join(' · '), valor: x.modalidade === 'G5' ? 'G5' : dinheiro(x.valor_mensal), situacao: x.status })}
      abrir={(x, f) => <Janela titulo={x.nome} onFechar={f}><p className="destaque">{x.modalidade === 'G5' ? 'G5' : dinheiro(x.valor_mensal) + ' por mês'} <Selo s={x.status} /></p>
        {x.perto_saida && <p className="nota aviso">{x.data_prevista_saida <= hoje() ? 'O período previsto terminou.' : `O período termina em ${data(x.data_prevista_saida)}.`} {fran && 'Confirme a saída ou a continuidade em “Atualizar situação”.'}</p>}
        <Detalhes itens={[['Entrada', data(x.data_entrada)], ['Saída prevista', data(x.data_prevista_saida)], ['Saída', x.data_saida && data(x.data_saida)], ['Observações', x.observacoes]]} />{x.modalidade === 'PAGANTE' && <Mensalidades x={x} fran={fran} />}
        <div className="rodape"><Historico tipo="alunos" id={x.id} />{fran && <><BotaoForm classe="botao claro" rotulo="Editar" form={g => <Form x={x} onFechar={g} />} />{x.status === 'ATIVO' && <BotaoForm rotulo="Atualizar situação" form={g => <Situacao x={x} onFechar={g} />} />}</>}</div></Janela>} /></>
}
