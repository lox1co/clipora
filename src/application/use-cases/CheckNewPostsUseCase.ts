import type { DownloadedMedia } from '../../domain/entities/DownloadedMedia.js';
import { sortPostsOldestFirst, type MediaPost } from '../../domain/entities/MediaPost.js';
import { TikTokAccount } from '../../domain/entities/TikTokAccount.js';
import { ChatUnreachableError } from '../../domain/errors/AppError.js';
import type { ILogger } from '../../domain/ports/ILogger.js';
import type { IMediaDownloader } from '../../domain/ports/IMediaDownloader.js';
import type { IMediaOptimizer } from '../../domain/ports/IMediaOptimizer.js';
import type { INotifier } from '../../domain/ports/INotifier.js';
import type { IProfileScanner } from '../../domain/ports/IProfileScanner.js';
import type { IAccountRepository, ISentPostRepository, ISubscriptionRepository } from '../../domain/ports/repositories.js';
import { MediaUrl } from '../../domain/value-objects/MediaUrl.js';
import { TikTokUsername } from '../../domain/value-objects/TikTokUsername.js';
import { CaptionFormatter } from '../services/CaptionFormatter.js';
import type { StatsTracker } from '../services/StatsTracker.js';

export interface CheckNewPostsOptions {
  scanDepth: number;
  maxNewPerCheck: number;
  pollIntervalMs: number;
  maxUploadBytes: number;
  keepSentPerAccount: number;
}

/**
 * Revisa una cuenta: detecta posts nuevos, descarga cada uno UNA vez y lo
 * envía a todos los chats suscritos. Devuelve el número de posts notificados.
 */
export class CheckNewPostsUseCase {
  constructor(
    private readonly accounts: IAccountRepository,
    private readonly subscriptions: ISubscriptionRepository,
    private readonly sentPosts: ISentPostRepository,
    private readonly scanner: IProfileScanner,
    private readonly downloader: IMediaDownloader,
    private readonly optimizer: IMediaOptimizer,
    private readonly notifier: INotifier,
    private readonly captions: CaptionFormatter,
    private readonly stats: StatsTracker,
    private readonly logger: ILogger,
    private readonly options: CheckNewPostsOptions,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(account: TikTokAccount): Promise<number> {
    const log = this.logger.child({ account: account.username });
    this.stats.increment('scans');
    try {
      const notified = await this.check(account);
      const now = this.now();
      await this.accounts.recordSuccess(account.id, now, this.nextCheck(now, this.options.pollIntervalMs));
      return notified;
    } catch (err) {
      this.stats.increment('scanErrors');
      const message = err instanceof Error ? err.message : String(err);
      const backoff = TikTokAccount.computeBackoffMs(this.options.pollIntervalMs, account.failureCount + 1);
      await this.accounts.recordFailure(account.id, message.slice(0, 500), this.nextCheck(this.now(), backoff));
      log.warn('Scan failed', { error: message, failures: account.failureCount + 1 });
      return 0;
    }
  }

  private async check(account: TikTokAccount): Promise<number> {
    const username = TikTokUsername.parse(account.username);
    const posts = await this.scanner.listLatestPosts(username, this.options.scanDepth);
    if (posts.length === 0) return 0;

    const unsentIds = new Set(await this.sentPosts.filterUnsent(account.id, posts.map((p) => p.id)));

    if (!account.initialized) {
      await this.sentPosts.markSent(account.id, [...unsentIds]);
      await this.accounts.markInitialized(account.id);
      return 0;
    }
    if (unsentIds.size === 0) return 0;

    const fresh = sortPostsOldestFirst(posts.filter((p) => unsentIds.has(p.id)));
    // Si hay demasiados (p. ej. tras una caída larga), solo se envían los más recientes.
    const skipped = fresh.slice(0, Math.max(0, fresh.length - this.options.maxNewPerCheck));
    const toSend = fresh.slice(skipped.length);
    if (skipped.length > 0) await this.sentPosts.markSent(account.id, skipped.map((p) => p.id));

    const chatIds = await this.subscriptions.listActiveChatIds(account.id);
    for (const post of toSend) {
      if (chatIds.length > 0) await this.deliver(account.username, post, chatIds);
      await this.sentPosts.markSent(account.id, [post.id]);
      this.stats.increment('postsNotified');
    }
    await this.sentPosts.prune(account.id, this.options.keepSentPerAccount);
    return toSend.length;
  }

  private async deliver(username: string, post: MediaPost, chatIds: number[]): Promise<void> {
    const header = `🆕 Nuevo post de <b>@${CaptionFormatter.escape(username)}</b>`;
    let media: DownloadedMedia | null = null;
    try {
      media = await this.downloader.download({ url: MediaUrl.parse(post.url), format: 'auto' });
      const fitted = await this.optimizer.fitToSize(media, this.options.maxUploadBytes);
      const caption = this.captions.format({ ...fitted.metadata, sourceUrl: post.url }, header);
      await this.broadcast(chatIds, (chatId) => this.notifier.sendMedia(chatId, fitted, caption));
    } catch (err) {
      // Si no se puede descargar, al menos avisamos con el enlace.
      this.logger.warn('Post download failed, sending link', { post: post.url, error: String(err) });
      const text = `${header}\n\n${post.title ? CaptionFormatter.escape(post.title) + '\n\n' : ''}🔗 ${post.url}`;
      await this.broadcast(chatIds, (chatId) => this.notifier.sendText(chatId, text));
    } finally {
      await media?.dispose();
    }
  }

  private async broadcast(chatIds: number[], send: (chatId: number) => Promise<void>): Promise<void> {
    for (const chatId of chatIds) {
      try {
        await send(chatId);
      } catch (err) {
        if (err instanceof ChatUnreachableError) {
          // El bot fue expulsado o el chat ya no existe: limpiamos sus watchers.
          const removed = await this.subscriptions.removeAllForChat(chatId);
          this.logger.warn('Chat unreachable, subscriptions removed', { chatId, removed });
        } else {
          this.logger.error('Failed to deliver to chat', { chatId, error: String(err) });
        }
      }
    }
  }

  private nextCheck(from: Date, delayMs: number): Date {
    const jitter = Math.floor(Math.random() * Math.min(60_000, delayMs * 0.1));
    return new Date(from.getTime() + delayMs + jitter);
  }
}
