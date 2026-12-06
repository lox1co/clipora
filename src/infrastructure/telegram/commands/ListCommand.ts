import type { Context } from 'grammy';
import type { ManageSubscriptionUseCase } from '../../../application/use-cases/ManageSubscriptionUseCase.js';
import type { ILogger } from '../../../domain/ports/ILogger.js';
import { ChatTargetResolver } from '../ChatTargetResolver.js';
import { esc } from '../format.js';
import { BaseCommand } from './Command.js';

export class ListCommand extends BaseCommand {
  readonly names = ['list'];
  readonly description = 'Lista las cuentas vigiladas en este chat.';
  override readonly usage = '[@canal|chat_id]';

  constructor(
    private readonly manage: ManageSubscriptionUseCase,
    private readonly targets: ChatTargetResolver,
    logger: ILogger,
  ) {
    super(logger);
  }

  async execute(ctx: Context, args: string): Promise<void> {
    try {
      const [chatRef] = this.splitArgs(args);
      const chatId = ChatTargetResolver.looksLikeChatRef(chatRef) ? (await this.targets.resolve(chatRef!)).chatId : ctx.chat!.id;
      const subs = await this.manage.list(chatId);
      if (subs.length === 0) {
        await this.replyHtml(ctx, '📭 No hay cuentas vigiladas. Usa <code>/news usuario</code>.');
        return;
      }
      // Telegram limita los mensajes a 4096 caracteres: troceamos.
      const lines = subs.map(
        (s, i) => `${i + 1}. ${s.paused ? '⏸' : '🟢'} <a href="https://www.tiktok.com/@${esc(s.username)}">@${esc(s.username)}</a>`,
      );
      const chunks: string[] = [];
      let current = `📋 <b>Cuentas vigiladas (${subs.length})</b>\n`;
      for (const line of lines) {
        if (current.length + line.length + 1 > 4000) {
          chunks.push(current);
          current = '';
        }
        current += `\n${line}`;
      }
      chunks.push(current);
      for (const chunk of chunks) await this.replyHtml(ctx, chunk);
    } catch (err) {
      await this.replyHtml(ctx, this.errorText(err));
    }
  }
}
