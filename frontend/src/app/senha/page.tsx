'use client'
import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/api'
import { avisar, Marca } from '@/ui/base'

export default function Senha() {
  const router = useRouter(), [a, setA] = useState(''), [b, setB] = useState(''), [ver, setVer] = useState(false), [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(false)
  useEffect(() => { supabase.auth.getSession().then(({ data }) => { if (!data.session) router.replace('/entrar') }) }, [router])
  const salvar = async (e: FormEvent) => {
    e.preventDefault(); if (ocupado) return
    if (a.length < 8) return setErro('Use pelo menos 8 caracteres.')
    if (a !== b) return setErro('As duas senhas estão diferentes.')
    setOcupado(true); setErro('')
    const { error } = await supabase.auth.updateUser({ password: a })
    if (error) { setOcupado(false); return setErro(error.code === 'same_password' ? 'Escolha uma senha diferente da atual.' : error.code === 'weak_password' ? 'Senha fraca. Misture letras e números.' : 'Não foi possível trocar a senha. Saia, entre de novo e tente outra vez.') }
    avisar('Senha criada.'); router.replace('/')
  }
  return <main className="centro"><form className="acesso" onSubmit={salvar}><Marca grande /><h1>Crie a sua senha</h1><p>Ela vale só para você. Use pelo menos 8 caracteres, com letras e números.</p>
    <div className="campo"><label htmlFor="a">Nova senha</label><input id="a" type={ver ? 'text' : 'password'} autoComplete="new-password" value={a} onChange={e => setA(e.target.value)} /></div>
    <div className="campo"><label htmlFor="b">Repita a nova senha</label><input id="b" type={ver ? 'text' : 'password'} autoComplete="new-password" value={b} onChange={e => setB(e.target.value)} /></div>
    <label className="sim"><input type="checkbox" checked={ver} onChange={e => setVer(e.target.checked)} /><span>Mostrar senha</span></label>
    {erro && <p className="erro" role="alert">{erro}</p>}
    <button className="botao" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar senha'}</button><button type="button" className="botao texto" onClick={() => supabase.auth.signOut({ scope: 'local' }).then(() => router.replace('/entrar'))}>Sair</button></form></main>
}
