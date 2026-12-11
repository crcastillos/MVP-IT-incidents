import { after, NextRequest, NextResponse } from 'next/server'
import { adminClient, configured, serverClient } from '@/lib/supabase'
import { bucket, photoLimit, videoLimit, uuidPattern } from '@/lib/domain'
import { inspectMedia } from '@/lib/media'
export const runtime = 'nodejs'
export const maxDuration = 45

const failure = (code: string, status: number) => NextResponse.json({ code }, { status })
type Admin = ReturnType<typeof adminClient>

async function removeExpired(admin: Admin) {
  const { data } = await admin.rpc('expired_attachment_drafts')
  for (const draft of (data ?? []) as { id: string; paths: string[] }[]) {
    if (draft.paths.length) {
      const { error } = await admin.storage.from(bucket).remove(draft.paths)
      if (error) continue
    }
    await admin.from('comments').delete().eq('id', draft.id).is('published_at', null)
  }
}

async function download(url: string, limit: number) {
  const response = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000) })
  if (!response.ok || !response.body) throw new Error('attachments_pending')
  if (Number(response.headers.get('content-length')) > limit) {
    await response.body.cancel()
    throw new Error('file_size')
  }
  const reader = response.body.getReader()
  let size = 0
  const chunks: Uint8Array[] = []
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) { await reader.cancel(); throw new Error('file_size') }
      chunks.push(value)
    }
  } finally { reader.releaseLock() }
  return { bytes: Buffer.concat(chunks, size), contentType: response.headers.get('content-type')?.split(';')[0] }
}

export async function POST(request: NextRequest) {
  if (!configured()) return failure('unavailable', 503)
  const origin = request.headers.get('origin')
  if (origin && origin !== request.nextUrl.origin && !['http://', 'https://'].some((scheme) => origin === scheme + request.headers.get('host'))) return failure('forbidden', 403)
  const client = await serverClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) return failure('forbidden', 401)
  const body = await request.json().catch(() => null)
  if (!body || typeof body.path !== 'string' || !uuidPattern.test(body.path)) return failure('file_format', 400)
  const { data: slot } = await client.from('attachments')
    .select('id,slot,ready,comments!inner(author_id,published_at)').eq('object_path', body.path)
    .eq('comments.author_id', user.id).is('comments.published_at', null).maybeSingle()
  if (!slot) return failure('forbidden', 403)
  if (slot.ready) return NextResponse.json({ ok: true })
  try {
    const admin = adminClient()
    after(async () => { await removeExpired(admin) })
    const { data, error } = await admin.storage.from(bucket).createSignedUrl(body.path, 60)
    if (error || !data) return failure('attachments_pending', 422)
    const { bytes, contentType } = await download(data.signedUrl, slot.slot === 6 ? videoLimit : photoLimit)
    const mime = await inspectMedia(bytes, slot.slot === 6)
    if (mime !== contentType) return failure('file_format', 422)
    const { error: updateError } = await admin.from('attachments').update({
      ready: true, mime, size_bytes: bytes.length,
    }).eq('id', slot.id).eq('ready', false)
    if (updateError) return failure('attachments_pending', 422)
    return NextResponse.json({ ok: true })
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    if (['file_size', 'video_duration', 'file_format', 'attachments_pending'].includes(code)) return failure(code, 422)
    return failure('unavailable', 503)
  }
}
