# MVP-IT-incidents

Portal web para registrar incidentes de tecnología, conversar con soporte con adjuntos privados y consultar los cambios de estado. El Técnico puede ver todos los incidentes. El Cliente ve los incidentes cuyo contacto reportante está vinculado a su cuenta.

## Arrancar sin Docker

Requisitos: Node.js 22 o posterior y acceso al proyecto Supabase **MVP-IT-incidents** (`gbarojigdepcxamqadoi`). En Windows, agrega FFmpeg y ffprobe al PATH o configura `FFMPEG_PATH` y `FFPROBE_PATH` para validar videos. El runtime Linux x64 usa los binarios fijados en las dependencias opcionales.

1. Ejecuta `npm ci` desde este repositorio.
2. En **Settings → API Keys** de Incidentes IT, identifica las claves `publishable` y `secret`. Ejecuta `./scripts/setup-remote.ps1` en PowerShell. El script solicita ambas claves en entrada oculta y las guarda en `.env.local`, que está ignorado por Git. Si ese archivo ya está configurado para el proyecto exacto, lo reutiliza.
3. En la misma terminal, introduce las dos contraseñas acordadas cuando el script las solicite. El esquema y Auth deben estar preparados antes de este paso. Las cuentas `soporte@demomvp.com` y `cliente@demomvp.com` se crean preconfirmadas. El script verifica el perfil de las cuentas existentes y conserva sus contraseñas.
4. Ejecuta `npm run dev` y abre `http://localhost:3000`. La portada también está disponible sin credenciales. Inicia sesión con una cuenta demo para usar el portal.

## Comprobar

- `npm run typecheck` comprueba TypeScript. `npm run build` compila el monolito.
- `npm run test:media` genera fotos y videos reales y comprueba formato, decodificación, tamaño y duración.
- `./tests/postgres.ps1` usa Postgres 17 descartable en loopback con un fixture mínimo de las tablas de Auth y Storage. Comprueba RLS, pertenencia de activos y contactos, permisos para objetos, reintentos, numeración simultánea, transiciones y carrera de cierre. La prueba no se conecta a Supabase remoto. El parámetro `-PostgresBin` permite indicar otra ruta.
- Para la aceptación contra el proyecto demo de Supabase, inicia sesión por separado con ambos roles. Crea como cliente y como técnico en nombre del cliente. Abre también un incidente a nombre de Mateo y verifica que solo el técnico lo vea. Prueba la búsqueda con teclado en los catálogos, publica una foto y un video, descarga desde ambas cuentas autorizadas y comprueba que la sesión sin autorización no pueda firmar el objeto. En estado Resuelto, cancela el diálogo de cierre, ábrelo de nuevo y confirma. Repite el flujo en un ancho móvil.

Los archivos se cargan directamente a un bucket privado de Supabase. La aplicación solo recibe el identificador para inspeccionar el objeto en el servidor y genera enlaces de lectura con dos minutos de vigencia. La validación tiene un límite de 5 MiB por foto JPEG/PNG y 12 MiB por MP4 H.264, con audio AAC opcional y un máximo de cinco segundos. Las cargas vencidas se limpian en pequeños lotes después de nuevas solicitudes de validación.

## Preparación única del proyecto demo

Comprueba en el SQL Editor del proyecto `gbarojigdepcxamqadoi` si existen `public.incidents`, `public.profiles` y el bucket `incident-attachments`. Si faltan los tres, aplica la [migración inicial](supabase/migrations/202612110001_incidents.sql) completa en ese editor. Si ya están presentes, verifica el esquema y evita ejecutar de nuevo el archivo. Como alternativa, un operador autorizado puede usar `supabase link --project-ref gbarojigdepcxamqadoi`, revisar `supabase db push --dry-run` y aplicar con el CLI. Si la migración se aplicó por el editor, registra su versión como aplicada con el CLI antes de futuros `db push`. El MCP permanece en modo de solo lectura.

En Authentication → Sign In / Providers, desactiva **Allow new users to sign up** y mantén desactivado **Allow anonymous sign-ins** antes de provisionar las cuentas. Prueba con datos ficticios.

## Vista previa en Vercel

En Vercel selecciona Next.js y la raíz de este repositorio. Configura las variables en el entorno **Preview**, con la clave de servidor fuera de las variables públicas. Antes de desplegar, activa Deployment Protection y comprueba que la vista previa requiere acceso y pertenece al proyecto correcto. Valida el procesamiento de adjuntos en el runtime de esa vista previa.
