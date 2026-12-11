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
  if (!(isLocal || isDemo) || !key || users.some((user) => !user.password || user.password.length < 12)) {
    throw new DemoError('Verifica el proyecto, la clave de servidor y las dos contraseñas de al menos 12 caracteres.')
  }
  if (users[0].password === users[1].password) throw new DemoError('Usa una contraseña distinta para cada cuenta.')
  const client = createClient(url.origin, key, { auth: { autoRefreshToken: false, persistSession: false } })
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
    console.log('Cuenta demo lista para acceso restringido: ' + email)
  }
} catch (error) {
  console.error(error instanceof DemoError ? error.message : 'Revisa la configuración de Supabase.')
  process.exitCode = 1
}
