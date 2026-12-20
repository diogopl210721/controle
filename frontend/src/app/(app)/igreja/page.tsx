'use client'
import Link from 'next/link'
import { useApi } from '@/lib/api'
import { useFran } from '@/lib/sessao'
import { data, dinheiro, mesAno, mesCurto, plural, type Reg } from '@/lib/formato'
import { Barras, Bloco, Carregando, Erro, Numero, Titulo } from '@/ui/base'

export default function Igreja() {
  const { dados: r, erro, carregando, tentar } = useApi('/igreja/resumo'), fran = useFran()
  if (carregando) return <Carregando />
  if (!r) return <Erro texto={erro!} tentar={tentar} />
  return <><Titulo sub={mesAno(r.ini)}>Igreja</Titulo>
    {!r.saldo_inicial_informado && <p className="nota">O saldo inicial ainda não foi informado, então os saldos abaixo estão incompletos. {fran && <Link href="/configuracoes">Informar agora</Link>}</p>}
    <section className="conta" aria-label="Saldo"><div><span>Saldo atual</span><strong>{dinheiro(r.saldo)}</strong></div><i>−</i><Link href="/igreja/projetos?status=APROVADO,EM_EXECUCAO"><span>Reservado para projetos</span><strong>{dinheiro(r.reservado)}</strong></Link><i>=</i><div className="livre"><span>Saldo livre</span><strong>{dinheiro(r.saldo_livre)}</strong></div></section>
    <div className="numeros"><Numero rotulo="Entradas do mês" valor={r.entradas} href="/igreja/entradas" /><Numero rotulo="Despesas pagas no mês" valor={r.despesas_pagas} href="/igreja/despesas?status=PAGA" /><Numero rotulo="Total de despesas do mês" valor={r.despesas_mes} nota="Pagas e previstas" href="/igreja/despesas" />
      <Numero rotulo="Despesas previstas" valor={r.previstas} nota={plural(r.previstas_qtd, 'conta em aberto', 'contas em aberto')} href="/igreja/despesas?status=PREVISTA,VENCIDA" /><Numero rotulo="Despesas vencidas" valor={r.vencidas} nota={plural(r.vencidas_qtd, 'conta', 'contas')} tom={r.vencidas_qtd ? 'perigo' : ''} href="/igreja/despesas?status=VENCIDA" />
      <Numero rotulo="Projetos aguardando aprovação" texto={String(r.projetos_aguardando)} nota={r.projetos_aguardando ? dinheiro(r.projetos_aguardando_valor) : 'Nenhum'} tom={r.projetos_aguardando ? 'aviso' : ''} href="/igreja/projetos?status=AGUARDANDO_APROVACAO" /><Numero rotulo="Projetos aprovados" texto={String(r.projetos_aprovados)} nota={dinheiro(r.projetos_aprovados_valor)} href="/igreja/projetos?status=APROVADO,EM_EXECUCAO" /></div>
    <div className="colunas"><Bloco titulo="Entradas e despesas pagas"><Barras series={[{ nome: 'Entradas', cor: 'var(--igreja)' }, { nome: 'Despesas', cor: 'var(--barra2)' }]} dados={r.meses.map((m: Reg) => ({ r: mesCurto(m.mes), v: [m.entradas, m.saidas], atual: m.mes === r.ini }))} /></Bloco>
      <Bloco titulo="Despesas previstas por mês"><Barras series={[{ nome: 'Previsto', cor: 'var(--igreja)' }]} dados={r.proximos.map((m: Reg) => ({ r: mesCurto(m.mes), v: [m.valor], atual: m.mes === r.ini }))} /></Bloco></div></>
}
