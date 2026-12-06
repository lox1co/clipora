import path from 'node:path';
import type { DownloadedMedia } from '../../domain/entities/DownloadedMedia.js';
import { FileTooLargeError } from '../../domain/errors/AppError.js';
import type { ILogger } from '../../domain/ports/ILogger.js';
import type { IMediaOptimizer } from '../../domain/ports/IMediaOptimizer.js';
import { fileSize } from '../fs/TempStorage.js';
import type { ProcessRunner } from '../process/ProcessRunner.js';

export interface FfmpegOptions {
  ffmpegPath: string;
  ffprobePath: string;
  timeoutMs: number;
}

const AUDIO_KBPS = 96;
const MIN_VIDEO_KBPS = 150;

/** Recomprime video/audio con ffmpeg para respetar el límite de subida de Telegram. */
export class FfmpegMediaOptimizer implements IMediaOptimizer {
  constructor(
    private readonly runner: ProcessRunner,
    private readonly options: FfmpegOptions,
    private readonly logger: ILogger,
  ) {}

  async fitToSize(media: DownloadedMedia, maxBytes: number): Promise<DownloadedMedia> {
    if (media.kind === 'images') return media; // cada foto es pequeña; el notifier las agrupa

    const file = media.primaryFile;
    const size = await fileSize(file);
    if (size <= maxBytes) return media;

    const duration = media.metadata.durationSec ?? (await this.probeDuration(file));
    if (!duration || duration <= 0) throw new FileTooLargeError(size, maxBytes, media.metadata.sourceUrl);

    // Presupuesto total en kbps con margen del 8% para el contenedor.
    const totalKbps = Math.floor(((maxBytes * 8) / 1000 / duration) * 0.92);
    const output = path.join(path.dirname(file), `optimized-${path.basename(file, path.extname(file))}`);

    let outFile: string;
    if (media.kind === 'audio') {
      const kbps = Math.min(192, totalKbps);
      if (kbps < 32) throw new FileTooLargeError(size, maxBytes, media.metadata.sourceUrl);
      outFile = `${output}.mp3`;
      await this.ffmpeg(['-i', file, '-vn', '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, outFile]);
    } else {
      const videoKbps = totalKbps - AUDIO_KBPS;
      if (videoKbps < MIN_VIDEO_KBPS) throw new FileTooLargeError(size, maxBytes, media.metadata.sourceUrl);
      outFile = `${output}.mp4`;
      this.logger.info('Re-encoding video to fit size', { sizeMb: (size / 1048576).toFixed(1), videoKbps });
      await this.ffmpeg([
        '-i', file,
        '-c:v', 'libx264', '-preset', 'veryfast',
        '-b:v', `${videoKbps}k`, '-maxrate', `${videoKbps}k`, '-bufsize', `${videoKbps * 2}k`,
        '-vf', "scale='min(720,iw)':-2",
        '-c:a', 'aac', '-b:a', `${AUDIO_KBPS}k`,
        '-movflags', '+faststart',
        outFile,
      ]);
    }

    const newSize = await fileSize(outFile);
    if (newSize > maxBytes) throw new FileTooLargeError(newSize, maxBytes, media.metadata.sourceUrl);
    return media.withFiles([outFile]);
  }

  private async ffmpeg(args: string[]): Promise<void> {
    await this.runner.run(this.options.ffmpegPath, ['-y', '-hide_banner', '-loglevel', 'error', ...args], {
      timeoutMs: this.options.timeoutMs,
    });
  }

  private async probeDuration(file: string): Promise<number | null> {
    try {
      const { stdout } = await this.runner.run(this.options.ffprobePath, [
        '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file,
      ]);
      const n = Number.parseFloat(stdout.trim());
      return Number.isFinite(n) ? n : null;
    } catch {
      return null;
    }
  }
}
