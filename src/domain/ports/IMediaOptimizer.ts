import type { DownloadedMedia } from '../entities/DownloadedMedia.js';

/** Ajusta el contenido al tamaño máximo permitido (p. ej. recomprimiendo con ffmpeg). */
export interface IMediaOptimizer {
  fitToSize(media: DownloadedMedia, maxBytes: number): Promise<DownloadedMedia>;
}
