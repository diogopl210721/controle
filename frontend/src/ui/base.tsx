'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight, X } from 'lucide-react'
import { dinheiro, SITUACAO } from '@/lib/formato'

/** Um anel, três áreas: igreja, chácara e CRL. */
export const Marca = ({ grande }: { grande?: boolean }) => (
  <span className={grande ? 'marca grande' : 'marca'}>
    <svg viewBox="0 0 40 40" aria-hidden="true" fill="none" strokeWidth="7">
      <path d="M21.6 5.1a15 15 0 0 1 12.2 21" stroke="var(--igreja)" /><path d="M31.9 29a15 15 0 0 1-23.8 0" stroke="var(--chacara)" /><path d="M6.2 26.1a15 15 0 0 1 12.2-21" stroke="var(--crl)" />
    </svg>
    <span><b>Gestão Ormelez</b><small>IEQ Vila Real</small></span>
  </span>
)

export function Carregando() {
  const [lento, setLento] = useState(false)
  useEffect(() => { const t = setTimeout(() => setLento(true), 5000); return () => clearTimeout(t) }, [])
  return <div className="carregando" role="status"><i /><p>{lento ? 'Ligando o servidor. A primeira abertura do dia pode levar até um minuto.' : 'Carregando…'}</p></div>
}
export const Erro = ({ texto, tentar }: { texto: string; tentar?: () => void }) => <div className="vazio" role="alert"><p>{texto}</p>{tentar && <button className="botao claro" onClick={tentar}>Tentar de novo</button>}</div>
export const Selo = ({ s }: { s: string }) => { const [t, c] = SITUACAO[s] ?? [s, 'neutro']; return <span className={'selo ' + c}>{t}</span> }

export function Numero({ rotulo, valor, nota, href, tom, texto }: { rotulo: string; valor?: unknown; nota?: ReactNode; href?: string; tom?: string; texto?: string }) {
  const c = <><span className="rotulo">{rotulo}</span><strong>{texto ?? dinheiro(valor)}</strong>{nota && <small>{nota}</small>}{href && <ChevronRight className="seta" aria-hidden />}</>
  return href ? <Link href={href} className={'numero ' + (tom ?? '')}>{c}</Link> : <div className={'numero ' + (tom ?? '')}>{c}</div>
}
export const Titulo = ({ children, acao, sub }: { children: ReactNode; acao?: ReactNode; sub?: ReactNode }) => <header className="titulo"><div><h1>{children}</h1>{sub && <p>{sub}</p>}</div>{acao && <div className="acoes">{acao}</div>}</header>
export const Bloco = ({ titulo, children, acao }: { titulo: string; children: ReactNode; acao?: ReactNode }) => <section className="bloco"><header><h2>{titulo}</h2>{acao}</header>{children}</section>

export function Janela({ titulo, children, onFechar }: { titulo: string; children: ReactNode; onFechar: () => void }) {
  const r = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = r.current!; d.showModal(); document.body.style.overflow = 'hidden'; return () => { d.close(); if (!document.querySelector('dialog[open]')) document.body.style.overflow = '' } }, [])
  return <dialog ref={r} aria-label={titulo} onCancel={e => { e.preventDefault(); onFechar() }}>
    <header><h2>{titulo}</h2><button className="icone" onClick={onFechar} aria-label="Fechar"><X /></button></header><div className="corpo">{children}</div></dialog>
}

let mostrar: (t: string) => void = () => {}
export const avisar = (t: string) => mostrar(t)
export function Avisos() {
  const [t, setT] = useState(''); const tempo = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => { mostrar = x => { setT(x); clearTimeout(tempo.current); tempo.current = setTimeout(() => setT(''), 4000) } }, [])
  return <div className="avisos" role="status" aria-live="polite">{t && <p>{t}</p>}</div>
}

/** Barras agrupadas; o valor aparece também como texto para leitor de tela. */
export function Barras({ dados, series, formato = dinheiro }: { dados: { r: string; v: number[]; atual?: boolean }[]; series: { nome: string; cor: string }[]; formato?: (v: number) => string }) {
  const [foco, setFoco] = useState<number | null>(null)
  const max = Math.max(1, ...dados.flatMap(d => d.v)), i = foco ?? Math.max(0, dados.findIndex(d => d.atual)), d = dados[i]
  if (dados.every(x => x.v.every(v => v === 0))) return <p className="nada">O gráfico aparece quando houver lançamentos.</p>
  return <div className="barras"><p className="leitura"><b>{d.r}</b>{series.map((s, k) => <span key={s.nome}><i style={{ background: s.cor }} />{s.nome} {formato(d.v[k])}</span>)}</p>
    <div className="eixo">{dados.map((x, n) => <button key={n} type="button" aria-label={`${x.r}: ${series.map((s, k) => s.nome + ' ' + formato(x.v[k])).join(', ')}`} aria-pressed={n === i} onClick={() => setFoco(n)} onMouseEnter={() => setFoco(n)}>
      <span>{x.v.map((v, k) => <i key={k} style={{ height: `${v ? Math.max(2, v / max * 100) : 0}%`, background: series[k].cor }} />)}</span><small>{x.r}</small></button>)}</div></div>
}
