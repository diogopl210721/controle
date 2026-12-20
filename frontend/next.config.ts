import type { NextConfig } from 'next'

// Para publicar em www.ieqvilareal.com.br/controle: NEXT_PUBLIC_BASE_PATH=/controle
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''
const api = process.env.NEXT_PUBLIC_API_URL ?? '', supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const dev = process.env.NODE_ENV === 'development'

const config: NextConfig = {
  basePath,
  poweredByHeader: false,
  turbopack: { root: __dirname },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: [`default-src 'self'`, `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`, `style-src 'self' 'unsafe-inline'`,
          `img-src 'self' data: blob:`, `font-src 'self' data:`, `connect-src 'self' ${api} ${supabase}`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`].join('; ') },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'same-origin' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    }]
  },
}
export default config
