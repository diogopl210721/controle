'use client'
import { Suspense, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bell, CalendarDays, Church, FileText, House, KeyRound, LogOut, Menu, Settings, TreePine, UsersRound } from 'lucide-react'
import { supabase, useApi } from '@/lib/api'
import { Sessao, useEu } from '@/lib/sessao'
import { Carregando, Janela, Marca } from '@/ui/base'

const MENU = [['/', 'Início', House, ''], ['/igreja', 'Igreja', Church, 'igreja'], ['/chacara', 'Chácara', TreePine, 'chacara'], ['/crl', 'CRL', UsersRound, 'crl'], ['/agenda', 'Agenda', CalendarDays, 'gerais']] as const
const ABAS: Record<string, [string, string][]> = {
  igreja: [['/igreja', 'Resumo'], ['/igreja/entradas', 'Entradas'], ['/igreja/despesas', 'Despesas'], ['/igreja/projetos', 'Projetos'], ['/igreja/simulacao', 'Simulação']],
  chacara: [['/chacara', 'Resumo'], ['/chacara/eventos', 'Eventos']],
  crl: [['/crl', 'Resumo'], ['/crl/alunos', 'Alunos'], ['/crl/mensalidades', 'Mensalidades'], ['/crl/entradas', 'Entradas'], ['/crl/saidas', 'Saídas']],
}

function Casca({ children }: { children: ReactNode }) {
  const rota = usePathname(), eu = useEu(), n = useApi('/notificacoes').dados?.nao_lidas ?? 0, [menu, setMenu] = useState(false)
  const area = rota.split('/')[1], ativo = (h: string) => h === '/' ? rota === '/' : rota.startsWith(h)
  const extras = <><Link href="/relatorios" onClick={() => setMenu(false)} aria-current={ativo('/relatorios') ? 'page' : undefined}><FileText aria-hidden />Relatórios</Link>
    <Link href="/configuracoes" onClick={() => setMenu(false)} aria-current={ativo('/configuracoes') ? 'page' : undefined}><Settings aria-hidden />Configurações</Link>
    <Link href="/senha" onClick={() => setMenu(false)}><KeyRound aria-hidden />Trocar senha</Link><button onClick={() => supabase.auth.signOut({ scope: 'local' })}><LogOut aria-hidden />Sair</button></>
  const sino = <Link href="/notificacoes" className="sino" aria-label={n ? `Alertas: ${n} não lidos` : 'Alertas'}><Bell aria-hidden /><span>Alertas</span>{n > 0 && <i>{n > 99 ? '99+' : n}</i>}</Link>
  return <div className="casca" data-area={area in ABAS ? area : area === 'agenda' ? 'gerais' : undefined}>
    <aside><Link href="/" className="inicio"><Marca /></Link><nav aria-label="Menu principal">{MENU.map(([h, r, I, c]) => <Link key={h} href={h} data-area={c || undefined} aria-current={ativo(h) ? 'page' : undefined}><I aria-hidden />{r}</Link>)}<hr />{sino}{extras}</nav><p className="quem">{eu.nome}</p></aside>
    <div className="topo"><Link href="/"><Marca /></Link>{sino}<button className="icone" aria-label="Abrir menu" onClick={() => setMenu(true)}><Menu /></button></div>
    <div className="pagina">{ABAS[area] && <nav className="abas" aria-label="Seções">{ABAS[area].map(([h, r]) => <Link key={h} href={h} aria-current={rota === h ? 'page' : undefined}>{r}</Link>)}</nav>}<main>{children}</main></div>
    <nav className="inferior" aria-label="Menu principal">{MENU.map(([h, r, I, c]) => <Link key={h} href={h} data-area={c || undefined} aria-current={ativo(h) ? 'page' : undefined}><I aria-hidden /><span>{r}</span></Link>)}</nav>
    {menu && <Janela titulo={eu.nome} onFechar={() => setMenu(false)}><nav className="menu">{extras}</nav></Janela>}
  </div>
}
export default function Layout({ children }: { children: ReactNode }) { return <Sessao><Suspense fallback={<Carregando />}><Casca>{children}</Casca></Suspense></Sessao> }
