'use client'
import Link from 'next/link'
import { useState } from 'react'
import { atualizarTudo, chamar, useApi } from '@/lib/api'
import { data, dinheiro, type Reg } from '@/lib/formato'
import { avisar, Carregando, Erro, Titulo } from '@/ui/base'

export default function Alertas() {
  const { dados, erro, carregando, tentar } = useApi('/notificacoes'), [ocupado, setOcupado] = useState(false)
  if (carregando) return <Carregando />
  if (!dados) return <Erro texto={erro!} tentar={tentar} />
  const novas: Reg[] = dados.itens.filter((x: Reg) => !x.lida), lidas = dados.itens.filter((x: Reg) => x.lida)
  const ler = (chaves: string[]) => chamar('/notificacoes/lidas', { chaves }).then(atualizarTudo)
  const todas = async () => { setOcupado(true); try { for (let i = 0; i < novas.length; i += 500) await ler(novas.slice(i, i + 500).map(x => x.chave)) } catch (e) { avisar((e as Error).message) } setOcupado(false) }
  const item = (n: Reg) => <li key={n.chave}><Link href={n.rota} data-area={n.modulo.toLowerCase()} onClick={() => { if (!n.lida) ler([n.chave]).catch(() => {}) }}><span><b>{n.titulo}</b><small>{n.texto}</small></span><span>{n.valor !== null && <b>{dinheiro(n.valor)}</b>}<small>{data(n.data)}</small></span></Link></li>
  return <><Titulo acao={novas.length > 0 && <button className="botao claro" disabled={ocupado} onClick={todas}>Marcar todos como lidos</button>}>Alertas</Titulo>
    {!dados.itens.length && <div className="vazio"><p>Nenhum alerta no momento.</p></div>}{novas.length > 0 && <ul className="pendencias cartao">{novas.map(item)}</ul>}{lidas.length > 0 && <><h3>Já lidos</h3><ul className="pendencias cartao lidas">{lidas.map(item)}</ul></>}</>
}
