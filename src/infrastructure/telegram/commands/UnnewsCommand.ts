import type { Context } from 'grammy';
import type { ManageSubscriptionUseCase } from '../../../application/use-cases/ManageSubscriptionUseCase.js';
import type { ILogger } from '../../../domain/ports/ILogger.js';
import { ChatTargetResolver } from '../ChatTargetResolver.js';
import { esc } from '../format.js';
import { BaseCommand } from './Command.js';

export class UnnewsCommand extends BaseCommand {
  readonly names = ['unnews', 'unwatch'];
  readonly description = 'Deja de vigilar una cuenta en este chat.';
  override readonly usage = '<usuario> [@canal|chat_id]';

  constructor(
    private readonly manage: ManageSubscriptionUseCase,
    private readonly targets: ChatTargetResolver,
    logger: ILogger,
  ) {
    super(logger);
  }

  async execute(ctx: Context, args: string): Promise<void> {
    const [account, chatRef] = this.splitArgs(args);
    if (!account) return this.replyUsage(ctx);
    try {
      const chatId = ChatTargetResolver.looksLikeChatRef(chatRef) ? (await this.targets.resolve(chatRef!)).chatId : ctx.chat!.id;
      const username = await this.manage.unsubscribe(chatId, account);
      await this.replyHtml(ctx, `🗑 Ya no vigilo <b>@${esc(username)}</b> aquí.`);
    } catch (err) {
      await this.replyHtml(ctx, this.errorText(err));
    }
  }
}
