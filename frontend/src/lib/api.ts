import { createClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import type { Reg } from './formato'

const API = process.env.NEXT_PUBLIC_API_URL!
export const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
  auth: { storageKey: 'gestao-ormelez', persistSession: true, autoRefreshToken: true },
})
export class ErroApi extends Error { constructor(m: string, public status: number) { super(m) } }
const esperar = (ms: number) => new Promise(r => setTimeout(r, ms))

/** O servidor gratuito dorme sem uso; chamar cedo adianta o despertar. */
export const acordar = () => { fetch(API + '/health').catch(() => {}) }

export async function chamar<T = Reg>(caminho: string, corpo?: unknown, metodo = corpo === undefined ? 'GET' : 'POST'): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const publico = caminho === '/entrar'
  if (!publico && !data.session) throw new ErroApi('Sua sessão expirou. Entre novamente.', 401)
  // Repetir é seguro: cada lançamento leva um identificador próprio e não duplica.
  for (let t = 0; ; t++) {
    let r: Response
    try {
      r = await fetch(API + (publico ? caminho : '/api' + caminho), {
        method: metodo, headers: { ...(publico ? {} : { authorization: 'Bearer ' + data.session!.access_token }), ...(corpo === undefined ? {} : { 'content-type': 'application/json' }) },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      })
    } catch {
      if (t < 3) { await esperar(2000 * (t + 1)); continue }
      throw new ErroApi('Sem conexão com o servidor. Verifique a internet e tente de novo.', 0)
    }
    const j = await r.json().catch(() => null)
    if (r.ok) return j as T
    if (!j?.erro && r.status >= 502 && t < 6) { await esperar(5000); continue }
    if (r.status === 401 && !publico) await supabase.auth.signOut({ scope: 'local' })
    throw new ErroApi(j?.erro ?? 'Não foi possível concluir. Tente novamente.', r.status)
  }
}
export const qs = (o: Reg) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v)); const s = p.toString(); return s ? '?' + s : '' }

// Depois de cada gravação, tudo que está na tela é recarregado.
const ouvintes = new Set<() => void>()
export const atualizarTudo = () => ouvintes.forEach(f => f())

export function useApi<T = Reg>(caminho: string | null) {
  const [e, setE] = useState<{ de: string | null; dados?: T; erro?: string }>({ de: null })
  const buscar = useCallback(() => {
    if (!caminho) return () => {}
    let vale = true
    chamar<T>(caminho).then(dados => vale && setE({ de: caminho, dados }), x => vale && setE(a => ({ de: caminho, dados: a.de === caminho ? a.dados : undefined, erro: x.message })))
    return () => { vale = false }
  }, [caminho])
  useEffect(() => { let fim = buscar(); const f = () => { fim(); fim = buscar() }; ouvintes.add(f); return () => { fim(); ouvintes.delete(f) } }, [buscar])
  const carregando = e.de !== caminho
  return { dados: carregando ? undefined : e.dados, erro: carregando ? undefined : e.erro, carregando, tentar: buscar }
}
