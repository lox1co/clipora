import type { Context } from 'grammy';
import type { ILogger } from '../../../domain/ports/ILogger.js';
import type { AuthMiddleware } from '../middlewares/AuthMiddleware.js';
import { BaseCommand, type ICommand } from './Command.js';

export class IdCommand extends BaseCommand {
  readonly names = ['id'];
  readonly description = 'Muestra tu ID y el de este chat.';

  async execute(ctx: Context): Promise<void> {
    await this.replyHtml(ctx, `🆔 Usuario: <code>${ctx.from?.id ?? '—'}</code>\n💬 Chat: <code>${ctx.chat?.id}</code>`);
  }
}

export class HelpCommand extends BaseCommand {
  readonly names = ['help'];
  readonly description = 'Muestra la ayuda.';

  /** Recibe la lista de comandos de forma perezosa para incluirse a sí mismo. */
  constructor(private readonly commands: () => readonly ICommand[], logger: ILogger) {
    super(logger);
  }

  async execute(ctx: Context): Promise<void> {
    const lines = this.commands().map(
      (c) => `/${c.names[0]}${c.usage ? ` <code>${c.usage.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</code>` : ''} — ${c.description}`,
    );
    await this.replyHtml(
      ctx,
      `🤖 <b>tikdl</b> — descargas de TikTok, YouTube y más\n\n${lines.join('\n')}\n\n💡 También puedes pegar un enlace directamente en el chat privado.`,
    );
  }
}

export class StartCommand extends BaseCommand {
  readonly names = ['start'];
  readonly description = 'Inicia el bot.';

  constructor(private readonly auth: AuthMiddleware, private readonly help: HelpCommand, logger: ILogger) {
    super(logger);
  }

  async execute(ctx: Context, args: string): Promise<void> {
    if (!this.auth.isAuthorized(ctx)) {
      await this.replyHtml(ctx, `👋 Hola. Tu ID es <code>${ctx.from?.id}</code>. Pide acceso al administrador.`);
      return;
    }
    await this.help.execute(ctx, args);
  }
}
