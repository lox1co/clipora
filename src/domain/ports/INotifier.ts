import type { DownloadedMedia } from '../entities/DownloadedMedia.js';

export interface SendMediaOptions {
  /** Envía todo como documentos (archivo original, sin vista previa ni recompresión). */
  asDocument?: boolean;
}

export interface INotifier {
  sendMedia(chatId: number, media: DownloadedMedia, caption?: string, options?: SendMediaOptions): Promise<void>;
  sendText(chatId: number, text: string): Promise<void>;
}
