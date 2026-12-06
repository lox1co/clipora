import type { IUrlResolver } from '../../domain/ports/IUrlResolver.js';
import { MediaUrl } from '../../domain/value-objects/MediaUrl.js';
import { BROWSER_HEADERS } from './http.js';

/** Expande enlaces cortos de TikTok siguiendo las redirecciones HTTP. */
export class HttpUrlResolver implements IUrlResolver {
  constructor(private readonly timeoutMs = 10_000) {}

  async resolve(url: MediaUrl): Promise<MediaUrl> {
    if (!url.isTikTokShortLink) return url;
    try {
      const res = await fetch(url.value, {
        method: 'GET',
        redirect: 'follow',
        headers: BROWSER_HEADERS,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      await res.body?.cancel();
      return MediaUrl.parse(res.url || url.value);
    } catch {
      return url; // yt-dlp también sabe seguir redirecciones
    }
  }
}
