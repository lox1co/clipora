import { DownloadedMedia, type MediaMetadata } from '../../domain/entities/DownloadedMedia.js';
import { DownloadError } from '../../domain/errors/AppError.js';
import type { DownloadRequest, IMediaDownloader } from '../../domain/ports/IMediaDownloader.js';
import { isAudioFile, isAuxFile, isImageFile, isVideoFile } from '../fs/fileTypes.js';
import type { TempDir, TempStorage } from '../fs/TempStorage.js';
import type { ProcessRunner } from '../process/ProcessRunner.js';
import type { ToolOptions } from './ToolOptions.js';

export interface YtDlpOptions extends ToolOptions {
  ffmpegPath?: string | undefined;
  /** Tamaño objetivo para elegir formato (MB). */
  preferredMaxMb: number;
}

/**
 * Descargador genérico basado en yt-dlp: videos de TikTok, YouTube y cientos
 * de sitios más, además de extracción de audio a MP3.
 */
export class YtDlpDownloader implements IMediaDownloader {
  public readonly name = 'yt-dlp';

  constructor(
    private readonly runner: ProcessRunner,
    private readonly storage: TempStorage,
    private readonly options: YtDlpOptions,
  ) {}

  canHandle(request: DownloadRequest): boolean {
    // yt-dlp no soporta bien los slideshows de fotos de TikTok: se delega a gallery-dl.
    return !(request.url.isTikTokPhotoPost && request.format !== 'audio');
  }

  async download(request: DownloadRequest): Promise<DownloadedMedia> {
    const dir = await this.storage.create('ytdlp-');
    try {
      const { stdout } = await this.runner.run(this.options.binary, this.buildArgs(request, dir.path), {
        timeoutMs: this.options.timeoutMs,
      });
      return await this.toMedia(request, dir, stdout);
    } catch (err) {
      await dir.dispose();
      if (err instanceof DownloadError) throw err;
      throw new DownloadError(`yt-dlp failed for ${request.url.value}`, { cause: err });
    }
  }

  private buildArgs(request: DownloadRequest, outDir: string): string[] {
    const o = this.options;
    const args = [
      '--no-playlist',
      '--no-progress',
      '--no-warnings',
      '--restrict-filenames',
      '--dump-json',
      '--no-simulate',
      '--js-runtimes', 'node',
      '-o', `${outDir}/%(id)s.%(ext)s`,
    ];
    if (o.ffmpegPath && o.ffmpegPath !== 'ffmpeg') args.push('--ffmpeg-location', o.ffmpegPath);
    if (o.cookiesPath) args.push('--cookies', o.cookiesPath);
    if (o.proxyUrl) args.push('--proxy', o.proxyUrl);

    if (request.format === 'audio') {
      args.push('-f', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', '0', '--embed-metadata');
    } else {
      const max = Math.floor(o.preferredMaxMb * 0.95);
      args.push(
        '-f', `bv*[filesize<?${max}M]+ba/b[filesize<?${max}M]/bv*+ba/b`,
        // H.264 + MP4 = reproducción nativa en todos los clientes de Telegram.
        '-S', 'res:1080,vcodec:h264,acodec:m4a,ext:mp4:m4a',
        '--merge-output-format', 'mp4',
      );
    }
    args.push(...(o.extraArgs ?? []), '--', request.url.value);
    return args;
  }

  private async toMedia(request: DownloadRequest, dir: TempDir, stdout: string): Promise<DownloadedMedia> {
    const files = (await dir.listFiles()).filter((f) => !isAuxFile(f));
    const metadata = this.parseMetadata(stdout, request.url.value);
    const dispose = (): Promise<void> => dir.dispose();

    if (request.format === 'audio') {
      const audio = files.filter(isAudioFile);
      if (audio.length === 0) throw new DownloadError('yt-dlp produced no audio file');
      return new DownloadedMedia({ kind: 'audio', files: [audio[0]!], metadata, dispose });
    }

    const videos = files.filter(isVideoFile);
    if (videos.length > 0) return new DownloadedMedia({ kind: 'video', files: [videos[0]!], metadata, dispose });

    const images = files.filter(isImageFile);
    if (images.length > 0) {
      const audio = files.find(isAudioFile) ?? null;
      return new DownloadedMedia({ kind: 'images', files: images, originals: images, audioFile: audio, metadata, dispose });
    }
    // Ej.: slideshow de TikTok del que yt-dlp solo bajó la música → que otra estrategia lo intente.
    throw new DownloadError('yt-dlp produced no video/image files');
  }

  private parseMetadata(stdout: string, fallbackUrl: string): MediaMetadata {
    const line = stdout.split('\n').find((l) => l.trim().startsWith('{'));
    if (!line) return { title: null, author: null, sourceUrl: fallbackUrl, durationSec: null };
    try {
      const info = JSON.parse(line) as Record<string, unknown>;
      const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
      return {
        title: str(info['description']) ?? str(info['title']),
        author: str(info['uploader']) ?? str(info['creator']) ?? str(info['channel']),
        sourceUrl: str(info['webpage_url']) ?? fallbackUrl,
        durationSec: typeof info['duration'] === 'number' ? info['duration'] : null,
      };
    } catch {
      return { title: null, author: null, sourceUrl: fallbackUrl, durationSec: null };
    }
  }
}
