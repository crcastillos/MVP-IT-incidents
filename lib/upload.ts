import { createBrowserClient } from '@supabase/ssr'
import { Upload } from 'tus-js-client'
import { bucket, humanError } from './domain'

export async function sendAttachment(path: string, file: File, onProgress: (value: number) => void) {
  const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const client = createBrowserClient(endpoint, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!)
  const { data, error } = await client.auth.getSession()
  const session = data.session
  if (error || !session) throw new Error('Tu sesión venció. Inicia sesión de nuevo.')
  const inferredStorage = new URL(endpoint)
  if (inferredStorage.hostname.endsWith('.supabase.co')) {
    inferredStorage.hostname = inferredStorage.hostname.replace('.supabase.co', '.storage.supabase.co')
  }
  const storage = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_URL || inferredStorage.origin
  if (file.size > 6 * 1024 * 1024) {
    await new Promise<void>((resolve, reject) => {
      const upload = new Upload(file, {
        endpoint: storage.replace(/\/$/, '') + '/storage/v1/upload/resumable',
        headers: { authorization: 'Bearer ' + session.access_token },
        retryDelays: [0, 1000, 3000],
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        storeFingerprintForResuming: false,
        chunkSize: 6 * 1024 * 1024,
        metadata: { bucketName: bucket, objectName: path, contentType: file.type },
        onProgress: (sent, total) => onProgress(Math.round(sent * 100 / total)),
        onSuccess: () => resolve(),
        onError: (failure) => {
          const response = 'originalResponse' in failure ? failure.originalResponse as { getStatus(): number } | null : null
          if (response?.getStatus() === 409) resolve()
          else reject(new Error('No pudimos cargar el archivo. Revisa tu conexión e inténtalo de nuevo.'))
        },
      })
      upload.start()
    })
  } else {
    const result = await client.storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type })
    if (result.error && !/duplicate|already exists/i.test(result.error.message)) {
      throw new Error('No pudimos cargar el archivo. Revisa tu conexión e inténtalo de nuevo.')
    }
  }
  const response = await fetch('/api/attachments', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path }),
  })
  if (!response.ok) {
    const data: { code?: string } = await response.json().catch(() => ({}))
    throw new Error(humanError(data.code))
  }
}
