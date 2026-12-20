'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, Plus, Star } from 'lucide-react'
import { chamar, useApi } from '@/lib/api'
import { useFran } from '@/lib/sessao'
import { CATEGORIA_AGENDA, data, dataExtensa, diaSemana, fimMes, hoje, inicioMes, mesAno, semanaCurta, somarDias, somarMeses, type Reg } from '@/lib/formato'
import { Carregando, Erro, Janela, Titulo } from '@/ui/base'
import { FormCompromisso } from '@/ui/compromisso'
import { Formulario } from '@/ui/formulario'
import { BotaoForm } from '@/ui/lancar'
import { Detalhes, Historico } from '@/ui/lista'

type Visao = 'dia' | 'semana' | 'mes'
export default function Agenda() {
  const fran = useFran(), d0 = useSearchParams().get('data'), [visao, setVisao] = useState<Visao>(d0 ? 'dia' : 'mes'), [dia, setDia] = useState(d0 ?? hoje()), [aberto, setAberto] = useState<Reg | null>(null)
  const domingo = (d: string) => somarDias(d, -diaSemana(d))
  const ini = visao === 'dia' ? dia : visao === 'semana' ? domingo(dia) : domingo(inicioMes(dia)), fimM = fimMes(dia), fim = visao === 'dia' ? dia : visao === 'semana' ? somarDias(ini, 6) : somarDias(fimM, 6 - diaSemana(fimM))
  const { dados, erro, carregando, tentar } = useApi<Reg[]>(`/agenda?ini=${ini}&fim=${fim}`), dias: string[] = []
  for (let d = ini; d <= fim; d = somarDias(d, 1)) dias.push(d)
  const andar = (n: number) => setDia(visao === 'mes' ? somarMeses(dia, n) : somarDias(dia, visao === 'semana' ? 7 * n : n)), no = (d: string) => (dados ?? []).filter(x => x.data <= d && x.data_final >= d)
  const item = (x: Reg, d: string) => <li key={x.origem + x.id}><button className="compromisso" data-area={x.categoria.toLowerCase()} onClick={() => setAberto(x)}><span>{x.hora_inicio ? x.hora_inicio + (x.hora_fim ? ` às ${x.hora_fim}` : '') : 'Dia todo'}</span><b>{x.importante && x.origem === 'AGENDA' && <Star aria-label="Importante" />}{x.titulo}</b>{visao !== 'semana' && x.local && <small>{x.local}</small>}</button></li>
  const listaDia = <section className="do-dia"><h2>{dataExtensa(dia)}</h2>{no(dia).length ? <ul>{no(dia).map(x => item(x, dia))}</ul> : <p className="nada">Nada marcado neste dia.</p>}</section>
  return <><Titulo acao={fran && <BotaoForm rotulo="Novo compromisso" icone={<Plus aria-hidden />} form={f => <FormCompromisso dia={dia} onFechar={f} />} />}>Agenda</Titulo>
    <div className="filtros"><div className="mes"><button className="icone" aria-label="Anterior" onClick={() => andar(-1)}><ChevronLeft /></button><span className="nome">{visao === 'mes' ? mesAno(dia) : visao === 'semana' ? `${data(ini).slice(0, 5)} a ${data(fim).slice(0, 5)}` : data(dia)}</span><button className="icone" aria-label="Próximo" onClick={() => andar(1)}><ChevronRight /></button></div>
      <button className="botao claro" onClick={() => setDia(hoje())}>Hoje</button><div className="alternar" role="group" aria-label="Visualização">{([['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']] as const).map(([v, r]) => <button key={v} aria-pressed={visao === v} onClick={() => setVisao(v)}>{r}</button>)}</div></div>
    {carregando ? <Carregando /> : erro ? <Erro texto={erro} tentar={tentar} /> : visao === 'mes' ? <div className="calendario"><div className="grade" role="group" aria-label={mesAno(dia)}>{dias.slice(0, 7).map(d => <span key={d} className="cab">{semanaCurta(d)}</span>)}{dias.map(d => { const l = no(d); return <button key={d} className={d.slice(0, 7) !== dia.slice(0, 7) ? 'fora' : ''} aria-pressed={d === dia} aria-current={d === hoje() ? 'date' : undefined} aria-label={`${dataExtensa(d)}, ${l.length} compromissos`} onClick={() => setDia(d)}><b>{Number(d.slice(8))}</b><span>{l.slice(0, 3).map(x => <i key={x.origem + x.id} data-area={x.categoria.toLowerCase()}><em>{x.titulo}</em></i>)}{l.length > 3 && <small>+{l.length - 3}</small>}</span></button> })}</div>{listaDia}</div>
      : visao === 'semana' ? <div className="semana">{dias.map(d => <section key={d} aria-current={d === hoje() ? 'date' : undefined}><h2>{semanaCurta(d)} <b>{Number(d.slice(8))}</b></h2>{no(d).length ? <ul>{no(d).map(x => item(x, d))}</ul> : <p className="nada">Livre</p>}</section>)}</div> : listaDia}
    <p className="legenda">{Object.entries(CATEGORIA_AGENDA).map(([k, r]) => <span key={k} data-area={k.toLowerCase()}><i />{r}</span>)}</p>
    {aberto && <Janela titulo={aberto.titulo} onFechar={() => setAberto(null)}><Detalhes itens={[['Categoria', CATEGORIA_AGENDA[aberto.categoria]], ['Data', aberto.data === aberto.data_final ? data(aberto.data) : `${data(aberto.data)} a ${data(aberto.data_final)}`], ['Horário', aberto.hora_inicio && aberto.hora_inicio + (aberto.hora_fim ? ` às ${aberto.hora_fim}` : '')], ['Local', aberto.local], ['Responsável', aberto.responsavel], [aberto.origem === 'EVENTO' ? 'Grupo' : 'Descrição', aberto.descricao], ['Observações', aberto.observacoes]]} />
      <div className="rodape">{aberto.origem === 'EVENTO' ? <Link className="botao claro" href={`/chacara/eventos?id=${aberto.id}`}>Abrir evento da chácara</Link> : <><Historico tipo="agenda" id={aberto.id} />{fran && <><BotaoForm classe="botao perigo claro" rotulo="Excluir" form={g => <Formulario titulo="Excluir compromisso" perigo botao="Excluir" sucesso="Compromisso excluído." campos={[]} rodape={() => <p className="nota">{aberto.titulo}, {data(aberto.data)}.</p>} onFechar={() => { g(); setAberto(null) }} enviar={() => chamar(`/agenda/${aberto.id}/cancelar`, {})} />} /><BotaoForm rotulo="Editar" form={g => <FormCompromisso x={aberto} onFechar={() => { g(); setAberto(null) }} />} /></>}</>}</div></Janela>}</>
}
