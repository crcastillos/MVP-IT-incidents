'use client'
import { useEffect, useId, useRef, useState } from 'react'

export type Option = { id: string; name: string }
export function SearchSelect({ name, label, options, value, onChange, disabled = false }: {
  name: string; label: string; options: Option[]; value: string; onChange: (value: string) => void; disabled?: boolean
}) {
  const ref = useRef<HTMLSelectElement>(null)
  const id = useId()
  const callback = useRef(onChange)
  const [enhanced, setEnhanced] = useState(false)
  useEffect(() => { callback.current = onChange }, [onChange])

  useEffect(() => {
    const element = ref.current
    if (!element) return
    let disposed = false
    let dispose = () => {}
    async function init() {
      const jquery = (await import('jquery')).default
      const install = (await import('select2')).default as unknown as (root: Window, library: JQueryStatic) => void
      if (disposed) return
      if (!jquery.fn.select2) install(window, jquery)
      const input = jquery(element!)
      input.select2({
        width: '100%', minimumResultsForSearch: 0,
        language: { noResults: () => 'No encontramos opciones.', searching: () => 'Buscando…' },
      })
      input.on('change.incidents', () => callback.current(String(input.val() ?? '')))
      dispose = () => { input.off('.incidents'); input.select2('destroy') }
      setEnhanced(true)
    }
    void init().catch(() => { /* The native control remains usable if enhancement fails. */ })
    return () => { disposed = true; dispose() }
  }, [])

  useEffect(() => {
    const element = ref.current
    if (!enhanced || !element) return
    void import('jquery').then(({ default: jquery }) => {
      if (element.isConnected && jquery(element).data('select2')) jquery(element).trigger('change.select2')
    })
  }, [value, enhanced])

  return <div className="control"><label htmlFor={id}>{label}</label><select id={id} name={name} ref={ref} value={value}
    onChange={(event) => { if (!enhanced) onChange(event.target.value) }} required disabled={disabled}>
    <option value="">Selecciona una opción</option>{options.map(({ id: key, name: text }) => <option key={key} value={key}>{text}</option>)}
  </select></div>
}
