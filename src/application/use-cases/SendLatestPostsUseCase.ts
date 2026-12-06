import { sortPostsOldestFirst } from '../../domain/entities/MediaPost.js';
import type { IProfileScanner } from '../../domain/ports/IProfileScanner.js';
import { TikTokUsername } from '../../domain/value-objects/TikTokUsername.js';
import type { DownloadMediaUseCase } from './DownloadMediaUseCase.js';

/** Envía los últimos N posts de una cuenta al chat. */
export class SendLatestPostsUseCase {
  constructor(
    private readonly scanner: IProfileScanner,
    private readonly downloadMedia: DownloadMediaUseCase,
    private readonly maxCount: number,
  ) {}

  async execute(input: { target: string; count: number; chatId: number; asDocument?: boolean }): Promise<{ sent: number; failed: number }> {
    const username = TikTokUsername.parse(input.target);
    const count = Math.max(1, Math.min(input.count, this.maxCount));
    const posts = sortPostsOldestFirst((await this.scanner.listLatestPosts(username, count)).slice(0, count));
    let sent = 0;
    let failed = 0;
    for (const post of posts) {
      try {
        await this.downloadMedia.execute({ url: post.url, format: 'auto', chatId: input.chatId, asDocument: input.asDocument ?? false });
        sent++;
      } catch {
        failed++;
      }
    }
    return { sent, failed };
  }
}
