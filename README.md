# Clipora

Bot de Telegram para **descargar videos e imágenes de TikTok**, extraer **MP3 de YouTube** (y de cualquier sitio que soporte yt-dlp) y **vigilar cuentas de TikTok** para recibir automáticamente cada nuevo post, sin límite de cuentas.

Node.js 24 · TypeScript · grammY · yt-dlp · gallery-dl · ffmpeg · PostgreSQL · listo para Coolify.

## Comandos

| Comando | Descripción |
|---|---|
| `/dl <enlace>` | Descarga un video o slideshow de fotos (también puedes pegar el enlace en privado) |
| `/mp3 <enlace>` | Extrae el audio en MP3 (YouTube, TikTok, SoundCloud, …) |
| `/audio <enlace>` | Solo el sonido de un TikTok |
| `/yt <enlace>` | Descarga un video de YouTube |
| `/news <usuario\|url> [@canal\|chat_id]` | Vigila una cuenta y envía sus nuevos posts a este chat (o al canal indicado) |
| `/unnews <usuario> [@canal\|chat_id]` | Deja de vigilar una cuenta |
| `/list [@canal\|chat_id]` | Cuentas vigiladas |
| `/pause <usuario>` · `/resume <usuario>` | Pausa / reanuda un watcher |
| `/check` | Fuerza una revisión inmediata |
| `/info <usuario\|url>` | Seguidores, likes, nº de videos, bio… |
| `/latest <usuario> [n]` | Envía los últimos n posts de una cuenta |
| `/stats` | Estadísticas del bot |
| `/id` | Muestra tu ID y el del chat |

> Tip: responde a un mensaje que contenga un enlace con `/dl` o `/mp3` para descargarlo.

**Variantes como documento**: `/dldoc`, `/mp3doc`, `/audiodoc`, `/ytdoc` y `/latestdoc` hacen lo mismo que su comando base, pero envían los archivos como documentos: llegan idénticos al original, sin la recompresión que Telegram aplica a las fotos y con su nombre de archivo. En slideshows incluyen, por cada slide, el MP4 de la foto animada (si la hay) y su imagen fija, además de la música.

## Despliegue en Coolify

