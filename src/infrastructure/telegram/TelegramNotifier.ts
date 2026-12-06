import path from 'node:path';
import { GrammyError, InputFile, InputMediaBuilder, type Api } from 'grammy';
import type { InputMediaDocument, InputMediaPhoto, InputMediaVideo } from 'grammy/types';
import type { DownloadedMedia } from '../../domain/entities/DownloadedMedia.js';
import { ChatUnreachableError } from '../../domain/errors/AppError.js';
import type { INotifier, SendMediaOptions } from '../../domain/ports/INotifier.js';
import { isVideoFile } from '../fs/fileTypes.js';

const ALBUM_MAX = 10;
const ORIGINALS_CAPTION = '📎 Imágenes en calidad original';

/** Adaptador de INotifier sobre la Bot API de Telegram. */
export class TelegramNotifier implements INotifier {
  /**
   * @param sendOriginals En slideshows, envía además las imágenes como documentos:
   *   Telegram recomprime las fotos (~2560px, JPEG) pero no los documentos.
   */
  constructor(
    private readonly api: Api,
    private readonly sendOriginals = true,
  ) {}

  async sendText(chatId: number, text: string): Promise<void> {
    await this.guard(chatId, () => this.api.sendMessage(chatId, text, { parse_mode: 'HTML' }));
  }

  async sendMedia(chatId: number, media: DownloadedMedia, caption?: string, options: SendMediaOptions = {}): Promise<void> {
    await this.guard(chatId, async () => {
      if (options.asDocument) return this.sendAsDocuments(chatId, media, caption);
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
          await this.sendSlides(chatId, media.files, caption);
          if (this.sendOriginals && media.originals.length > 0) await this.sendOriginalFiles(chatId, media.originals);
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

  /** Slideshow: fotos y videos (Live Photos) mezclados en álbumes de hasta 10, en su orden. */
  private async sendSlides(chatId: number, files: readonly string[], caption?: string): Promise<void> {
    for (let i = 0; i < files.length; i += ALBUM_MAX) {
      const chunk = files.slice(i, i + ALBUM_MAX);
      const withCaption = i === 0 && caption ? { caption, parse_mode: 'HTML' as const } : {};
      if (chunk.length === 1) {
        const only = chunk[0]!;
        if (isVideoFile(only)) await this.api.sendVideo(chatId, new InputFile(only), { ...withCaption, supports_streaming: true });
        else await this.sendSingleImage(chatId, only, withCaption);
        continue;
      }
      try {
        const album: Array<InputMediaPhoto | InputMediaVideo> = chunk.map((f, idx) => {
          const opts = idx === 0 ? withCaption : {};
          return isVideoFile(f)
            ? InputMediaBuilder.video(new InputFile(f), { ...opts, supports_streaming: true })
            : InputMediaBuilder.photo(new InputFile(f), opts);
        });
        await this.api.sendMediaGroup(chatId, album);
      } catch (err) {
        if (isUnreachable(err)) throw err;
        // Fotos demasiado grandes / formato no soportado → como documentos.
        const docs: InputMediaDocument[] = chunk.map((f, idx) =>
          InputMediaBuilder.document(new InputFile(f), idx === 0 ? withCaption : {}),
        );
        await this.api.sendMediaGroup(chatId, docs);
      }
    }
  }

  /**
   * Modo documento: todos los archivos tal cual. En slideshows incluye, por cada
   * slide, el MP4 de la foto animada (si lo hay) y su imagen fija original.
   */
  private async sendAsDocuments(chatId: number, media: DownloadedMedia, caption?: string): Promise<void> {
    const files = [...new Set([...media.files, ...media.originals])].sort((a, b) =>
      path.basename(a).localeCompare(path.basename(b), undefined, { numeric: true }),
    );
    if (media.audioFile) files.push(media.audioFile);
    for (let i = 0; i < files.length; i += ALBUM_MAX) {
      const chunk = files.slice(i, i + ALBUM_MAX);
      const withCaption = i === 0 && caption ? { caption, parse_mode: 'HTML' as const } : {};
      if (chunk.length === 1) {
        await this.api.sendDocument(chatId, new InputFile(chunk[0]!, path.basename(chunk[0]!)), withCaption);
        continue;
      }
      await this.api.sendMediaGroup(
        chatId,
        chunk.map((f, idx) => InputMediaBuilder.document(new InputFile(f, path.basename(f)), idx === 0 ? withCaption : {})),
      );
    }
  }

  /** Imágenes como documentos = calidad original, sin recompresión de Telegram. */
  private async sendOriginalFiles(chatId: number, files: readonly string[]): Promise<void> {
    const name = (i: number): string => `foto_${String(i + 1).padStart(2, '0')}${path.extname(files[i]!) || '.jpg'}`;
    for (let i = 0; i < files.length; i += ALBUM_MAX) {
      const chunk = files.slice(i, i + ALBUM_MAX);
      const isLast = i + ALBUM_MAX >= files.length;
      if (chunk.length === 1) {
        await this.api.sendDocument(chatId, new InputFile(chunk[0]!, name(i)), isLast ? { caption: ORIGINALS_CAPTION } : {});
        continue;
      }
      // En los álbumes de documentos el caption se muestra bajo el último elemento.
      const docs: InputMediaDocument[] = chunk.map((f, idx) =>
        InputMediaBuilder.document(new InputFile(f, name(i + idx)), isLast && idx === chunk.length - 1 ? { caption: ORIGINALS_CAPTION } : {}),
      );
      await this.api.sendMediaGroup(chatId, docs);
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
