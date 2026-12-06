import { GrammyError, InputFile, InputMediaBuilder, type Api } from 'grammy';
import type { InputMediaDocument, InputMediaPhoto } from 'grammy/types';
import type { DownloadedMedia } from '../../domain/entities/DownloadedMedia.js';
import { ChatUnreachableError } from '../../domain/errors/AppError.js';
import type { INotifier } from '../../domain/ports/INotifier.js';

const ALBUM_MAX = 10;

/** Adaptador de INotifier sobre la Bot API de Telegram. */
export class TelegramNotifier implements INotifier {
  constructor(private readonly api: Api) {}

  async sendText(chatId: number, text: string): Promise<void> {
    await this.guard(chatId, () => this.api.sendMessage(chatId, text, { parse_mode: 'HTML' }));
  }

  async sendMedia(chatId: number, media: DownloadedMedia, caption?: string): Promise<void> {
    await this.guard(chatId, async () => {
      const opts = caption ? { caption, parse_mode: 'HTML' as const } : {};
      switch (media.kind) {
        case 'video':
          await this.api.sendVideo(chatId, new InputFile(media.primaryFile), { ...opts, supports_streaming: true });
          break;
        case 'audio':
          await this.api.sendAudio(chatId, new InputFile(media.primaryFile), {
            ...opts,
            title: media.metadata.title?.slice(0, 64) ?? undefined,
            performer: media.metadata.author ?? undefined,
          });
          break;
        case 'images':
          await this.sendImages(chatId, media.files, caption);
          if (media.audioFile) {
            await this.api.sendAudio(chatId, new InputFile(media.audioFile), {
              performer: media.metadata.author ?? undefined,
              title: '🎵 Audio del post',
            });
          }
          break;
      }
    });
  }

  private async sendImages(chatId: number, files: readonly string[], caption?: string): Promise<void> {
    for (let i = 0; i < files.length; i += ALBUM_MAX) {
      const chunk = files.slice(i, i + ALBUM_MAX);
      const withCaption = i === 0 && caption ? { caption, parse_mode: 'HTML' as const } : {};
      if (chunk.length === 1) {
        await this.sendSingleImage(chatId, chunk[0]!, withCaption);
        continue;
      }
      try {
        const album: InputMediaPhoto[] = chunk.map((f, idx) =>
          InputMediaBuilder.photo(new InputFile(f), idx === 0 ? withCaption : {}),
        );
        await this.api.sendMediaGroup(chatId, album);
      } catch (err) {
        if (isUnreachable(err)) throw err;
        // Fotos demasiado grandes / formato no soportado como foto → como documentos.
        const docs: InputMediaDocument[] = chunk.map((f, idx) =>
          InputMediaBuilder.document(new InputFile(f), idx === 0 ? withCaption : {}),
        );
        await this.api.sendMediaGroup(chatId, docs);
      }
    }
  }

  private async sendSingleImage(chatId: number, file: string, opts: { caption?: string; parse_mode?: 'HTML' }): Promise<void> {
    try {
      await this.api.sendPhoto(chatId, new InputFile(file), opts);
    } catch (err) {
      if (isUnreachable(err)) throw err;
      await this.api.sendDocument(chatId, new InputFile(file), opts);
    }
  }

  private async guard<T>(chatId: number, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (isUnreachable(err)) throw new ChatUnreachableError(chatId, { cause: err });
      throw err;
    }
  }
}

function isUnreachable(err: unknown): boolean {
  if (!(err instanceof GrammyError)) return false;
  return (
    err.error_code === 403 ||
    (err.error_code === 400 && /chat not found|have no rights|not enough rights|CHAT_WRITE_FORBIDDEN/i.test(err.description))
  );
}
