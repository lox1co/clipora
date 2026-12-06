import { createWriteStream } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { DownloadedMedia } from '../../domain/entities/DownloadedMedia.js';
import { DownloadError } from '../../domain/errors/AppError.js';
import type { ILogger } from '../../domain/ports/ILogger.js';
import type { DownloadRequest, IMediaDownloader } from '../../domain/ports/IMediaDownloader.js';
import type { TempStorage } from '../fs/TempStorage.js';

export interface TikwmOptions {
  apiUrl: string;
  timeoutMs: number;
}

interface TikwmPost {
  title?: string;
  images?: string[];
  /** Video MP4 de cada foto animada (Live Photo), alineado por índice con `images`; "" si es estática. */
  live_images?: string[];
  music?: string;
  author?: { unique_id?: string; nickname?: string };
}

interface TikwmResponse {
  code: number;
  msg?: string;
  data?: TikwmPost;
}

const MEDIA_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
  Referer: 'https://www.tiktok.com/',
};

/**
 * Slideshows de TikTok vía la API de tikwm. A diferencia de yt-dlp/gallery-dl,
 * devuelve el MP4 de las fotos animadas (Live Photos), no solo la imagen fija.
 */
export class TikwmDownloader implements IMediaDownloader {
  public readonly name = 'tikwm';

  constructor(
    private readonly storage: TempStorage,
    private readonly options: TikwmOptions,
    private readonly logger: ILogger,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  canHandle(request: DownloadRequest): boolean {
    return request.url.isTikTok && request.format !== 'audio';
  }

  async download(request: DownloadRequest): Promise<DownloadedMedia> {
    const post = await this.fetchPost(request.url.value);
    const images = post.images ?? [];
    // Solo nos encargamos de slideshows; los videos normales los baja yt-dlp.
    if (images.length === 0) throw new DownloadError('tikwm: not a photo post');

    const live = post.live_images ?? [];
    const dir = await this.storage.create('tikwm-');
    try {
      const files = await Promise.all(
        images.map((imageUrl, i) => this.downloadSlide(dir.path, i, imageUrl, live[i])),
      );
      const audioFile = post.music
        ? await this.save(post.music, path.join(dir.path, 'music.mp3')).catch(() => null)
        : null;
      return new DownloadedMedia({
        kind: 'images',
        files,
        audioFile,
        metadata: {
          title: post.title?.trim() || null,
          author: post.author?.nickname ?? post.author?.unique_id ?? null,
          sourceUrl: request.url.value,
          durationSec: null,
        },
        dispose: () => dir.dispose(),
      });
    } catch (err) {
      await dir.dispose();
      throw err instanceof DownloadError ? err : new DownloadError('tikwm: media download failed', { cause: err });
    }
  }

  /** Prefiere el MP4 de la Live Photo; si falla, cae a la imagen fija. */
  private async downloadSlide(dir: string, index: number, imageUrl: string, liveUrl: string | undefined): Promise<string> {
    const base = path.join(dir, `slide_${String(index + 1).padStart(2, '0')}`);
    if (liveUrl) {
      try {
        return await this.save(liveUrl, `${base}.mp4`);
      } catch (err) {
        this.logger.warn('Live photo download failed, using still image', { index, error: String(err) });
      }
    }
    return this.save(imageUrl, `${base}.jpg`);
  }

  private async fetchPost(url: string, retried = false): Promise<TikwmPost> {
    const res = await this.fetchFn(`${this.options.apiUrl}?hd=1&url=${encodeURIComponent(url)}`, {
      signal: AbortSignal.timeout(this.options.timeoutMs),
    });
    if (!res.ok) throw new DownloadError(`tikwm HTTP ${res.status}`);
    const body = (await res.json()) as TikwmResponse;
    if (body.code !== 0 || !body.data) {
      // La API gratuita limita a ~1 petición/segundo: un reintento basta.
      if (!retried && /limit/i.test(body.msg ?? '')) {
        await new Promise((r) => setTimeout(r, 1200));
        return this.fetchPost(url, true);
      }
      throw new DownloadError(`tikwm error: ${body.msg ?? body.code}`);
    }
    return body.data;
  }

  private async save(url: string, file: string): Promise<string> {
    const res = await this.fetchFn(url, { headers: MEDIA_HEADERS, signal: AbortSignal.timeout(this.options.timeoutMs) });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} for ${new URL(url).hostname}`);
    await pipeline(Readable.fromWeb(res.body as WebReadableStream<Uint8Array>), createWriteStream(file));
    return file;
  }
}
