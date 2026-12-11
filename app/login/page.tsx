import Link from 'next/link'
import { Brand } from '@/components/brand'
import { LoginForm } from '@/components/login'
import { configured } from '@/lib/supabase'
export const metadata = { title: 'Iniciar sesión' }

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; access?: string }> }) {
  const params = await searchParams
  return <><header className="site-header"><div className="wrap header-row"><Brand /><Link className="text-link" href="/">Volver al inicio</Link></div></header>
    <main id="contenido" className="login-shell"><div className="panel login-card">
      <p className="eyebrow">Portal de soporte</p><h1>Iniciar sesión</h1>
      <p>Usa la cuenta que te proporcionó tu equipo para reportar y consultar incidentes.</p>
      <LoginForm next={params.next === '/incidentes/nuevo' ? params.next : '/incidentes'} denied={params.access === 'denied'} available={configured()} />
    </div></main></>
}
