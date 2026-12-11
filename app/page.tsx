import Link from 'next/link'
import { ArrowRight, ClipboardPen, MessagesSquare, Activity, CircleCheck } from 'lucide-react'
import { Brand } from '@/components/brand'

const steps = [
  { Icon: ClipboardPen, title: 'Reporta lo que pasa', copy: 'Elige el equipo afectado y cuenta qué ocurrió. Recibirás un número para identificar el incidente.' },
  { Icon: MessagesSquare, title: 'Conversa con soporte', copy: 'Responde en el mismo incidente. Si ayuda a explicar el problema, adjunta fotos o un video corto.' },
  { Icon: Activity, title: 'Consulta el avance', copy: 'Revisa el estado de tu reporte y encuentra todas las actualizaciones en un mismo lugar.' },
]

export default function Home() {
  return <>
    <header className="site-header"><div className="wrap header-row"><Brand /><nav aria-label="Navegación principal"><a className="how-link" href="#como-funciona">Cómo funciona</a><Link className="button secondary compact" href="/login">Iniciar sesión</Link></nav></div></header>
    <main id="contenido">
      <section className="wrap hero">
        <div className="hero-copy">
          <p className="eyebrow"><span /> Portal de soporte tecnológico</p>
          <h1>Reporta un incidente.<br /><em>Sigue su avance.</em></h1>
          <p className="intro">Cuando algo falla, cuéntanos qué pasó. Comparte los detalles, conversa con soporte y consulta el estado de tu reporte.</p>
          <div className="hero-actions"><Link className="button primary" href="/incidentes/nuevo">Reportar un incidente <ArrowRight size={19} aria-hidden /></Link><Link className="text-link" href="/login">Iniciar sesión</Link></div>
        </div>
        <div className="hero-visual" role="img" aria-label="Equipo de soporte colaborando frente a una computadora">
          <div className="photo-note" aria-hidden="true"><span><CircleCheck size={22} /></span><div><strong>Incidente registrado</strong><small>Ejemplo de confirmación</small></div></div>
        </div>
      </section>
      <section id="como-funciona" className="how"><div className="wrap">
        <p className="eyebrow">Cómo funciona</p><h2>Del reporte a la solución</h2>
        <div className="steps">{steps.map(({ Icon, title, copy }) => <article key={title}><span className="step-icon"><Icon size={23} aria-hidden /></span><h3>{title}</h3><p>{copy}</p></article>)}</div>
      </div></section>
    </main>
    <footer className="wrap footer"><Brand /><Link href="/login">Ir al portal de soporte <ArrowRight size={15} aria-hidden /></Link></footer>
  </>
}
