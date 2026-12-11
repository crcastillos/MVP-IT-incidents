import { createClient } from '@supabase/supabase-js'

class DemoError extends Error {}

const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
const users = [
  { email: 'soporte@demomvp.com', password: process.env.INCIDENTS_DEMO_SUPPORT_PASSWORD, display_name: 'Soporte IT', role: 'technician', contact_id: null },
  { email: 'cliente@demomvp.com', password: process.env.INCIDENTS_DEMO_CUSTOMER_PASSWORD, display_name: 'Lucía Rivera', role: 'customer', contact_id: '20000000-0000-4000-8000-000000000001' },
]
delete process.env.INCIDENTS_DEMO_SUPPORT_PASSWORD
delete process.env.INCIDENTS_DEMO_CUSTOMER_PASSWORD

try {
  const url = new URL(endpoint)
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  const isDemo = url.origin === 'https://gbarojigdepcxamqadoi.supabase.co' && process.argv.includes('--remote-demo')
  if (!(isLocal || isDemo) || !key || users.some((user) => !user.password)) {
    throw new DemoError('Verifica el proyecto, la clave de servidor y las contraseñas acordadas.')
  }
  const authOptions = { autoRefreshToken: false, persistSession: false }
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (isDemo) {
    if (!publishable) throw new DemoError('Falta la clave publicable del proyecto demo.')
    const settings = await fetch(url.origin + '/auth/v1/settings', {
      headers: { apikey: publishable }, redirect: 'error', signal: AbortSignal.timeout(10000),
    })
    if (!settings.ok || (await settings.json()).disable_signup !== true) {
      throw new DemoError('Verifica la clave publicable y que el registro público esté desactivado.')
    }
  }
  const client = createClient(url.origin, key, { auth: authOptions })
  async function findExisting(email) {
    for (let page = 1; ; page++) {
      const { data, error } = await client.auth.admin.listUsers({ page, perPage: 100 })
      if (error) throw new DemoError('No se pudo verificar una cuenta demo existente.')
      const found = data.users.find((user) => user.email?.toLowerCase() === email)
      if (found || data.users.length < 100) return found
    }
  }
  for (const { email, password, ...profile } of users) {
    const { data, error } = await client.auth.admin.createUser({ email, password, email_confirm: true })
    let user = data.user
    if (error && ['email_exists', 'user_already_exists'].includes(error.code)) {
      user = await findExisting(email)
      if (!user?.email_confirmed_at) throw new DemoError('La cuenta demo existente requiere revisión manual.')
    }
    if (error?.code === 'weak_password') throw new DemoError('Supabase rechazó la contraseña según la política del proyecto.')
    if (!user) throw new DemoError('No se pudo provisionar una cuenta demo.')
    const existing = await client.from('profiles').select('role,contact_id').eq('id', user.id).maybeSingle()
    if (existing.error) throw new DemoError('No se pudo verificar el perfil demo. Revisa la migración.')
    if (existing.data && (existing.data.role !== profile.role || existing.data.contact_id !== profile.contact_id)) {
      throw new DemoError('Un perfil demo existente tiene otro alcance. Revísalo antes de continuar.')
    }
    if (!existing.data) {
      const { error: profileError } = await client.from('profiles').insert({ id: user.id, ...profile })
      if (profileError) throw new DemoError('No se pudo vincular el perfil demo. Revisa la migración.')
    }
    if (publishable) {
      const scopedClient = createClient(url.origin, publishable, { auth: authOptions })
      const signIn = await scopedClient.auth.signInWithPassword({ email, password })
      if (signIn.error || signIn.data.user?.id !== user.id) {
        throw new DemoError('No se pudo comprobar el inicio de sesión de ' + email + '. Revisa la contraseña acordada.')
      }
      const signedProfile = await scopedClient.from('profiles').select('role,contact_id').eq('id', user.id).single()
      await scopedClient.auth.signOut({ scope: 'local' })
      if (signedProfile.error || signedProfile.data.role !== profile.role || signedProfile.data.contact_id !== profile.contact_id) {
        throw new DemoError('El perfil no quedó disponible al iniciar sesión con ' + email + '.')
      }
      console.log('Inicio de sesión y perfil verificados: ' + email)
    }
    console.log('Cuenta demo lista para acceso restringido: ' + email)
  }
  if (isDemo && process.argv.includes('--verify')) {
    const { verifyRemote } = await import('./verify-remote.mjs')
    await verifyRemote({ url: url.origin, publishable, users })
  }
} catch (error) {
  console.error(error instanceof DemoError ? error.message : 'Revisa la configuración de Supabase.')
  process.exitCode = 1
}
