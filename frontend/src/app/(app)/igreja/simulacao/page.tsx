'use client'
import { useState, type FormEvent } from 'react'
import { useApi } from '@/lib/api'
import { dinheiro, numero } from '@/lib/formato'
import { Bloco, Carregando, Erro, Titulo } from '@/ui/base'

export default function Simulacao() {
  const [c, setC] = useState(''), [valor, setValor] = useState('')
  const { dados: r, erro, carregando, tentar } = useApi(valor ? '/igreja/simulacao?valor=' + valor : null)
  const mudar = (t: string) => { const d = t.replace(/\D/g, '').replace(/^0+/, '').slice(0, 11); setC(d && d.padStart(3, '0')) }
  const enviar = (e: FormEvent) => { e.preventDefault(); if (c) setValor(c.slice(0, -2) + '.' + c.slice(-2)) }
  return <><Titulo sub="Veja o efeito de um gasto antes de assumir. Nada aqui altera os lançamentos.">Simulação</Titulo>
    <form className="simular" onSubmit={enviar}><div className="campo"><label htmlFor="v">Valor da despesa ou investimento</label><span className="valor"><i>R$</i><input id="v" inputMode="numeric" autoComplete="off" placeholder="0,00" value={c && c.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, '.') + ',' + c.slice(-2)} onChange={e => mudar(e.target.value)} /></span></div><button className="botao" disabled={!c}>Simular</button></form>
    {valor && (carregando ? <Carregando /> : !r ? <Erro texto={erro!} tentar={tentar} /> : <>
      <section className="conta" aria-label="Resultado"><div><span>Saldo atual</span><strong>{dinheiro(r.saldo)}</strong></div><i>−</i><div><span>Simulação</span><strong>{dinheiro(r.valor)}</strong></div><i>=</i><div className={r.saldo_projetado < 0 ? 'livre perigo' : 'livre'}><span>Saldo projetado</span><strong>{dinheiro(r.saldo_projetado)}</strong></div></section>
      <Bloco titulo="Impacto sobre o caixa"><dl className="detalhes"><div><dt>Parte do saldo usada</dt><dd>{r.impacto_percentual === null ? 'Sem saldo disponível' : numero(r.impacto_percentual) + '%'}</dd></div><div><dt>Já comprometido</dt><dd>{dinheiro(r.comprometido)}</dd></div><div><dt>Reservado para projetos</dt><dd>{dinheiro(r.reservado)}</dd></div><div><dt>Despesas previstas</dt><dd>{dinheiro(r.previstas)}</dd></div><div><dt>Saldo livre depois do gasto</dt><dd>{dinheiro(r.livre_apos)}</dd></div></dl>
        <p className={r.apos_compromissos < 0 ? 'nota perigo' : 'nota'}>{r.apos_compromissos < 0 ? `Faltariam ${dinheiro(-r.apos_compromissos)} para honrar projetos e despesas já previstas.` : `Depois de pagar projetos e despesas previstas, sobrariam ${dinheiro(r.apos_compromissos)}.`}</p></Bloco></>)}</>
}
