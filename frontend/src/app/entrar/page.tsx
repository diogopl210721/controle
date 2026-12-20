'use client'
import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { acordar, chamar, supabase } from '@/lib/api'
import { Marca } from '@/ui/base'

const mascara = (t: string) => { let d = t.replace(/\D/g, ''); if (d.length > 11 && d.startsWith('55')) d = d.slice(2); d = d.slice(0, 11); return d.length < 3 ? d : `(${d.slice(0, 2)}) ${d.length > 7 ? d.slice(2, -4) + '-' + d.slice(-4) : d.slice(2)}` }

export default function Entrar() {
  const router = useRouter(), [fone, setFone] = useState(''), [senha, setSenha] = useState(''), [ver, setVer] = useState(false), [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(false)
  useEffect(() => { acordar(); supabase.auth.getSession().then(({ data }) => { if (data.session) router.replace('/') }) }, [router])
  const entrar = async (e: FormEvent) => {
    e.preventDefault(); if (ocupado) return
    setErro(''); setOcupado(true)
    try {
      const s = await chamar<{ access_token: string; refresh_token: string }>('/entrar', { telefone: fone, senha })
      const { error } = await supabase.auth.setSession(s); if (error) throw new Error('Não foi possível abrir a sessão. Tente de novo.')
      router.replace('/')
    } catch (x) { setErro((x as Error).message); setOcupado(false) }
  }
  return <main className="centro"><form className="acesso" onSubmit={entrar}><Marca grande />
    <div className="campo"><label htmlFor="fone">Telefone com DDD</label><input id="fone" type="tel" inputMode="tel" autoComplete="username" value={fone} onChange={e => setFone(mascara(e.target.value))} required /></div>
    <div className="campo"><label htmlFor="senha">Senha</label><input id="senha" type={ver ? 'text' : 'password'} autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} required /></div>
    <label className="sim"><input type="checkbox" checked={ver} onChange={e => setVer(e.target.checked)} /><span>Mostrar senha</span></label>
    {erro && <p className="erro" role="alert">{erro}</p>}
    <button className="botao" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button></form></main>
}
