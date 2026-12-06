import type { MediaPost } from '../entities/MediaPost.js';
import type { TikTokUsername } from '../value-objects/TikTokUsername.js';

export interface IProfileScanner {
  /** Devuelve los últimos `limit` posts. Lanza AccountNotFoundError si no existe. */
  listLatestPosts(username: TikTokUsername, limit: number): Promise<MediaPost[]>;
}
