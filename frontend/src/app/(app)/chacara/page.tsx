'use client'
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useApi } from '@/lib/api'
import { dinheiro, hoje, mesCurto, numero, plural, type Reg } from '@/lib/formato'
import { Barras, Bloco, Carregando, Erro, Numero, Titulo } from '@/ui/base'

export default function Chacara() {
  const atual = Number(hoje().slice(0, 4)), [ano, setAno] = useState(atual), { dados: r, erro, carregando, tentar } = useApi('/chacara/resumo?ano=' + ano)
  const mes = (m: number) => mesCurto(`${ano}-${String(m).padStart(2, '0')}-01`)
  return <><Titulo acao={<div className="mes"><button className="icone" aria-label="Ano anterior" onClick={() => setAno(ano - 1)}><ChevronLeft /></button><span className="nome">{ano}</span><button className="icone" aria-label="Próximo ano" onClick={() => setAno(ano + 1)}><ChevronRight /></button></div>}>Chácara</Titulo>
    {carregando ? <Carregando /> : !r ? <Erro texto={erro!} tentar={tentar} /> : <>
      <section className="progresso"><div><strong>{numero(r.participantes_ano)}</strong><span> de {numero(r.meta)} participações no ano</span><b>{numero(r.meta_percentual)}%</b></div><span className="meta"><i style={{ width: Math.min(100, r.meta_percentual) + '%' }} /></span><p>{r.participantes_ano >= r.meta ? 'Meta anual alcançada.' : `Faltam ${numero(r.meta - r.participantes_ano)}.`}{r.participantes_agendados > 0 && ` Os eventos agendados somam mais ${numero(r.participantes_agendados)}.`}</p></section>
      <div className="numeros"><Numero rotulo="Eventos realizados" texto={numero(r.realizados)} href="/chacara/eventos?status=REALIZADO" /><Numero rotulo="Eventos agendados" texto={numero(r.agendados)} href="/chacara/eventos?status=AGENDADO" />{ano === atual && <><Numero rotulo="Participantes no mês" texto={numero(r.participantes_mes)} /><Numero rotulo="Eventos neste mês" texto={`${r.eventos_mes} de ${r.meta_eventos_mes}`} nota={r.eventos_mes >= r.meta_eventos_mes ? 'Meta do mês atingida' : `${plural(r.meta_eventos_mes - r.eventos_mes, 'evento', 'eventos')} para a meta mínima`} tom={r.eventos_mes >= r.meta_eventos_mes ? '' : 'aviso'} /></>}<Numero rotulo="Média por evento" texto={numero(r.media)} nota="participantes" /></div>
      <Bloco titulo="Valores apurados"><div className="numeros plano"><Numero rotulo="Receita total" valor={r.receita} nota={r.receita_agendada > 0 ? `Mais ${dinheiro(r.receita_agendada)} em eventos agendados` : 'Eventos realizados'} /><Numero rotulo="Apurado para José" valor={r.total_jose} /><Numero rotulo="Apurado para Fran" valor={r.total_fran} />{r.outros > 0 && <Numero rotulo="Outros custos" valor={r.outros} nota="Alimentação e diferenças de preço" />}</div><p className="nada">Calculados pela regra de distribuição por participante. Não são saldo bancário nem dinheiro retirado.</p></Bloco>
      <Bloco titulo="Participantes por mês"><Barras formato={numero} series={[{ nome: 'Participantes', cor: 'var(--chacara)' }]} dados={r.meses.map((m: Reg) => ({ r: mes(m.mes), v: [m.participantes], atual: ano === atual && m.mes === Number(hoje().slice(5, 7)) }))} /></Bloco></>}</>
}
