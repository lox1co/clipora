import type { MediaMetadata } from '../../domain/entities/DownloadedMedia.js';

const MAX_CAPTION = 1000; // Telegram permite 1024 en captions

/** Construye captions en HTML seguro para Telegram. */
export class CaptionFormatter {
  static escape(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  format(meta: MediaMetadata, header?: string): string {
    const parts: string[] = [];
    if (header) parts.push(header);
    if (meta.author) parts.push(`👤 <b>${CaptionFormatter.escape(meta.author)}</b>`);
    if (meta.title) {
      const title = meta.title.length > 600 ? `${meta.title.slice(0, 600)}…` : meta.title;
      parts.push(CaptionFormatter.escape(title));
    }
    parts.push(`🔗 <a href="${CaptionFormatter.escape(meta.sourceUrl)}">Ver original</a>`);
    const caption = parts.join('\n\n');
    return caption.length > MAX_CAPTION ? caption.slice(0, MAX_CAPTION) : caption;
  }
}
