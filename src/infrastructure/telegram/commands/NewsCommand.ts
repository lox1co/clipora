import type { Context } from 'grammy';
import type { SubscribeToAccountUseCase } from '../../../application/use-cases/SubscribeToAccountUseCase.js';
import type { ILogger } from '../../../domain/ports/ILogger.js';
import { ChatTargetResolver } from '../ChatTargetResolver.js';
import { esc } from '../format.js';
import { BaseCommand } from './Command.js';

/** /news <usuario|url> [@canal|chat_id] — vigila una cuenta y reenvía sus nuevos posts. */
export class NewsCommand extends BaseCommand {
  readonly names = ['news', 'watch'];
  readonly description = 'Vigila una cuenta de TikTok y envía aquí cada nuevo video.';
  override readonly usage = '<usuario|url> [@canal|chat_id]';
  override readonly heavy = true;

  constructor(
    private readonly subscribe: SubscribeToAccountUseCase,
    private readonly targets: ChatTargetResolver,
    private readonly pollIntervalMin: number,
    logger: ILogger,
  ) {
    super(logger);
  }

  async execute(ctx: Context, args: string): Promise<void> {
    const [account, chatRef] = this.splitArgs(args);
    if (!account) return this.replyUsage(ctx);

    await this.withStatus(ctx, `🔎 Buscando ${account}…`, async () => {
      const target = ChatTargetResolver.looksLikeChatRef(chatRef)
        ? await this.targets.resolve(chatRef!)
        : { chatId: ctx.chat!.id, title: 'este chat' };
      const result = await this.subscribe.execute({ target: account, chatId: target.chatId, userId: ctx.from?.id ?? null });
      const where = esc(target.title);
      return result.created
        ? `✅ Ahora vigilo <b>@${esc(result.username)}</b> y enviaré sus nuevos posts a ${where}.\n` +
            `⏱ Revisión cada ~${this.pollIntervalMin} min · ${result.baselinePosts} posts actuales ignorados.`
        : `ℹ️ ${where} ya seguía a <b>@${esc(result.username)}</b>.`;
    });
  }
}
