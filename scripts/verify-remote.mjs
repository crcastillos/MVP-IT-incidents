import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import sharp from 'sharp'

const origin = 'http://127.0.0.1:3051'
const bucket = 'incident-attachments'
const reportFile = new URL('../node_modules/.cache/incidents-verification.json', import.meta.url)
const alternateContact = '20000000-0000-4000-8000-000000000002'

function data(result, label) {
  if (result.error) throw new Error(label + ' (' + (result.error.code || result.error.status || 'error') + ')')
  return result.data
}

const cookieHeader = (jar) => [...jar].map(([name, value]) => name + '=' + encodeURIComponent(value)).join('; ')

async function portalPage(path, jar) {
  const response = await fetch(origin + path, {
    headers: { Cookie: cookieHeader(jar) }, redirect: 'manual', signal: AbortSignal.timeout(20000),
  })
  return { status: response.status, html: await response.text() }
}

export async function verifyRemote({ url, publishable, users }) {
  const report = { project: 'gbarojigdepcxamqadoi', verified: [], tickets: [], ok: false }
  const sessions = []
  let step = 'Servidor local'
  try {
    assert.equal(url, 'https://gbarojigdepcxamqadoi.supabase.co')
    const login = await fetch(origin + '/login', { signal: AbortSignal.timeout(20000) })
    assert(login.ok)
    await login.text()
    step = 'Inicio de sesión y roles'
    for (const user of users) {
      const jar = new Map()
      const client = createServerClient(url, publishable, {
        cookies: {
          getAll: () => [...jar].map(([name, value]) => ({ name, value })),
          setAll: (items) => {
            for (const { name, value } of items) {
              if (value) jar.set(name, value)
              else jar.delete(name)
            }
          },
        },
      })
      const result = data(await client.auth.signInWithPassword({ email: user.email, password: user.password }), step)
      sessions.push({ client, jar })
      const profile = data(await client.from('profiles').select('role, contact_id').eq('id', result.user.id).single(), step)
      assert.equal(profile.role, user.role)
      assert.equal(profile.contact_id, user.contact_id)
    }
    const [{ client: tech, jar: techJar }, { client: customer, jar }] = sessions
    const anon = createClient(url, publishable, { auth: { persistSession: false } })
    const marker = 'QA ' + randomUUID().slice(0, 8)
    const [techPortal, clientPortal] = await Promise.all([portalPage('/incidentes', techJar), portalPage('/incidentes', jar)])
    assert.equal(techPortal.status, 200)
    assert.match(techPortal.html, /Gestionar|Reportar un incidente/)
    assert.equal(clientPortal.status, 200)
    assert.match(clientPortal.html, /Mis incidentes/)
    report.verified.push(step)
    console.log('Verificado: ' + step)

    step = 'Alta de Técnico y Cliente'
    const contacts = data(await tech.from('contacts').select('id, company_id')
      .in('id', [users[1].contact_id, alternateContact]), 'Contactos de demostración')
    const primary = contacts.find((item) => item.id === users[1].contact_id)
    const alternate = contacts.find((item) => item.id === alternateContact)
    assert(primary && alternate && primary.company_id === alternate.company_id)
    const asset = data(await tech.from('assets').select('id').eq('company_id', primary.company_id).limit(1).single(), 'Activo')
    const classification = data(await tech.from('classifications').select('id').eq('prefix', 'HW').single(), 'Clasificación')
    async function create(client, contact, label) {
      const draft = randomUUID()
      data(await client.rpc('prepare_comment', { draft, ticket: null, photos: 0, video: false }), 'Borrador')
      const id = data(await client.rpc('publish_comment', {
        draft, ticket: null, company: contact.company_id, asset: asset.id, contact: contact.id,
        classification: classification.id, title: marker + ' · ' + label, message: 'Incidente ficticio de verificación.',
      }), 'Publicación')
      report.tickets.push(id)
      return id
    }
    const other = await create(tech, alternate, 'Técnico para otro contacto')
    const own = await create(customer, primary, 'Cliente')
    const techTickets = data(await tech.from('incidents').select('id,number').in('id', [other, own]), 'Listado de Técnico')
    assert.equal(techTickets.length, 2)
    assert.equal(new Set(techTickets.map((item) => item.number)).size, 2)
    report.numbers = techTickets.map((item) => item.number)
    report.verified.push(step)
    console.log('Verificado: ' + step)

    step = 'Comentarios de ambos roles'
    async function post(client, ticket, message, draft = randomUUID()) {
      data(await client.rpc('prepare_comment', { draft, ticket, photos: 0, video: false }), 'Borrador del comentario')
      data(await client.rpc('publish_comment', {
        draft, ticket, company: null, asset: null, contact: null,
        classification: null, title: null, message,
      }), 'Publicar comentario')
    }
    await post(tech, own, 'Comentario ficticio del Técnico.')
    await post(customer, own, 'Respuesta ficticia del Cliente.')
    const messages = data(await customer.from('comments').select('body,author_role').eq('incident_id', own)
      .not('published_at', 'is', null), 'Conversación')
    assert(messages.some((item) => item.author_role === 'technician' && item.body === 'Comentario ficticio del Técnico.'))
    assert(messages.some((item) => item.author_role === 'customer' && item.body === 'Respuesta ficticia del Cliente.'))
    report.verified.push(step)
    console.log('Verificado: ' + step)

    step = 'Privacidad por contacto'
    const ownVisible = data(await customer.from('incidents').select('id').in('id', [other, own]), 'Listado de Cliente')
    assert.deepEqual(ownVisible.map((item) => item.id), [own])
    assert.deepEqual(data(await customer.from('comments').select('id').eq('incident_id', other), 'Conversación ajena'), [])
    assert((await customer.rpc('prepare_comment', { draft: randomUUID(), ticket: other, photos: 0, video: false })).error)
    report.verified.push(step)
    console.log('Verificado: ' + step)

    step = 'Carga privada y validación del adjunto'
    const draft = randomUUID()
    const slots = data(await customer.rpc('prepare_comment', { draft, ticket: own, photos: 1, video: false }), 'Reserva de foto')
    assert.equal(slots.length, 1)
    const path = slots[0].object_path
    const png = await sharp({ create: { width: 24, height: 24, channels: 3, background: '#2856d9' } }).png().toBuffer()
    data(await customer.storage.from(bucket).upload(path, png, { contentType: 'image/png', upsert: false }), 'Carga directa')
    assert((await tech.storage.from(bucket).createSignedUrl(path, 30)).error)
    const response = await fetch(origin + '/api/attachments', {
      method: 'POST',
      headers: {
        Origin: origin, 'Content-Type': 'application/json',
        Cookie: cookieHeader(jar),
      },
      body: JSON.stringify({ path }), signal: AbortSignal.timeout(30000),
    })
    if (!response.ok) {
      const result = await response.json().catch(() => ({}))
      report.attachmentStatus = { status: response.status, code: result.code }
      throw new Error('La ruta de validación rechazó el adjunto.')
    }
    data(await customer.rpc('publish_comment', {
      draft, ticket: own, company: null, asset: null, contact: null,
      classification: null, title: null, message: 'Foto ficticia de verificación.',
    }), 'Publicación con foto')
    for (const client of [customer, tech]) {
      const { signedUrl } = data(await client.storage.from(bucket).createSignedUrl(path, 30), 'Enlace privado')
      const download = await fetch(signedUrl, { redirect: 'error', signal: AbortSignal.timeout(10000) })
      assert(download.ok)
      assert.deepEqual(Buffer.from(await download.arrayBuffer()), png)
    }
    assert((await anon.storage.from(bucket).createSignedUrl(path, 30)).error)
    assert(!(await fetch(url + '/storage/v1/object/public/' + bucket + '/' + path)).ok)
    report.verified.push(step)
    report.ok = true
    console.log('Verificado: ' + step)
  } catch {
    report.failed = step
    console.error('No se completó la comprobación: ' + step)
    throw new Error('Falló la verificación remota.')
  } finally {
    for (const { client } of sessions) await client.auth.signOut({ scope: 'local' }).catch(() => {})
    await mkdir(new URL('.', reportFile), { recursive: true })
    await writeFile(reportFile, JSON.stringify(report, null, 2), { encoding: 'utf8', mode: 0o600 })
  }
}
