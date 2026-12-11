import Link from 'next/link'
import { ArrowUpRight, ClipboardList, Plus } from 'lucide-react'
import { requireUser } from '@/lib/supabase'
import { dateLabel, labels, type Status } from '@/lib/domain'
export const metadata = { title: 'Incidentes' }

export default async function Incidents({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const {client, profile} = await requireUser()
  const page = Math.max(1, Math.min(10000, Number((await searchParams).page) || 1) | 0)
  const {data, error, count} = await client.from('incidents').select('id,number,title,status,created_at,companies(name)', { count: 'exact' })
    .order('created_at', { ascending: false }).order('id', { ascending: false }).range((page - 1) * 20, page * 20 - 1)
  return <>
    <div className="page-heading"><div><p className="eyebrow">{profile.display_name}</p><h1>{profile.role === 'technician' ? 'Incidentes' : 'Mis incidentes'}</h1></div>
      <Link className="button primary" href="/incidentes/nuevo"><Plus size={19} aria-hidden /> Reportar un incidente</Link></div>
    {error ? <p className="feedback error" role="alert">No pudimos cargar los incidentes. Recarga la página.</p> : data?.length ?
      <ul className="ticket-list">{data.map((item) => <li key={item.id}><Link href={'/incidentes/' + item.id}>
        <div><small>{item.number} · {dateLabel(item.created_at)}</small><strong>{item.title}</strong></div>
        <span className={'status ' + item.status}>{labels[item.status as Status]}</span><ArrowUpRight className="row-arrow" size={18} aria-hidden />
      </Link></li>)}</ul> : <div className="panel empty"><ClipboardList size={33} aria-hidden /><h2>{page > 1 ? 'No hay incidentes en esta página' : 'Aún no hay incidentes'}</h2><p>Cuando se registre un reporte, lo encontrarás en este listado.</p></div>}
    {((count ?? 0) > page * 20 || page > 1) && <nav className="pagination" aria-label="Páginas">
      {page > 1 && <Link href={'?page=' + (page - 1)}>Anterior</Link>}
      <span>Página {page}</span>{(count ?? 0) > page * 20 && <Link href={'?page=' + (page + 1)}>Siguiente</Link>}
    </nav>}
  </>
}
