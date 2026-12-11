import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/supabase'
import { bucket, dateLabel, labels, uuidPattern, type Status } from '@/lib/domain'
import { ReportForm } from '@/components/report-form'
import { TicketControls } from '@/components/ticket-controls'

export const metadata = { title: 'Detalle del incidente' }

export default async function Detail({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }>
}) {
  const { id } = await params
  if (!uuidPattern.test(id)) notFound()
  const { client, profile } = await requireUser()
  const page = Math.max(1, Math.min(10000, Number((await searchParams).page) || 1) | 0)
  const [{ data: ticket, error: ticketError }, comments, events, classifications] = await Promise.all([
    client.from('incidents').select('*,companies(name),assets(name),contacts(name),classifications(name)').eq('id', id).maybeSingle(),
    client.from('comments').select('id,body,author_name,author_role,published_at,attachments(slot, object_path, mime)', { count: 'exact' })
      .eq('incident_id', id).not('published_at', 'is', null).order('published_at', { ascending: false }).order('id').range((page - 1) * 20, page * 20 - 1),
    client.from('incident_status_events').select('id,actor_name,new_status,created_at').eq('incident_id', id).order('id', { ascending: false }).limit(20),
    profile.role === 'technician' ? client.from('classifications').select('id,name').order('name') : Promise.resolve({ data: [], error: null }),
  ])
  if (ticketError) return <p className="feedback error" role="alert">No pudimos cargar el incidente. Recarga la página.</p>
  if (!ticket) notFound()
  const paths = (comments.data ?? []).flatMap((comment) => comment.attachments.map((item) => item.object_path))
  const signed = paths.length ? await client.storage.from(bucket).createSignedUrls(paths, 120) : { data: [] }
  const urls = new Map((signed.data ?? []).filter((entry) => entry.path && entry.signedUrl).map((entry) => [entry.path, entry.signedUrl]))
  const status = ticket.status as Status
  const contact = ticket.contacts?.name ?? 'Contacto reportante'
  return <><Link className="back" href="/incidentes">← Volver a incidentes</Link>
    <div className="page-heading"><div><p className="eyebrow">{ticket.number}</p><h1>{ticket.title}</h1></div>
      <span className={'status ' + status}>{labels[status]}</span></div>
    <div className="ticket-sections">
      <section className="panel"><h2>Datos del incidente</h2><dl className="detail-grid">
        <div><dt>Empresa cliente</dt><dd>{ticket.companies?.name}</dd></div>
        <div><dt>Activo TI</dt><dd>{ticket.assets?.name}</dd></div>
        <div><dt>Contacto reportante</dt><dd>{contact}</dd></div>
        <div><dt>Clasificación</dt><dd>{ticket.classifications?.name}</dd></div>
        <div><dt>Creación</dt><dd>{dateLabel(ticket.created_at)}</dd></div>
        {ticket.closed_at && <div><dt>Cierre</dt><dd>{dateLabel(ticket.closed_at)}</dd></div>}
      </dl></section>
      {profile.role === 'technician' && status !== 'closed' && (classifications.error
        ? <p className="feedback error" role="alert">No pudimos cargar las clasificaciones.</p>
        : <TicketControls key={ticket.version} id={id} version={ticket.version} current={status}
          classificationId={ticket.classification_id} classifications={classifications.data ?? []} />)}
      <section className="panel"><h2>Conversación</h2>
        {comments.error ? <p className="feedback error" role="alert">No pudimos cargar los comentarios.</p> :
          <ol className="comment-list">{comments.data?.map((comment) => <li key={comment.id}>
            <header><div><strong>{comment.author_name}</strong> <span>· {comment.author_role === 'technician' ? 'Técnico' : 'Cliente'}</span></div>
              <time dateTime={comment.published_at}>{dateLabel(comment.published_at)}</time></header>
            <p>{comment.body}</p>
            <div className="media-list">{[...comment.attachments].sort((a,b) => a.slot - b.slot).map((item) => {
              const source = urls.get(item.object_path)
              if (!source) return <small key={item.object_path}>Adjunto no disponible. Actualiza la página.</small>
              if (item.mime === 'video/mp4') return <video key={item.object_path} controls preload="metadata" aria-label="Video adjunto"><source src={source} type={item.mime} /></video>
              return <a key={item.object_path} href={source} target="_blank" rel="noreferrer"><img src={source} alt={'Foto adjunta ' + item.slot} loading="lazy" /></a>
            })}</div>
          </li>)}</ol>}
        {((comments.count ?? 0) > page * 20 || page > 1) && <nav className="pagination" aria-label="Páginas de comentarios">
          {page > 1 && <Link href={'?page=' + (page - 1)}>Comentarios más recientes</Link>}
          {(comments.count ?? 0) > page * 20 && <Link href={'?page=' + (page + 1)}>Comentarios anteriores</Link>}
        </nav>}
      </section>
      {status !== 'closed' && <ReportForm ticket={id} />}
      <section className="panel"><h2>Últimos cambios de estado</h2>
        {events.error ? <p className="feedback error" role="alert">No pudimos cargar el historial.</p> :
          <ol className="events">{events.data?.map((event) => <li key={event.id}><strong>{labels[event.new_status as Status]}</strong><br />
            <small>{event.actor_name} · {dateLabel(event.created_at)}</small></li>)}</ol>}
      </section>
    </div>
  </>
}
