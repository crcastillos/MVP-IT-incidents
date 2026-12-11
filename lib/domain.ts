export const bucket = 'incident-attachments'
export const photoLimit = 5 * 1024 * 1024
export const videoLimit = 12 * 1024 * 1024
export const photoTypes = ['image/jpeg', 'image/png']
export const videoTypes = ['video/mp4']
export const labels = {
  open: 'Abierto',
  in_progress: 'En proceso',
  waiting_customer: 'Requiere comentario del cliente',
  waiting_vendor: 'Pendiente del proveedor',
  resolved: 'Resuelto',
  closed: 'Cerrado',
} as const
export type Status = keyof typeof labels
export const transitions: Record<Status, Status[]> = {
  open: ['in_progress'],
  in_progress: ['waiting_customer', 'waiting_vendor', 'resolved'],
  waiting_customer: ['in_progress'],
  waiting_vendor: ['in_progress'],
  resolved: ['in_progress', 'closed'],
  closed: [],
}
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const dateLabel = (value: string) => new Intl.DateTimeFormat('es-SV', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/El_Salvador',
}).format(new Date(value))
export function humanError(code?: string) {
  switch (code) {
    case 'ticket_closed': return 'El incidente ya se cerró. Tu comentario sigue en el formulario.'
    case 'stale_version': return 'Otra persona actualizó el incidente. Recarga la página y vuelve a intentarlo.'
    case 'invalid_catalog': return 'Revisa la empresa, el activo, el contacto y la clasificación.'
    case 'invalid_transition': return 'No puedes pasar a ese estado desde el estado actual.'
    case 'invalid_title': return 'Escribe un título de hasta 150 caracteres.'
    case 'invalid_comment': return 'Escribe un comentario de hasta 5.000 caracteres.'
    case 'expired_draft': return 'La carga venció. Vuelve a seleccionar los archivos para continuar.'
    case 'attachments_pending': return 'Hay archivos pendientes. Revisa los adjuntos e inténtalo de nuevo.'
    case 'video_duration': return 'Este video supera los 5 segundos. Recórtalo y vuelve a subirlo.'
    case 'file_size': return 'El archivo supera el tamaño permitido.'
    case 'file_format': return 'No pudimos leer este archivo. Usa una foto JPEG o PNG, o un video MP4 compatible.'
    case 'forbidden': return 'No tienes acceso a este incidente.'
    default: return 'No pudimos guardar el cambio. Tu texto sigue en el formulario. Inténtalo de nuevo.'
  }
}
