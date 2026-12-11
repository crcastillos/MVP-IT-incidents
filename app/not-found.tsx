import Link from 'next/link'
import { Brand } from '@/components/brand'

export default function NotFound() {
  return <><header className="site-header"><div className="wrap header-row"><Brand /></div></header>
    <main id="contenido" className="wrap portal"><div className="panel empty">
      <h1>No encontramos esta página</h1><p>Revisa el enlace o vuelve al listado de incidentes.</p>
      <Link className="button primary" href="/incidentes">Ver incidentes</Link>
    </div></main></>
}
