'use client'
import { useId, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Swal from 'sweetalert2'
import { updateTicket } from '@/app/actions'
import { labels, transitions, humanError, type Status } from '@/lib/domain'
import { SearchSelect, type Option } from './select'

export function TicketControls({ id, version, current, classificationId, classifications }: {
  id: string; version: number; current: Status; classificationId: string; classifications: Option[]
}) {
  const [status, setStatus] = useState(current)
  const [classification, setClassification] = useState(classificationId)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  const stateId = useId()
  const submitting = useRef(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setMessage('')
    try {
      if (status === 'closed') {
        const decision = await Swal.fire({
          title: '¿Cerrar este incidente?', text: 'Después del cierre, el incidente quedará disponible para consulta.',
          icon: 'question', showCancelButton: true, confirmButtonText: 'Cerrar incidente',
          cancelButtonText: 'Volver', focusCancel: true, returnFocus: true, reverseButtons: true,
        })
        if (!decision.isConfirmed) return
      }
      setBusy(true)
      const response = await updateTicket(id, version, status, classification)
      if (response.error) setMessage(response.error)
      else {
        router.refresh()
        void Swal.fire({ toast: true, position: 'top-end', icon: 'success', text: 'Cambios guardados', timer: 2200, showConfirmButton: false })
      }
    } catch { setMessage(humanError()) }
    finally { setBusy(false); submitting.current = false }
  }

  return <form className="panel form-stack" onSubmit={submit}><h2>Gestionar incidente</h2><fieldset disabled={busy} className="form-grid">
    <div className="control"><label htmlFor={stateId}>Estado</label><select id={stateId} value={status} onChange={(event) => setStatus(event.target.value as Status)}>
      {[current, ...transitions[current]].map((item) => <option value={item} key={item}>{labels[item]}</option>)}</select></div>
    <SearchSelect name="classification" label="Clasificación" options={classifications} value={classification} onChange={setClassification} />
  </fieldset>{message && <p className="feedback error" role="alert">{message}</p>}
    <button className="button secondary" disabled={busy || (status === current && classification === classificationId)}>Guardar cambios</button>
  </form>
}
