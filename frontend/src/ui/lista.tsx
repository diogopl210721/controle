'use client'
import { useDeferredValue, useState, type ReactNode } from 'react'
import { useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { chamar, qs, useApi } from '@/lib/api'
import { data, dataHora, dinheiro, fimMes, hoje, inicioMes, mesAno, SITUACAO, somarMeses, type Reg } from '@/lib/formato'
import { Carregando, Erro, Janela, Selo } from './base'

export type Linha = { titulo: ReactNode; sub?: ReactNode; valor?: ReactNode; situacao?: string; tom?: string }
type Props = { rota: string; linha: (x: Reg) => Linha; situacoes?: string[]; meses?: boolean; mesInicial?: boolean; busca?: string; vazio: string; soma?: string; abrir?: (x: Reg, fechar: () => void) => ReactNode; fixo?: Reg }

export function Lista({ rota, linha, situacoes, meses, mesInicial, busca, vazio, soma, abrir, fixo }: Props) {
  const url = useSearchParams(), idUrl = url.get('id')
  const [status, setStatus] = useState(url.get('status') ?? ''), [mes, setMes] = useState<string | null>(mesInicial && !url.get('status') && !idUrl ? inicioMes(hoje()) : null)
  const [texto, setTexto] = useState(''), [pagina, setPagina] = useState(1), [aberto, setAberto] = useState<string | null>(idUrl), q = useDeferredValue(texto.trim())
  const { dados, erro, carregando, tentar } = useApi(rota + qs({ ...fixo, status, busca: q, pagina, ini: mes, fim: mes && fimMes(mes) }))
  const um = useApi(aberto && abrir ? rota + qs({ id: aberto }) : null), x = um.dados?.itens?.[0]
  const trocar = (f: () => void) => { f(); setPagina(1) }, paginas = dados ? Math.ceil(dados.total / dados.por_pagina) : 0
  return <>
    <div className="filtros">
      {meses && <div className="mes">{mes ? <><button className="icone" aria-label="Mês anterior" onClick={() => trocar(() => setMes(somarMeses(mes, -1)))}><ChevronLeft /></button><button className="nome" onClick={() => trocar(() => setMes(null))} title="Ver todos os meses">{mesAno(mes)}</button><button className="icone" aria-label="Próximo mês" onClick={() => trocar(() => setMes(somarMeses(mes, 1)))}><ChevronRight /></button></>
        : <button className="nome" onClick={() => trocar(() => setMes(inicioMes(hoje())))}>Todos os meses · filtrar</button>}</div>}
      {situacoes && <select aria-label="Situação" value={status} onChange={e => trocar(() => setStatus(e.target.value))}><option value="">Todas as situações</option>{situacoes.map(s => <option key={s} value={s}>{s.split(',').map(k => SITUACAO[k][0]).join(' e ')}</option>)}</select>}
      {busca && <label className="busca"><Search aria-hidden /><input type="search" placeholder={busca} aria-label={busca} value={texto} onChange={e => trocar(() => setTexto(e.target.value))} /></label>}
    </div>
    {carregando ? <Carregando /> : erro ? <Erro texto={erro} tentar={tentar} /> : !dados!.itens.length ? <div className="vazio"><p>{status || mes || q ? 'Nada encontrado com este filtro.' : vazio}</p></div> : <>
      {soma && <p className="soma">{dados!.total} {dados!.total === 1 ? 'registro' : 'registros'} · {soma} <b>{dinheiro(dados!.soma)}</b></p>}
      <ul className="linhas">{dados!.itens.map((i: Reg) => { const l = linha(i), c = <><span className="esq"><b>{l.titulo}</b>{l.sub && <small>{l.sub}</small>}</span><span className="dir">{l.valor !== undefined && <strong className={l.tom}>{l.valor}</strong>}{l.situacao && <Selo s={l.situacao} />}</span></>
        return <li key={i.id}>{abrir ? <button onClick={() => setAberto(i.id)}>{c}</button> : <div>{c}</div>}</li> })}</ul>
      {paginas > 1 && <nav className="paginas" aria-label="Páginas"><button className="botao claro" disabled={pagina <= 1} onClick={() => setPagina(p => p - 1)}>Anterior</button><span>Página {pagina} de {paginas}</span><button className="botao claro" disabled={pagina >= paginas} onClick={() => setPagina(p => p + 1)}>Próxima</button></nav>}
    </>}
    {aberto && abrir && x && <div key={aberto}>{abrir(x, () => setAberto(null))}</div>}
  </>
}

export const Detalhes = ({ itens }: { itens: [string, ReactNode][] }) => <dl className="detalhes">{itens.filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false).map(([r, v]) => <div key={r}><dt>{r}</dt><dd>{v}</dd></div>)}</dl>

const NOMES: Record<string, string> = { valor: 'Valor', descricao: 'Descrição', data: 'Data', status: 'Situação', data_pagamento: 'Pago em', vencimento: 'Vencimento', estorno_motivo: 'Motivo do estorno', nome: 'Nome', valor_estimado: 'Valor estimado', valor_aprovado: 'Valor aprovado',
  participantes: 'Participantes', preco: 'Preço', data_inicial: 'Início', data_final: 'Fim', modalidade: 'Modalidade', valor_mensal: 'Valor mensal', data_prevista_saida: 'Saída prevista', data_saida: 'Saída', data_entrada: 'Entrada', prazo: 'Prazo', responsavel: 'Responsável', cancelado_motivo: 'Motivo do cancelamento', categoria: 'Categoria', destinatario: 'Destinatário', observacao: 'Observação', observacoes: 'Observações', grupo: 'Grupo', data_lancamento: 'Lançamento', data_cadastro: 'Cadastro', alimentacao: 'Alimentação' }
const mostra = (k: string, v: unknown) => v === null || v === undefined ? 'vazio' : typeof v === 'boolean' ? (v ? 'sim' : 'não') : k.startsWith('valor') || k === 'preco' ? dinheiro(v) : /^\d{4}-\d\d-\d\d/.test(String(v)) ? data(String(v)) : SITUACAO[String(v)]?.[0] ?? String(v)

export function Historico({ tipo, id }: { tipo: string; id: string }) {
  const [h, setH] = useState<Reg[] | null>(null), [erro, setErro] = useState(''), [ver, setVer] = useState(false)
  const abrir = () => { setVer(true); chamar<Reg[]>(`/historico/${tipo}/${id}`).then(setH, e => setErro(e.message)) }
  return <><button type="button" className="botao texto" onClick={abrir}>Ver histórico</button>{ver && <Janela titulo="Histórico de alterações" onFechar={() => setVer(false)}>{erro ? <Erro texto={erro} /> : !h ? <Carregando /> : <ol className="historico">{h.map((x, i) => <li key={i}><b>{x.acao === 'CRIADO' ? 'Cadastrado' : 'Alterado'} por {x.usuario ?? 'sistema'}</b><small>{dataHora(x.em)}</small>
    {x.antes && Object.keys(NOMES).filter(k => JSON.stringify(x.antes[k]) !== JSON.stringify(x.depois?.[k])).map(k => <p key={k}>{NOMES[k]}: {mostra(k, x.antes[k])} → <b>{mostra(k, x.depois?.[k])}</b></p>)}</li>)}</ol>}</Janela>}</>
}
