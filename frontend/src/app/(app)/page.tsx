'use client'
import Link from 'next/link'
import { ArrowDownLeft, ArrowUpRight, CalendarPlus, Church, CalendarDays, TreePine, UsersRound, UserPlus } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useEu } from '@/lib/sessao'
import { CATEGORIA_AGENDA, data, dataExtensa, dinheiro, hoje, numero, plural, somarDias, type Reg } from '@/lib/formato'
import { Bloco, Carregando, Erro } from '@/ui/base'
import { BotaoForm, FormDespesa, NovaEntrada, NovaEntradaCrl } from '@/ui/lancar'
import { FormCompromisso } from '@/ui/compromisso'
import { FormEvento } from '@/ui/evento'

const quando = (d: string) => d === hoje() ? 'Hoje' : d === somarDias(hoje(), 1) ? 'Amanhã' : data(d).slice(0, 5)
export default function Inicio() {
  const eu = useEu(), { dados: p, erro, carregando, tentar } = useApi('/painel')
  const hora = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date()))
  if (carregando) return <Carregando />
  if (erro || !p) return <Erro texto={erro!} tentar={tentar} />
  const { igreja: i, chacara: c, crl: r } = p, d = hoje(), agenda: Reg[] = p.agenda
  const doDia = agenda.filter(a => a.data <= d && a.data_final >= d), semana = agenda.filter(a => a.data > d && a.data <= somarDias(d, 7)), futuros = agenda.filter(a => a.importante && a.data > somarDias(d, 7)).slice(0, 3)
  const alertas: Reg[] = p.notificacoes.itens.filter((n: Reg) => n.grau === 1), mostra = alertas.slice(0, 4), fran = eu.perfil === 'GESTORA'
  const item = (a: Reg) => <li key={a.origem + a.id}><Link href={a.origem === 'EVENTO' ? `/chacara/eventos?id=${a.id}` : `/agenda?data=${a.data}`} data-area={a.categoria.toLowerCase()}><span className="dia">{a.data < d ? 'Hoje' : quando(a.data)}{a.hora_inicio && <small>{a.hora_inicio}</small>}</span><span><b>{a.titulo}</b><small>{CATEGORIA_AGENDA[a.categoria]}{a.local ? ` · ${a.local}` : ''}</small></span></Link></li>
  return <>
    <header className="saudacao"><h1>{hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'}, {eu.nome}</h1><p>{dataExtensa(d)}</p></header>
    {fran && <div className="atalhos" aria-label="Lançamentos rápidos">
      <BotaoForm classe="atalho" icone={<ArrowDownLeft aria-hidden />} rotulo="Entrada da igreja" form={f => <NovaEntrada onFechar={f} />} /><BotaoForm classe="atalho" icone={<ArrowUpRight aria-hidden />} rotulo="Despesa da igreja" form={f => <FormDespesa onFechar={f} />} />
      <BotaoForm classe="atalho" icone={<UserPlus aria-hidden />} rotulo="Entrada do CRL" form={f => <NovaEntradaCrl onFechar={f} />} /><BotaoForm classe="atalho" icone={<TreePine aria-hidden />} rotulo="Evento da chácara" form={f => <FormEvento onFechar={f} />} /><BotaoForm classe="atalho" icone={<CalendarPlus aria-hidden />} rotulo="Compromisso" form={f => <FormCompromisso onFechar={f} />} />
    </div>}
    <div className="areas">
      <Link href="/igreja" data-area="igreja" className="area"><h2><Church aria-hidden />Igreja</h2><span>Saldo livre</span><strong>{dinheiro(i.saldo_livre)}</strong><p>{i.saldo_inicial_informado ? <>Saldo atual {dinheiro(i.saldo)}<br />{i.reservado > 0 ? `${dinheiro(i.reservado)} reservados para projetos` : 'Nenhum valor reservado'}</> : 'Falta informar o saldo inicial'}</p></Link>
      <Link href="/chacara" data-area="chacara" className="area"><h2><TreePine aria-hidden />Chácara</h2><span>Participações em {c.ano}</span><strong>{numero(c.participantes_ano)}</strong><span className="meta"><i style={{ width: Math.min(100, c.meta_percentual) + '%' }} /></span><p>{numero(c.meta_percentual)}% da meta de {numero(c.meta)}<br />{plural(c.agendados, 'evento agendado', 'eventos agendados')}</p></Link>
      <Link href="/crl" data-area="crl" className="area"><h2><UsersRound aria-hidden />CRL</h2><span>Alunos ativos</span><strong>{numero(r.ativos)}</strong><p>Saldo {dinheiro(r.saldo)}<br />{r.atrasadas_qtd ? plural(r.atrasadas_qtd, 'mensalidade atrasada', 'mensalidades atrasadas') : 'Mensalidades em dia'}</p></Link>
      <Link href="/agenda" data-area="gerais" className="area"><h2><CalendarDays aria-hidden />Agenda</h2><span>Hoje</span><strong>{doDia.length}</strong><p>{doDia.length === 1 ? 'compromisso hoje' : 'compromissos hoje'}<br />{semana.length} nos próximos sete dias</p></Link>
    </div>
    <div className="colunas">
      <Bloco titulo="Precisa de atenção" acao={alertas.length > 4 && <Link href="/notificacoes">Ver todos ({alertas.length})</Link>}>{!mostra.length ? <p className="nada">Nenhuma pendência agora.</p> : <ul className="pendencias">{mostra.map(n => <li key={n.chave}><Link href={n.rota} data-area={n.modulo.toLowerCase()}><span><b>{n.titulo}</b><small>{n.texto}</small></span><span>{n.valor !== null && <b>{dinheiro(n.valor)}</b>}<small>{data(n.data)}</small></span></Link></li>)}</ul>}</Bloco>
      <Bloco titulo="Próximos compromissos" acao={<Link href="/agenda">Abrir agenda</Link>}>{!doDia.length && !semana.length && !futuros.length ? <p className="nada">Nada marcado para os próximos dias.</p> : <ul className="proximos">{[...doDia, ...semana].slice(0, 6).map(item)}{futuros.length > 0 && <li className="sep">Mais adiante</li>}{futuros.map(item)}</ul>}</Bloco>
    </div>
  </>
}
