import { readFile } from 'node:fs/promises';
import { DownloadedMedia, type MediaMetadata } from '../../domain/entities/DownloadedMedia.js';
import { DownloadError } from '../../domain/errors/AppError.js';
import type { DownloadRequest, IMediaDownloader } from '../../domain/ports/IMediaDownloader.js';
import { isAudioFile, isImageFile, isVideoFile } from '../fs/fileTypes.js';
import type { TempStorage } from '../fs/TempStorage.js';
import type { ProcessRunner } from '../process/ProcessRunner.js';
import type { ToolOptions } from './ToolOptions.js';

/** Descargador de posts de TikTok (sobre todo slideshows de fotos) con gallery-dl. */
export class GalleryDlDownloader implements IMediaDownloader {
  public readonly name = 'gallery-dl';

  constructor(
    private readonly runner: ProcessRunner,
    private readonly storage: TempStorage,
    private readonly options: ToolOptions,
  ) {}

  canHandle(request: DownloadRequest): boolean {
    return request.url.isTikTok && request.format !== 'audio';
  }

  async download(request: DownloadRequest): Promise<DownloadedMedia> {
    const dir = await this.storage.create('gdl-');
    try {
      const args = ['-D', dir.path, '--no-mtime', '--write-metadata'];
      if (this.options.cookiesPath) args.push('-C', this.options.cookiesPath);
      if (this.options.proxyUrl) args.push('--proxy', this.options.proxyUrl);
      args.push('--', request.url.value);
      await this.runner.run(this.options.binary, args, { timeoutMs: this.options.timeoutMs });

      const all = await dir.listFiles();
      const metadata = await this.readMetadata(all, request.url.value);
      const dispose = (): Promise<void> => dir.dispose();

      const images = all.filter(isImageFile);
      if (images.length > 0) {
        return new DownloadedMedia({
          kind: 'images',
          files: images,
          originals: images,
          audioFile: all.find(isAudioFile) ?? null,
          metadata,
          dispose,
        });
      }
      const video = all.find(isVideoFile);
      if (video) return new DownloadedMedia({ kind: 'video', files: [video], metadata, dispose });
      throw new DownloadError('gallery-dl produced no media files');
    } catch (err) {
      await dir.dispose();
      if (err instanceof DownloadError) throw err;
      throw new DownloadError(`gallery-dl failed for ${request.url.value}`, { cause: err });
    }
  }

  private async readMetadata(files: string[], url: string): Promise<MediaMetadata> {
    const jsonFile = files.find((f) => f.endsWith('.json'));
    const base: MediaMetadata = { title: null, author: null, sourceUrl: url, durationSec: null };
    if (!jsonFile) return base;
    try {
      const data = JSON.parse(await readFile(jsonFile, 'utf8')) as {
        desc?: string;
        author?: { uniqueId?: string; nickname?: string };
      };
      return {
        ...base,
        title: data.desc?.trim() || null,
        author: data.author?.nickname ?? data.author?.uniqueId ?? null,
      };
    } catch {
      return base;
    }
  }
}
