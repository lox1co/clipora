import type { Context } from 'grammy';
import type { ManageSubscriptionUseCase } from '../../../application/use-cases/ManageSubscriptionUseCase.js';
import type { ILogger } from '../../../domain/ports/ILogger.js';
import { esc } from '../format.js';
import { BaseCommand } from './Command.js';

/** /pause y /resume comparten implementación (parametrizada por `paused`). */
export class PauseCommand extends BaseCommand {
  readonly names: readonly string[];
  readonly description: string;
  override readonly usage = '<usuario>';

  constructor(
    private readonly manage: ManageSubscriptionUseCase,
    private readonly paused: boolean,
    logger: ILogger,
  ) {
    super(logger);
    this.names = paused ? ['pause'] : ['resume'];
    this.description = paused ? 'Pausa un watcher sin borrarlo.' : 'Reanuda un watcher pausado.';
  }

  async execute(ctx: Context, args: string): Promise<void> {
    const [account] = this.splitArgs(args);
    if (!account) return this.replyUsage(ctx);
    try {
      const username = await this.manage.setPaused(ctx.chat!.id, account, this.paused);
      await this.replyHtml(ctx, `${this.paused ? '⏸ Pausado' : '▶️ Reanudado'}: <b>@${esc(username)}</b>`);
    } catch (err) {
      await this.replyHtml(ctx, this.errorText(err));
    }
  }
}
