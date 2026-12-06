import type { MediaUrl } from '../value-objects/MediaUrl.js';

/** Expande enlaces cortos (vm.tiktok.com, etc.) siguiendo redirecciones. */
export interface IUrlResolver {
  resolve(url: MediaUrl): Promise<MediaUrl>;
}
