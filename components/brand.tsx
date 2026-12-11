import Link from 'next/link'
import { Activity } from 'lucide-react'
export function Brand() {
  return <Link className="brand" href="/"><span className="brand-icon"><Activity size={21} aria-hidden /></span>Incidentes <strong>IT</strong></Link>
}
