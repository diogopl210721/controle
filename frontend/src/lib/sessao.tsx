'use client'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { chamar, supabase } from './api'
import { Marca, Carregando } from '@/ui/base'

type Eu = { id: string; nome: string; perfil: 'ADMIN' | 'GESTORA' }
const Ctx = createContext<Eu | null>(null)
export const useEu = () => useContext(Ctx)!
export const useFran = () => useEu().perfil === 'GESTORA'

export function Sessao({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [eu, setEu] = useState<Eu | null>(null), [erro, setErro] = useState('')
  useEffect(() => {
    let vivo = true
    const carregar = async () => {
      setErro('')
      const { data } = await supabase.auth.getSession()
      if (!data.session) return router.replace('/entrar')
      chamar<Eu & { trocar_senha: boolean }>('/eu').then(x => { if (!vivo) return; if (x.trocar_senha) router.replace('/senha'); else setEu(x) }, x => { if (!vivo) return; if (x.status === 401) router.replace('/entrar'); else setErro(x.message) })
    }
    carregar()
    const { data: s } = supabase.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') { setEu(null); router.replace('/entrar') } })
    return () => { vivo = false; s.subscription.unsubscribe() }
  }, [router])
  if (eu) return <Ctx.Provider value={eu}>{children}</Ctx.Provider>
  return <main className="centro"><Marca grande />{erro
    ? <><p role="alert">{erro}</p><button className="botao" onClick={() => location.reload()}>Tentar de novo</button><button className="botao claro" onClick={() => supabase.auth.signOut({ scope: 'local' })}>Sair</button></>
    : <Carregando />}</main>
}
