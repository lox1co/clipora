import { DownloadedMedia } from '../../src/domain/entities/DownloadedMedia.js';
import type { MediaPost } from '../../src/domain/entities/MediaPost.js';
import type { ILogger } from '../../src/domain/ports/ILogger.js';
import type { DownloadRequest, IMediaDownloader } from '../../src/domain/ports/IMediaDownloader.js';
import type { IMediaOptimizer } from '../../src/domain/ports/IMediaOptimizer.js';
import type { INotifier } from '../../src/domain/ports/INotifier.js';
import type { IProfileScanner } from '../../src/domain/ports/IProfileScanner.js';
import type { TikTokUsername } from '../../src/domain/value-objects/TikTokUsername.js';

export const silentLogger: ILogger = {
  debug() {}, info() {}, warn() {}, error() {},
  child() { return silentLogger; },
};

export const fakeMedia = (url = 'https://x', onDispose?: () => void): DownloadedMedia =>
  new DownloadedMedia({
    kind: 'video',
    files: ['/tmp/video.mp4'],
    metadata: { title: 't', author: 'a', sourceUrl: url, durationSec: 10 },
    dispose: async () => onDispose?.(),
  });

export class FakeScanner implements IProfileScanner {
  posts: MediaPost[] = [];
  error: Error | null = null;
  async listLatestPosts(_u: TikTokUsername, limit: number) {
    if (this.error) throw this.error;
    return this.posts.slice(0, limit);
  }
}

export class FakeDownloader implements IMediaDownloader {
  readonly name: string;
  calls: string[] = [];
  disposed = 0;
  constructor(name = 'fake', private readonly behavior: 'ok' | 'fail' = 'ok', private readonly handles = true) {
    this.name = name;
  }
  canHandle(_r: DownloadRequest) { return this.handles; }
  async download(r: DownloadRequest) {
    this.calls.push(r.url.value);
    if (this.behavior === 'fail') throw new Error(`${this.name} failed`);
    return fakeMedia(r.url.value, () => this.disposed++);
  }
}

export const passthroughOptimizer: IMediaOptimizer = { fitToSize: async (m) => m };

export class FakeNotifier implements INotifier {
  media: Array<{ chatId: number; caption?: string }> = [];
  texts: Array<{ chatId: number; text: string }> = [];
  failFor = new Set<number>();
  async sendMedia(chatId: number, _m: DownloadedMedia, caption?: string) {
    if (this.failFor.has(chatId)) throw new Error('send failed');
    this.media.push({ chatId, caption });
  }
  async sendText(chatId: number, text: string) { this.texts.push({ chatId, text }); }
}

export const post = (id: string): MediaPost => ({ id, url: `https://www.tiktok.com/@user/video/${id}`, title: `post ${id}`, timestamp: null });
