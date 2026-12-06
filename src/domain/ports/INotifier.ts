import type { DownloadedMedia } from '../entities/DownloadedMedia.js';

export interface INotifier {
  sendMedia(chatId: number, media: DownloadedMedia, caption?: string): Promise<void>;
  sendText(chatId: number, text: string): Promise<void>;
}
