import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';

const idList = z
  .string()
  .default('')
  .transform((s) =>
    s
      .split(/[,\s]+/)
      .map((x) => x.trim())
      .filter(Boolean)
      .map(Number)
      .filter((n) => Number.isSafeInteger(n)),
  );

const bool = z
  .string()
  .default('true')
  .transform((s) => ['1', 'true', 'yes', 'on'].includes(s.toLowerCase()));

const optional = z
  .string()
  .optional()
  .transform((s) => (s && s.trim() !== '' ? s.trim() : undefined));

const EnvSchema = z.object({
  BOT_TOKEN: z.string().min(20, 'BOT_TOKEN es obligatorio'),
  ADMIN_IDS: idList,
  ALLOWED_CHAT_IDS: idList,
  DATABASE_URL: z.string().url('DATABASE_URL debe ser una URL postgres://'),

  POLL_INTERVAL_MIN: z.coerce.number().positive().default(10),
  WATCH_CONCURRENCY: z.coerce.number().int().positive().default(3),
  DOWNLOAD_CONCURRENCY: z.coerce.number().int().positive().default(2),
  SCAN_DEPTH: z.coerce.number().int().min(1).max(50).default(10),
  MAX_NEW_PER_CHECK: z.coerce.number().int().min(1).default(5),
  LATEST_MAX: z.coerce.number().int().min(1).max(20).default(10),

  MAX_UPLOAD_MB: z.coerce.number().positive().default(50),
  TELEGRAM_API_ROOT: optional,

  YTDLP_PATH: z.string().default('yt-dlp'),
  GALLERYDL_PATH: z.string().default('gallery-dl'),
  FFMPEG_PATH: z.string().default('ffmpeg'),
  FFPROBE_PATH: z.string().default('ffprobe'),
  PIP_PATH: optional,
  YTDLP_AUTO_UPDATE: bool,
  YTDLP_COOKIES_PATH: optional,
  PROXY_URL: optional,
  /** Argumentos extra para yt-dlp, separados por espacios (p. ej. "--impersonate chrome"). */
  YTDLP_EXTRA_ARGS: optional,
  /** API de tikwm para slideshows con fotos animadas. Vacío = desactivado. */
  TIKWM_API_URL: z.string().default('https://www.tikwm.com/api/'),
  /** En slideshows, envía también las imágenes como documentos (calidad original). */
  SLIDESHOW_ORIGINALS: bool,
  DOWNLOAD_TIMEOUT_SEC: z.coerce.number().int().positive().default(300),

  TEMP_DIR: z.string().default(path.join(os.tmpdir(), 'clipora')),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  NODE_ENV: z.string().default('production'),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Configuración inválida:\n${issues}`);
  }
  if (parsed.data.ADMIN_IDS.length === 0) {
    throw new Error('Configuración inválida:\n  - ADMIN_IDS: indica al menos un user ID de Telegram');
  }
  return parsed.data;
}
