import { InvalidInputError } from '../errors/AppError.js';

const URL_IN_TEXT_RE = /https?:\/\/[^\s<>"']+/i;

/** Value Object: URL http(s) válida con helpers de plataforma. */
export class MediaUrl {
  private constructor(private readonly url: URL) {}

  static parse(input: string): MediaUrl {
    let url: URL;
    try {
      url = new URL(input.trim());
    } catch {
      throw new InvalidInputError('❌ Eso no parece un enlace válido.');
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new InvalidInputError('❌ Solo se aceptan enlaces http(s).');
    }
    return new MediaUrl(url);
  }

  /** Extrae el primer enlace de un texto libre, o null. */
  static extractFrom(text: string): MediaUrl | null {
    const match = URL_IN_TEXT_RE.exec(text);
    if (!match) return null;
    try {
      return MediaUrl.parse(match[0]);
    } catch {
      return null;
    }
  }

  get value(): string {
    return this.url.toString();
  }

  get host(): string {
    return this.url.hostname.toLowerCase();
  }

  get isTikTok(): boolean {
    return this.host === 'tiktok.com' || this.host.endsWith('.tiktok.com');
  }

  /** Enlaces cortos tipo vm.tiktok.com / vt.tiktok.com / tiktok.com/t/xxx */
  get isTikTokShortLink(): boolean {
    return this.isTikTok && (/^(vm|vt)\./.test(this.host) || this.url.pathname.startsWith('/t/'));
  }

  get isTikTokPhotoPost(): boolean {
    return this.isTikTok && /\/photo\/\d+/.test(this.url.pathname);
  }

  get isYouTube(): boolean {
    return /(^|\.)youtube\.com$/.test(this.host) || this.host === 'youtu.be' || this.host === 'music.youtube.com';
  }

  toString(): string {
    return this.value;
  }
}
