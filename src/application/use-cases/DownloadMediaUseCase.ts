import type { DownloadFormat, IMediaDownloader } from '../../domain/ports/IMediaDownloader.js';
import type { IMediaOptimizer } from '../../domain/ports/IMediaOptimizer.js';
import type { INotifier } from '../../domain/ports/INotifier.js';
import type { IUrlResolver } from '../../domain/ports/IUrlResolver.js';
import { MediaUrl } from '../../domain/value-objects/MediaUrl.js';
import type { CaptionFormatter } from '../services/CaptionFormatter.js';
import type { StatsTracker } from '../services/StatsTracker.js';

export interface DownloadMediaInput {
  url: string;
  format: DownloadFormat;
  chatId: number;
  /** Enviar como documentos en lugar de foto/video/audio. */
  asDocument?: boolean;
}

/** Descarga un enlace (TikTok, YouTube, ...) y lo envía al chat. */
export class DownloadMediaUseCase {
  constructor(
    private readonly resolver: IUrlResolver,
    private readonly downloader: IMediaDownloader,
    private readonly optimizer: IMediaOptimizer,
    private readonly notifier: INotifier,
    private readonly captions: CaptionFormatter,
    private readonly stats: StatsTracker,
    private readonly maxUploadBytes: number,
  ) {}

  async execute(input: DownloadMediaInput): Promise<void> {
    const url = await this.resolver.resolve(MediaUrl.parse(input.url));
    let media;
    try {
      media = await this.downloader.download({ url, format: input.format });
    } catch (err) {
      this.stats.increment('downloadsFailed');
      throw err;
    }
    try {
      const fitted = await this.optimizer.fitToSize(media, this.maxUploadBytes);
      await this.notifier.sendMedia(input.chatId, fitted, this.captions.format(fitted.metadata), {
        asDocument: input.asDocument ?? false,
      });
      this.stats.increment('downloadsOk');
    } finally {
      await media.dispose();
    }
  }
}
