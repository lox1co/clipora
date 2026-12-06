import type { Context } from 'grammy';
import type { DownloadMediaUseCase } from '../../../application/use-cases/DownloadMediaUseCase.js';
import { InvalidInputError } from '../../../domain/errors/AppError.js';
import type { ILogger } from '../../../domain/ports/ILogger.js';
import type { DownloadFormat } from '../../../domain/ports/IMediaDownloader.js';
import { MediaUrl } from '../../../domain/value-objects/MediaUrl.js';
import { BaseCommand } from './Command.js';

export interface MediaDownloadCommandConfig {
  names: string[];
  description: string;
  format: DownloadFormat;
  status: string;
  /** Restringe a un tipo de enlace (p. ej. solo YouTube para /yt). */
  accepts?: (url: MediaUrl) => boolean;
  rejectMessage?: string;
  /** Variante que envía el resultado como documento (calidad original). */
  asDocument?: boolean;
}

/** Crea la variante "como documento" de un comando: /dl → /dldoc, /mp3 → /mp3doc… */
export function asDocumentVariant(base: MediaDownloadCommandConfig): MediaDownloadCommandConfig {
  return {
    ...base,
    names: base.names.map((n) => `${n}doc`),
    description: `${base.description.replace(/\.$/, '')} (como documento, calidad original).`,
    asDocument: true,
  };
}

/** Un solo comando configurable sirve para /dl, /mp3, /audio, /yt (OCP). */
export class MediaDownloadCommand extends BaseCommand {
  override readonly heavy = true;
  override readonly usage = '<enlace>';
  readonly names: readonly string[];
  readonly description: string;

  constructor(
    private readonly downloadMedia: DownloadMediaUseCase,
    private readonly config: MediaDownloadCommandConfig,
    logger: ILogger,
  ) {
    super(logger);
    this.names = config.names;
    this.description = config.description;
  }

  async execute(ctx: Context, args: string): Promise<void> {
    const replied = ctx.msg?.reply_to_message?.text ?? ctx.msg?.reply_to_message?.caption ?? '';
    const url = MediaUrl.extractFrom(args) ?? MediaUrl.extractFrom(replied);
    if (!url) return this.replyUsage(ctx);

    await this.withStatus(ctx, this.config.status, async () => {
      if (this.config.accepts && !this.config.accepts(url)) {
        throw new InvalidInputError(this.config.rejectMessage ?? '❌ Enlace no soportado por este comando.');
      }
      const action = this.config.asDocument ? 'upload_document' : this.config.format === 'audio' ? 'upload_voice' : 'upload_video';
      await ctx.replyWithChatAction(action).catch(() => undefined);
      await this.downloadMedia.execute({
        url: url.value,
        format: this.config.format,
        chatId: ctx.chat!.id,
        asDocument: this.config.asDocument ?? false,
      });
    });
  }
}
