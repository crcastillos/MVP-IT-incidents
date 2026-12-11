import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
const exec = promisify(execFile)
const tech = '50000000-0000-4000-8000-000000000001'
const owner = '50000000-0000-4000-8000-000000000002'
const peer = '50000000-0000-4000-8000-000000000003'
const outsider = '50000000-0000-4000-8000-000000000004'
const company = '10000000-0000-4000-8000-000000000001'
const otherCompany = '10000000-0000-4000-8000-000000000002'
const contact = '20000000-0000-4000-8000-000000000001'
const otherContact = '20000000-0000-4000-8000-000000000002'
const draft = (n) => '60000000-0000-4000-8000-' + String(n).padStart(12,'0')
const commands = ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', process.env.INCIDENTS_TEST_PORT || '55492', '-U', 'postgres', '-d', 'postgres']
async function query(sql, user) {
  const identity = user ? "set role authenticated; set request.jwt.claim.sub = '" + user + "'; " : ''
  const result = await exec(process.env.INCIDENTS_PSQL || 'psql', [...commands, '-c', identity + sql])
  return result.stdout.trim()
}
const reject = (result, reason) => assert.rejects(result, (error) => error.stderr.includes(reason))
const prepare = (id, user, ticket = 'null', photos = 0, video = false) =>
  query("select count(*) from public.prepare_comment('" + id + "'," + ticket + "," + photos + "," + video + ")", user)
const comment = (id, user, ticket) =>
  query("select public.publish_comment('" + id + "','Nuevo mensaje','" + ticket + "',null,null,null,null,null)", user)
const create = (id, user, contactId = contact, assetCompany = company) => query([
  "select public.publish_comment('" + id + "','Detalle inicial',null,'" + company + "',",
  "(select id from public.assets where company_id='" + assetCompany + "' limit 1), '" + contactId + "',",
  "(select id from public.classifications where prefix='HW'),'Falla de equipo')",
].join(''), user)

await query([
  "insert into auth.users values ('" + tech + "'),('" + owner + "'),('" + peer + "'),('" + outsider + "');",
  "insert into public.profiles values ('" + tech + "','Soporte','technician',null),",
  "('" + owner + "','Persona reportante','customer','" + contact + "'),",
  "('" + peer + "','Otra persona','customer','" + otherContact + "'),",
  "('" + outsider + "','Otra empresa','customer','20000000-0000-4000-8000-000000000003');",
].join(' '))
await prepare(draft(1), owner)
const first = await create(draft(1), owner)
assert.equal(await create(draft(1), owner), first)
await prepare(draft(2), tech)
await reject(create(draft(2), tech, contact, otherCompany), 'invalid_catalog')
await prepare(draft(3), owner)
await reject(create(draft(3), owner, otherContact), 'forbidden')
assert.equal(await query('select count(*) from incidents', tech), '1')
assert.equal(await query('select count(*) from incidents', owner), '1')
assert.equal(await query('select count(*) from incidents', peer), '0')
assert.equal(await query('select count(*) from incidents', outsider), '0')
await reject(query('set role anon; select * from incidents', null), 'permission denied')
await reject(query("update incidents set title='Cambio'", owner), 'permission denied')
assert.equal(await query('select count(*) from assets', outsider), '1')
assert.equal(await query('select count(*) from contacts', owner), '1')
assert.equal(await query('select count(*) from comments where published_at is not null', peer), '0')
console.log('OK — aislamiento por contacto y empresa, pertenencia y permisos')

const parallel = Array.from({length: 12}, (_, index) => draft(100 + index))
await Promise.all(parallel.map((id) => prepare(id, tech)))
const created = await Promise.all(parallel.map((id) => create(id, tech)))
assert.equal(new Set(created).size, 12)
assert.equal(await query("select string_agg(number, ',' order by number) from incidents", tech),
  Array.from({length: 13}, (_, index) => 'HW-' + String(index + 1).padStart(6, '0')).join(','))
console.log('OK — 12 altas concurrentes, números únicos e idempotencia')

const ticket = "'" + first + "'"
await reject(prepare(draft(4), peer, ticket), 'forbidden')
await reject(prepare(draft(4), owner, ticket, 6, false), 'invalid_slots')
assert.equal(await prepare(draft(4), owner, ticket, 5, true), '6')
const path = await query("select object_path from attachments where comment_id='" + draft(4) + "' and slot=1", owner)
const insertObject = (actor, key) => query("insert into storage.objects(bucket_id,name) values ('incident-attachments','" + key + "')", actor)
await reject(insertObject(peer, path), 'row-level security')
await reject(insertObject(owner, 'sin-reserva'), 'row-level security')
await insertObject(owner, path)
assert.equal(await query('select count(*) from storage.objects', owner), '0')
assert.equal(await query("update storage.objects set name='otro' returning name", owner), '')
await reject(comment(draft(4), owner, first), 'attachments_pending')
await prepare(draft(5), owner, ticket, 1)
const readyPath = await query("select object_path from attachments where comment_id='" + draft(5) + "'", owner)
await insertObject(owner, readyPath)
await query("update attachments set ready=true,mime='image/png',size_bytes=123 where comment_id='" + draft(5) + "'")
await comment(draft(5), owner, first)
assert.equal(await query('select count(*) from storage.objects', tech), '1')
assert.equal(await query('select count(*) from storage.objects', owner), '1')
assert.equal(await query('select count(*) from storage.objects', peer), '0')
console.log('OK — seis posiciones, publicación y acceso privado con políticas reales de Postgres')

const change = (user, version, status, prefix = 'HW') => query(
  "select update_incident('" + first + "'," + version + ",'" + status + "',(select id from classifications where prefix='" + prefix + "'))", user)
await reject(change(owner, 1, 'in_progress'), 'forbidden')
await reject(change(tech, 1, 'closed'), 'invalid_transition')
assert.equal(await change(tech, 1, 'in_progress', 'SW'), '2')
await reject(change(tech, 1, 'resolved'), 'stale_version')
assert.equal(await query("select number from incidents where id=" + ticket, tech), 'HW-000001')
assert.equal(await change(tech, 2, 'waiting_customer', 'SW'), '3')
assert.equal(await change(tech, 3, 'in_progress', 'SW'), '4')
assert.equal(await change(tech, 4, 'waiting_vendor', 'SW'), '5')
assert.equal(await change(tech, 5, 'in_progress', 'SW'), '6')
assert.equal(await change(tech, 6, 'resolved', 'SW'), '7')
await prepare(draft(6), owner, ticket)
await prepare(draft(7), owner, ticket)
const outcomes = await Promise.allSettled([change(tech, 7, 'closed', 'SW'), comment(draft(6), owner, first)])
assert.equal(outcomes[0].status, 'fulfilled')
if (outcomes[1].status === 'rejected') assert.match(outcomes[1].reason.stderr, /ticket_closed/)
await reject(comment(draft(7), owner, first), 'ticket_closed')
assert.equal(await query("select count(*) from comments c join incidents i on c.incident_id=i.id where i.id=" + ticket +
  " and c.published_at > i.closed_at", tech), '0')
assert.equal(await query("select (status='closed' and closed_at is not null)::text from incidents where id=" + ticket, owner), 'true')
console.log('OK — transiciones, clasificación estable y carrera cierre/comentario')

