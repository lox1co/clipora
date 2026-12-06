import type { DownloadedMedia } from '../../domain/entities/DownloadedMedia.js';
import { AppError, DownloadError } from '../../domain/errors/AppError.js';
import type { ILogger } from '../../domain/ports/ILogger.js';
import type { DownloadRequest, IMediaDownloader } from '../../domain/ports/IMediaDownloader.js';

/**
 * Chain of Responsibility: prueba cada estrategia compatible en orden hasta
 * que una funcione. Añadir un nuevo backend = registrar otra clase (OCP).
 */
export class CompositeDownloader implements IMediaDownloader {
  public readonly name = 'composite';

  constructor(
    private readonly strategies: readonly IMediaDownloader[],
    private readonly logger: ILogger,
  ) {}

  canHandle(request: DownloadRequest): boolean {
    return this.strategies.some((s) => s.canHandle(request));
  }

  async download(request: DownloadRequest): Promise<DownloadedMedia> {
    const candidates = this.strategies.filter((s) => s.canHandle(request));
    if (candidates.length === 0) throw new DownloadError(`No downloader supports ${request.url.value}`);

    const errors: unknown[] = [];
    for (const strategy of candidates) {
      try {
        const media = await strategy.download(request);
        this.logger.debug('Downloaded', { strategy: strategy.name, url: request.url.value, kind: media.kind });
        return media;
      } catch (err) {
        errors.push(err);
        this.logger.warn('Downloader failed, trying next', {
          strategy: strategy.name,
          url: request.url.value,
          error: describe(err),
        });
      }
    }
    throw new DownloadError(`All downloaders failed for ${request.url.value}`, {
      cause: new AggregateError(errors),
    });
  }
}

function describe(err: unknown): string {
  if (err instanceof AppError && err.cause instanceof Error) return `${err.message}: ${err.cause.message}`;
  return err instanceof Error ? err.message : String(err);
}
