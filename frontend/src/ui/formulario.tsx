'use client'
import { useState, type FormEvent, type ReactNode } from 'react'
import { atualizarTudo } from '@/lib/api'
import type { Reg } from '@/lib/formato'
import { avisar, Janela } from './base'

export type Campo = { n: string; r: string; t?: 'texto' | 'dinheiro' | 'data' | 'hora' | 'inteiro' | 'area' | 'opcoes' | 'sim'; op?: [string, string][] | ((v: Reg) => [string, string][]); obr?: boolean; dica?: string; meio?: boolean; max?: string; se?: (v: Reg) => boolean; fixo?: boolean }

const exibir = (v: string) => { const neg = v.startsWith('-'), [i, c = ''] = v.replace('-', '').split('.'); return (neg ? '-' : '') + i.replace(/\B(?=(\d{3})+$)/g, '.') + ',' + c.padEnd(2, '0').slice(0, 2) }
/** Digita só números, os centavos entram sozinhos. Guarda "1234.56" como texto. */
const digitar = (t: string) => { const d = t.replace(/\D/g, '').replace(/^0+/, '').slice(0, 11); if (!d) return ''; const x = d.padStart(3, '0'); return (t.trim().startsWith('-') ? '-' : '') + x.slice(0, -2) + '.' + x.slice(-2) }
export const emTexto = (v: unknown) => v === null || v === undefined || v === '' ? '' : Number(v).toFixed(2)

export function Formulario({ titulo, campos, inicial = {}, enviar, botao = 'Salvar', sucesso = 'Salvo.', rodape, onFechar, aoMudar, perigo }: {
  titulo: string; campos: Campo[]; inicial?: Reg; enviar: (v: Reg) => Promise<unknown>; botao?: string; sucesso?: string; rodape?: (v: Reg) => ReactNode; onFechar: () => void; aoMudar?: (n: string, v: Reg) => Reg; perigo?: boolean
}) {
  const [v, setV] = useState<Reg>(() => ({ id: crypto.randomUUID(), ...inicial })), [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(false)
  const mudar = (n: string, x: unknown) => setV(a => { const b = { ...a, [n]: x }; return aoMudar ? aoMudar(n, b) : b })
  const visiveis = campos.filter(c => !c.se || c.se(v))
  const salvar = async (e: FormEvent) => {
    e.preventDefault(); if (ocupado) return
    const falta = visiveis.find(c => c.obr && (v[c.n] === undefined || v[c.n] === null || String(v[c.n]).trim() === ''))
    if (falta) return setErro(`Preencha o campo: ${falta.r}.`)
    setOcupado(true); setErro('')
    const limpo = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === '' ? null : x]))
    try { await enviar(limpo); avisar(sucesso); onFechar(); atualizarTudo() } catch (x) { setErro((x as Error).message); setOcupado(false) }
  }
  return <Janela titulo={titulo} onFechar={onFechar}><form onSubmit={salvar} noValidate>
    <div className="campos">{visiveis.map(c => {
      const id = 'c-' + c.n, p = { id, name: c.n, disabled: c.fixo, value: v[c.n] ?? '', onChange: (e: { target: { value: string } }) => mudar(c.n, e.target.value), 'aria-required': c.obr, 'aria-describedby': c.dica ? id + '-d' : undefined }
      const op = typeof c.op === 'function' ? c.op(v) : c.op ?? []
      if (c.t === 'sim') return <label key={c.n} className="sim"><input type="checkbox" checked={!!v[c.n]} onChange={e => mudar(c.n, e.target.checked)} /><span>{c.r}{c.dica && <small>{c.dica}</small>}</span></label>
      return <div key={c.n} className={c.meio ? 'campo meio' : 'campo'}><label htmlFor={id}>{c.r}{!c.obr && <em> (opcional)</em>}</label>
        {c.t === 'area' ? <textarea rows={2} maxLength={2000} {...p} />
          : c.t === 'opcoes' ? <select {...p}>{!op.some(o => o[0] === (v[c.n] ?? '')) && <option value="">Escolha…</option>}{op.map(([x, r]) => <option key={x} value={x}>{r}</option>)}</select>
          : c.t === 'dinheiro' ? <span className="valor"><i>R$</i><input {...p} inputMode="numeric" autoComplete="off" placeholder="0,00" value={v[c.n] ? exibir(String(v[c.n])) : ''} onChange={e => mudar(c.n, digitar(e.target.value))} /></span>
          : c.t === 'inteiro' ? <input {...p} inputMode="numeric" autoComplete="off" onChange={e => mudar(c.n, e.target.value.replace(/\D/g, '').slice(0, 6))} />
          : <input {...p} type={c.t === 'data' ? 'date' : c.t === 'hora' ? 'time' : 'text'} max={c.max} maxLength={200} autoComplete="off" />}
        {c.dica && <small id={id + '-d'}>{c.dica}</small>}</div>
    })}</div>
    {rodape?.(v)}
    {erro && <p className="erro" role="alert">{erro}</p>}
    <div className="rodape"><button type="button" className="botao claro" onClick={onFechar}>Voltar</button><button className={perigo ? 'botao perigo' : 'botao'} disabled={ocupado}>{ocupado ? 'Salvando…' : botao}</button></div>
  </form></Janela>
}
