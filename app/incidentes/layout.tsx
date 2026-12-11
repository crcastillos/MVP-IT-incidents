import Link from 'next/link'
import { Brand } from '@/components/brand'
import { logout } from '@/app/actions'

export const dynamic = 'force-dynamic'

export default function IncidentsLayout({ children }: { children: React.ReactNode }) {
  return <><header className="site-header"><div className="wrap header-row"><Brand /><nav aria-label="Portal">
    <Link href="/incidentes">Incidentes</Link><form action={logout}><button className="button secondary compact">Cerrar sesión</button></form>
  </nav></div></header><main id="contenido" className="wrap portal">{children}</main></>
}