1. Crea el bot con [@BotFather](https://t.me/BotFather) y copia el token.
2. Sube este repo a GitHub/GitLab.
3. En Coolify: **New Resource → Docker Compose** (desde el repositorio) y selecciona `docker-compose.yml`.
4. En **Environment Variables** define como mínimo:
   - `BOT_TOKEN`
   - `ADMIN_IDS` → tu user ID (escríbele `/id` al bot para verlo; varios separados por coma)
   - `SERVICE_PASSWORD_POSTGRES` lo genera Coolify automáticamente.
5. Deploy. No necesitas dominio: el bot usa *long polling*. El healthcheck interno usa `GET /health`.

### Enviar los nuevos posts a un canal

- Añade el bot como **administrador** del canal con permiso para publicar.
- Desde tu chat privado con el bot: `/news usuario @micanal` (o el `chat_id` numérico `-100…`).
- Alternativa: añade el id del canal a `ALLOWED_CHAT_IDS` y ejecuta `/news usuario` dentro del propio canal.

### Cuentas privadas

Las cuentas privadas de TikTok solo muestran sus videos a sus seguidores, así que `/news`, `/latest` e `/info` responden que la cuenta es privada. Para vigilarlas, configura `YTDLP_COOKIES_PATH` con las cookies de una cuenta de TikTok que **siga** a esa cuenta.

### Si TikTok/YouTube bloquean la IP del servidor

- Exporta tus cookies en formato Netscape (`cookies.txt`), móntalas en Coolify como *File Mount* (p. ej. `/app/cookies.txt`) y define `YTDLP_COOKIES_PATH=/app/cookies.txt`.
- O usa `PROXY_URL` (http/socks5) y/o `YTDLP_EXTRA_ARGS="--impersonate chrome"`.
- yt-dlp se actualiza solo en cada arranque (`YTDLP_AUTO_UPDATE=true`): si algo deja de funcionar, reinicia el servicio.

### Fotos animadas (Live Photos)

En los slideshows, yt-dlp y gallery-dl solo obtienen la imagen fija. Para enviar las fotos animadas como MP4 el bot usa la API pública de [tikwm](https://www.tikwm.com) (`TIKWM_API_URL`): el álbum mezcla videos y fotos en su orden original, seguido de la música. Esa API recibe el enlace del post; si prefieres no usarla, deja `TIKWM_API_URL` vacío y se usará gallery-dl (solo imágenes fijas).

### Calidad original de las imágenes

Telegram recomprime todo lo que se envía como *foto* (JPEG, ~2560 px máx.), pero no los *documentos*. Por eso un slideshow se envía en tres partes:

1. **Vista previa**: álbum con las fotos animadas (MP4, que Telegram no recodifica) y las fotos, en orden y con la descripción.
2. **Originales**: todas las imágenes fijas como documentos, idénticas byte a byte a las de TikTok (incluida la versión fija de cada foto animada).
3. **Música** del post.

Se usan álbumes (hasta 10 por mensaje) porque enviar cada archivo por separado no mejora la calidad y llena el chat. Para omitir los originales: `SLIDESHOW_ORIGINALS=false`.

### Archivos de más de 50 MB

La Bot API oficial limita las subidas a 50 MB. El bot intenta elegir un formato menor y, si hace falta, recomprime con ffmpeg. Para subir hasta 2 GB, despliega un [Local Bot API Server](https://github.com/tdlib/telegram-bot-api) y configura `TELEGRAM_API_ROOT` y `MAX_UPLOAD_MB=2000`.

## Variables de entorno

Consulta [`.env.example`](.env.example) para la lista completa con descripción.

## Desarrollo local

Requisitos: Node 24+, PostgreSQL, `yt-dlp`, `gallery-dl` y `ffmpeg` en el `PATH`.

```bash
cp .env.example .env    # rellena BOT_TOKEN, ADMIN_IDS y DATABASE_URL
npm install
npm run dev             # recarga en caliente
npm test                # pruebas unitarias
npm run build && npm start
```

O todo con Docker: `docker compose up --build`.

## Arquitectura

Arquitectura por capas con inversión de dependencias:

```
src/
├── domain/          # Entidades, value objects, errores y puertos (interfaces). Sin dependencias externas.
├── application/     # Casos de uso: descargar, suscribir, revisar nuevos posts, info, stats…
├── infrastructure/  # Adaptadores: yt-dlp, gallery-dl, ffmpeg, PostgreSQL, Telegram, scheduler, health
├── config/          # Validación de variables de entorno con zod
├── container.ts     # Composition root: único lugar que instancia implementaciones concretas
└── main.ts          # Arranque y apagado ordenado
```

- **SRP**: un caso de uso por clase; cada comando de Telegram es su propia clase.
- **OCP**: nuevos backends de descarga = nueva clase `IMediaDownloader` registrada en `CompositeDownloader` (cadena de respaldo yt-dlp → gallery-dl). `/dl`, `/mp3`, `/audio` y `/yt` son la misma clase configurada distinto.
- **LSP / ISP**: puertos pequeños y específicos (`IProfileScanner`, `INotifier`, `IMediaOptimizer`, repositorios separados).
- **DIP**: los casos de uso dependen de interfaces; `container.ts` inyecta las implementaciones.

### Cómo funcionan los watchers

- Cada cuenta se guarda **una sola vez** aunque la sigan varios chats; cada post se descarga una vez y se reenvía a todos.
- Cada cuenta tiene su propio `next_check_at`: el scheduler procesa por lotes las cuentas vencidas con concurrencia limitada, así que no hay límite de cuentas.
- Al suscribirte se registran los posts existentes como "ya vistos" para no inundar el chat.
- Fallos repetidos aplican *backoff* exponencial (hasta 6 h) por cuenta.
- Si el bot es expulsado de un chat, sus suscripciones se eliminan solas.
