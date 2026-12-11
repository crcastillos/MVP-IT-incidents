# MVP-IT-incidents

Portal web para registrar incidentes de tecnología, conversar con soporte con adjuntos privados y consultar los cambios de estado. El Técnico puede ver todos los incidentes. El Cliente ve los incidentes cuyo contacto reportante está vinculado a su cuenta.

## Ejecutar en local

Requisitos: Node.js 22 o posterior, CLI de Supabase y Docker para la integración local. En Windows, instala FFmpeg y ffprobe en el PATH o indica sus rutas con `FFMPEG_PATH` y `FFPROBE_PATH`. El runtime Linux x64 usa los binarios fijados como dependencias opcionales.

1. Ejecuta `npm ci` desde este repositorio.
2. Ejecuta `supabase start` desde el repositorio. El proyecto local aplica la migración inicial al crear la base y usa la API en el puerto 55493. Para una instancia local ya existente, aplica migraciones pendientes con `supabase migration up --local`.
3. Copia `.env.example` a `.env.local`. Configura la URL local, la clave pública y la clave de servidor que proporciona el CLI. Si el CLI muestra las claves antiguas, corresponde usar `anon` como clave pública y `service_role` como clave de servidor. `.env.local` está ignorado por Git.
4. Ejecuta `./scripts/demo.ps1` desde PowerShell para introducir las dos contraseñas por separado en entrada oculta. El script provisiona y vincula las cuentas preconfirmadas `soporte@demomvp.com` y `cliente@demomvp.com`. Si las cuentas ya existen, comprueba los perfiles y conserva sus contraseñas.
5. Ejecuta `npm run dev` y abre `http://localhost:3000`. La portada funciona también antes de configurar Supabase.

## Comprobar

- `npm run typecheck` comprueba TypeScript. `npm run build` compila el monolito.
- `npm run test:media` genera fotos y videos reales y comprueba formato, decodificación, tamaño y duración.
- `./tests/postgres.ps1` usa Postgres 17 descartable en loopback con un fixture mínimo de las tablas de Auth y Storage. Comprueba RLS, pertenencia de activos y contactos, permisos para objetos, reintentos, numeración simultánea, transiciones y carrera de cierre. La prueba no se conecta a Supabase remoto. El parámetro `-PostgresBin` permite indicar otra ruta.
- Para la aceptación con Supabase local, inicia sesión por separado con ambos roles. Crea como cliente y como técnico en nombre del cliente. Abre también un incidente a nombre de Mateo y verifica que solo el técnico lo vea. Prueba la búsqueda con teclado en los catálogos, publica una foto y un video, descarga desde ambas cuentas autorizadas y comprueba que la sesión sin autorización no pueda firmar el objeto. En estado Resuelto, cancela el diálogo de cierre, ábrelo de nuevo y confirma. Repite el flujo en un ancho móvil.

Los archivos se cargan directamente a un bucket privado de Supabase. La aplicación solo recibe el identificador para inspeccionar el objeto en el servidor y genera enlaces de lectura con dos minutos de vigencia. La validación tiene un límite de 5 MiB por foto JPEG/PNG y 12 MiB por MP4 H.264, con audio AAC opcional y un máximo de cinco segundos. Las cargas vencidas se limpian en pequeños lotes después de nuevas solicitudes de validación.

## Proyecto demo alojado

La migración inicial está en `supabase/migrations`. Desde una sesión del CLI con acceso de escritura autorizado, enlaza exclusivamente el proyecto `gbarojigdepcxamqadoi` con `supabase link --project-ref gbarojigdepcxamqadoi`. Revisa `supabase db push --dry-run` y aplica con `supabase db push` tras verificar el proyecto y el plan. El MCP de lectura solo permite inspección.

En el panel de Auth desactiva el registro público antes de provisionar las cuentas. Configura el proyecto demo en `.env.local` y ejecuta `./scripts/demo.ps1 -RemoteDemo` para la provisión autorizada. Usa datos ficticios y contraseñas distintas.

En Vercel selecciona Next.js y la raíz de este repositorio. Configura las variables en el entorno **Preview**, con la clave de servidor fuera de las variables públicas. Antes de desplegar, activa Deployment Protection y comprueba que la vista previa requiere acceso y pertenece al proyecto correcto. Valida el procesamiento de adjuntos en el runtime de esa vista previa.
