'use client'
import { useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ImagePlus, Paperclip, Send, Video } from 'lucide-react'
import Swal from 'sweetalert2'
import { prepare, publish } from '@/app/actions'
import { SearchSelect, type Option } from './select'
import { photoLimit, videoLimit, photoTypes, videoTypes, humanError } from '@/lib/domain'
import { sendAttachment } from '@/lib/upload'

type Catalog = { companies: Option[]; assets: (Option & { company_id: string })[];
  contacts: (Option & { company_id: string })[]; classifications: Option[] }
export function ReportForm({ catalog, ownContact, ticket }: { catalog?: Catalog; ownContact?: string | null; ticket?: string }) {
  const router = useRouter()
  const defaultCompany = catalog?.contacts.find((contact) => contact.id === ownContact)?.company_id ?? ''
  const [company, setCompany] = useState(defaultCompany)
  const [asset, setAsset] = useState('')
  const [contact, setContact] = useState(ownContact ?? '')
  const [classification, setClassification] = useState('')
  const [photos, setPhotos] = useState<File[]>([])
  const [video, setVideo] = useState<File>()
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [feedback, setFeedback] = useState('')
  const draft = useRef<string | null>(null)
  const lock = useRef(false)
  const assets = catalog?.assets.filter((item) => item.company_id === company) ?? []
  const contacts = catalog?.contacts.filter((item) => item.company_id === company) ?? []

  function choosePhotos(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? [])
    if (selected.length > 5 || selected.some((file) => !photoTypes.includes(file.type) || file.size < 1 || file.size > photoLimit)) {
      event.target.value = ''
      setPhotos([])
      setFeedback('Selecciona hasta cinco fotos JPEG o PNG de 5 MiB cada una.')
    } else {
      setPhotos(selected)
      setFeedback('')
    }
    draft.current = null
  }
  function chooseVideo(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (file && (!videoTypes.includes(file.type) || file.size < 1 || file.size > videoLimit)) {
      event.target.value = ''
      setVideo(undefined)
      setFeedback('Selecciona un video MP4 de hasta 12 MiB y 5 segundos.')
    } else {
      setVideo(file)
      setFeedback('')
    }
    draft.current = null
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lock.current) return
    const formElement = event.currentTarget
    const data = new FormData(formElement)
    if (!String(data.get('comment') ?? '').trim()) { setFeedback(humanError('invalid_comment')); return }
    if (!ticket) {
      data.set('company', company)
      data.set('asset', asset)
      data.set('contact', contact)
      data.set('classification', classification)
    }
    setFeedback('')
    lock.current = true
    setBusy(true)
    const id = draft.current ??= crypto.randomUUID()
    try {
      const reserved = await prepare(id, ticket ?? null, photos.length, !!video)
      if (reserved.error) throw new Error(reserved.error)
      for (const slot of reserved.slots ?? []) {
        if (slot.ready) continue
        const file = slot.slot === 6 ? video : photos[slot.slot - 1]
        if (!file) throw new Error(humanError('attachments_pending'))
        setProgress('Cargando y revisando ' + file.name + '…')
        await sendAttachment(slot.object_path, file, (percent) => setProgress('Cargando ' + file.name + ' · ' + percent + '%'))
        setProgress('Revisando ' + file.name + '…')
      }
      const result = await publish(id, ticket ?? null, data)
      if (result.error) throw new Error(result.error)
      if (!result.id) throw new Error(humanError())
      draft.current = null
      formElement.reset()
      setPhotos([])
      setVideo(undefined)
      void Swal.fire({
        toast: true, position: 'top-end', icon: 'success', text: ticket ? 'Comentario publicado' : 'Incidente registrado',
        timer: 2500, showConfirmButton: false,
      })
      if (ticket) router.refresh()
      else router.push('/incidentes/' + result.id)
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : humanError())
    } finally { setBusy(false); setProgress(''); lock.current = false }
  }

  return <form className="panel form-stack" onSubmit={submit}>
    <fieldset disabled={busy} className="form-stack">
      {catalog && <><div className="form-grid">
        <SearchSelect name="company" label="Empresa cliente" options={catalog.companies} value={company} disabled={!!ownContact}
          onChange={(id) => { setCompany(id); setAsset(''); setContact('') }} />
        <SearchSelect key={'asset-' + company} name="asset" label="Activo TI" options={assets} value={asset} onChange={setAsset} disabled={!company} />
        <SearchSelect key={'contact-' + company} name="contact" label="Contacto reportante" options={contacts} value={contact} onChange={setContact} disabled={!company || !!ownContact} />
        <SearchSelect name="classification" label="Clasificación" options={catalog.classifications} value={classification} onChange={setClassification} />
      </div><label>Título<input required name="title" maxLength={150} placeholder="Ej. La impresora no responde" /></label></>}
      <label>{ticket ? 'Comentario' : 'Comentario inicial'}<textarea required name="comment" maxLength={5000}
        rows={4} placeholder={ticket ? 'Escribe tu comentario' : 'Describe qué pasó y cuándo comenzó'} /></label>
      <div className="attachment-fields"><div className="attach-heading"><Paperclip size={17} aria-hidden /> Adjuntos opcionales</div>
        <div className="form-grid">
          <label><span><ImagePlus size={16} aria-hidden /> Fotos</span><input type="file" multiple accept="image/jpeg,image/png" onChange={choosePhotos} />
            <small>Hasta 5 fotos JPEG o PNG, de 5 MiB cada una.</small></label>
          <label><span><Video size={16} aria-hidden /> Video</span><input type="file" accept="video/mp4" onChange={chooseVideo} />
            <small>Un MP4 de hasta 5 segundos y 12 MiB.</small></label>
        </div>
      </div>
    </fieldset>
    {feedback && <p className="feedback error" role="alert">{feedback}</p>}
    <div className="submit-row"><button className="button primary" disabled={busy}><Send size={16} aria-hidden />
      {busy ? 'Guardando…' : ticket ? 'Publicar comentario' : 'Registrar incidente'}</button>
      <span role="status">{progress}</span></div>
  </form>
}
