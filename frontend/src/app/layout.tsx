import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import '@fontsource-variable/figtree/wght.css'
import './globals.css'
import { Avisos } from '@/ui/base'

const base = process.env.NEXT_PUBLIC_BASE_PATH || ''
export const metadata: Metadata = { title: 'Gestão Ormelez', description: 'Administração da igreja, da chácara e do CRL', manifest: base + '/manifest.json', icons: { icon: base + '/icone.svg', apple: base + '/icone-192.png' }, robots: { index: false }, appleWebApp: { capable: true, title: 'Ormelez' }, formatDetection: { telephone: false } }
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' }
export default function Raiz({ children }: { children: ReactNode }) { return <html lang="pt-BR"><body>{children}<Avisos /></body></html> }
