'use client'
import { useActionState } from 'react'
import { ArrowRight } from 'lucide-react'
import { login } from '@/app/actions'
export function LoginForm({ next, denied, available }: { next: string; denied: boolean; available: boolean }) {
  const [message, action, busy] = useActionState(login, '')
  return <form action={action} className="form-stack">
    <input type="hidden" name="next" value={next} />
    <label>Correo electrónico<input required name="email" type="email" autoComplete="username" placeholder="nombre@empresa.com" /></label>
    <label>Contraseña<input required name="password" type="password" autoComplete="current-password" /></label>
    {(!available || denied || message) && <p className="feedback error" role="alert">{message || (denied ? 'Tu cuenta todavía no tiene acceso a Incidentes IT.' : 'El acceso a la demo todavía no está disponible.')}</p>}
    <button className="button primary" disabled={busy || !available}>{busy ? 'Iniciando sesión…' : 'Iniciar sesión'} <ArrowRight size={17} aria-hidden /></button>
  </form>
}
