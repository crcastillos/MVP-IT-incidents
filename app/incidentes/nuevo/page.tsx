import Link from 'next/link'
import { redirect } from 'next/navigation'
import { configured, requireUser, serverClient } from '@/lib/supabase'
import { ReportForm } from '@/components/report-form'
export const metadata = { title: 'Reportar un incidente' }
export default async function NewIncident() {
  if (!configured()) redirect('/login?next=/incidentes/nuevo')
  if (!(await (await serverClient()).auth.getUser()).data.user) redirect('/login?next=/incidentes/nuevo')
  const { client, profile } = await requireUser()
  const [companies, assets, contacts, classifications] = await Promise.all([
    client.from('companies').select('id,name').order('name'),
    client.from('assets').select('id,name,company_id').order('name'),
    client.from('contacts').select('id,name,company_id').order('name'),
    client.from('classifications').select('id,name').order('name'),
  ])
  const failed = [companies, assets, contacts, classifications].some((result) => result.error)
  return <><Link className="back" href="/incidentes">← Volver a incidentes</Link>
    <div className="page-heading"><div><h1>Reportar un incidente</h1><p>Selecciona el equipo afectado y cuéntanos qué ocurrió.</p></div></div>
    {failed ? <p className="feedback error" role="alert">No pudimos cargar las opciones. Recarga la página.</p> :
      <ReportForm catalog={{ companies: companies.data ?? [], assets: assets.data ?? [], contacts: contacts.data ?? [], classifications: classifications.data ?? [] }} ownContact={profile.contact_id} />}
  </>
}
