import type { DownloadedMedia } from '../entities/DownloadedMedia.js';
import type { MediaUrl } from '../value-objects/MediaUrl.js';

/** auto: video o imágenes según el contenido; audio: extrae MP3. */
export type DownloadFormat = 'auto' | 'video' | 'audio';

export interface DownloadRequest {
  url: MediaUrl;
  format: DownloadFormat;
}

/** Estrategia de descarga (Strategy). Cada implementación declara qué puede manejar. */
export interface IMediaDownloader {
  readonly name: string;
  canHandle(request: DownloadRequest): boolean;
  download(request: DownloadRequest): Promise<DownloadedMedia>;
}
