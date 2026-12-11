'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { configured, serverClient, requireUser } from '@/lib/supabase'
import { humanError, labels, uuidPattern, type Status } from '@/lib/domain'

export async function login(_previous: string, form: FormData): Promise<string> {
  if (!configured()) return 'El acceso todavía no está disponible. Contacta a la persona que administra la demo.'
  const email = String(form.get('email') ?? '').trim()
  const password = String(form.get('password') ?? '')
  const client = await serverClient()
  const { error } = await client.auth.signInWithPassword({ email, password })
  if (error) return 'No pudimos iniciar sesión. Revisa tu correo y contraseña.'
  const { data: profile } = await client.from('profiles').select('id').maybeSingle()
  if (!profile) {
    await client.auth.signOut()
    return 'Tu cuenta todavía no tiene acceso a Incidentes IT.'
  }
  return redirect(form.get('next') === '/incidentes/nuevo' ? '/incidentes/nuevo' : '/incidentes')
}

export async function logout() {
  if (configured()) await (await serverClient()).auth.signOut()
  redirect('/')
}

export async function prepare(draft: string, ticket: string | null, photos: number, video: boolean) {
  const { client } = await requireUser()
  if (!uuidPattern.test(draft) || (ticket && !uuidPattern.test(ticket)) || !Number.isInteger(photos) ||
    photos < 0 || photos > 5 || typeof video !== 'boolean') return { error: humanError() }
  const { data, error } = await client.rpc('prepare_comment', { draft, ticket, photos, video })
  if (error) return { error: humanError(error.message) }
  return { slots: data as { slot: number; object_path: string; ready: boolean }[] }
}

export async function publish(draft: string, ticket: string | null, form: FormData) {
  const { client } = await requireUser()
  if (!uuidPattern.test(draft) || (ticket && !uuidPattern.test(ticket))) return { error: humanError() }
  const catalog = ['company', 'asset', 'contact', 'classification'].map((name) => String(form.get(name) ?? ''))
  if (!ticket && catalog.some((id) => !uuidPattern.test(id))) return { error: humanError('invalid_catalog') }
  const [company, asset, contact, classification] = ticket ? [null, null, null, null] : catalog
  const { data, error } = await client.rpc('publish_comment', {
    draft, ticket, company, asset, contact, classification,
    message: String(form.get('comment') ?? '').trim(),
    title: String(form.get('title') ?? '').trim(),
  })
  if (error) return { error: humanError(error.message) }
  revalidatePath('/incidentes')
  revalidatePath('/incidentes/' + data)
  return { id: String(data) }
}

export async function updateTicket(ticket: string, version: number, status: Status, classification: string) {
  const { client, profile } = await requireUser()
  if (profile.role !== 'technician' || !uuidPattern.test(ticket) || !uuidPattern.test(classification) ||
    !Object.hasOwn(labels, status) || !Number.isInteger(version)) return { error: humanError('forbidden') }
  const { error } = await client.rpc('update_incident', {
    ticket, expected_version: version, next_status: status, classification,
  })
  if (error) return { error: humanError(error.message) }
  revalidatePath('/incidentes')
  revalidatePath('/incidentes/' + ticket)
  return {}
}
