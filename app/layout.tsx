import type { Metadata } from 'next'
import 'select2/dist/css/select2.css'
import 'sweetalert2/dist/sweetalert2.css'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Incidentes IT', template: '%s · Incidentes IT' },
  description: 'Reporta incidentes de tecnología, conversa con soporte y sigue cada actualización.',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es" data-scroll-behavior="smooth"><body><a className="skip" href="#contenido">Saltar al contenido</a>{children}</body></html>
}
