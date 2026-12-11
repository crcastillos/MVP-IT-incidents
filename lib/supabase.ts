import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export function configured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
}
export async function serverClient() {
  const jar = await cookies()
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (items) => {
        try { for (const { name, value, options } of items) jar.set(name, value, options) }
        catch { /* Server Components cannot set cookies. The proxy handles refreshes. */ }
      },
    },
  })
}
export function adminClient() {
  if (!process.env.SUPABASE_SECRET_KEY) throw new Error('missing_storage_key')
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
export async function requireUser() {
  if (!configured()) redirect('/login')
  const client = await serverClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await client.from('profiles').select('id,display_name,role,contact_id').eq('id', user.id).maybeSingle()
  if (!profile) redirect('/login?access=denied')
  return { client, profile }
}
