import type { Context } from 'grammy';
import type { SendLatestPostsUseCase } from '../../../application/use-cases/SendLatestPostsUseCase.js';
import type { ILogger } from '../../../domain/ports/ILogger.js';
import { BaseCommand } from './Command.js';

export class LatestCommand extends BaseCommand {
  readonly names: readonly string[];
  readonly description: string;
  override readonly usage = '<usuario> [n]';
  override readonly heavy = true;

  /** @param asDocument true = variante /latestdoc que envía documentos. */
  constructor(
    private readonly latest: SendLatestPostsUseCase,
    private readonly asDocument: boolean,
    logger: ILogger,
  ) {
    super(logger);
    this.names = asDocument ? ['latestdoc'] : ['latest'];
    this.description = asDocument
      ? 'Envía los últimos N videos de una cuenta como documentos (calidad original).'
      : 'Envía los últimos N videos de una cuenta.';
  }

  async execute(ctx: Context, args: string): Promise<void> {
    const [target, n] = this.splitArgs(args);
    if (!target) return this.replyUsage(ctx);
    const count = Number.parseInt(n ?? '3', 10) || 3;

    await this.withStatus(ctx, `⏳ Descargando los últimos ${count} posts de ${target}…`, async () => {
      const { sent, failed } = await this.latest.execute({ target, count, chatId: ctx.chat!.id, asDocument: this.asDocument });
      return failed > 0 ? `✅ Enviados ${sent}, fallidos ${failed}.` : undefined;
    });
  }
}
