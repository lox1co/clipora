import type { Context } from 'grammy';
import { AppError } from '../../../domain/errors/AppError.js';
import type { ILogger } from '../../../domain/ports/ILogger.js';
import { esc } from '../format.js';

export interface ICommand {
  /** Nombre(s) del comando sin barra. El primero es el principal. */
  readonly names: readonly string[];
  readonly description: string;
  readonly usage: string;
  /** true = se ejecuta en la cola en segundo plano (descargas, escaneos). */
  readonly heavy: boolean;
  execute(ctx: Context, args: string): Promise<void>;
}

/** Utilidades comunes para los comandos (Template Method para manejo de errores). */
export abstract class BaseCommand implements ICommand {
  abstract readonly names: readonly string[];
  abstract readonly description: string;
  readonly usage: string = '';
  readonly heavy: boolean = false;

  constructor(protected readonly logger: ILogger) {}

  abstract execute(ctx: Context, args: string): Promise<void>;

  protected splitArgs(args: string): string[] {
    return args.split(/\s+/).filter(Boolean);
  }

  protected async replyHtml(ctx: Context, text: string): Promise<void> {
    await ctx.reply(text, { parse_mode: 'HTML', link_preview_options: { is_disabled: true } });
  }

  protected async replyUsage(ctx: Context): Promise<void> {
    await this.replyHtml(ctx, `ℹ️ Uso: <code>/${this.names[0]} ${esc(this.usage)}</code>
${esc(this.description)}`);
  }

  /** Muestra un mensaje de estado mientras dura `work` y lo reemplaza por el error si falla. */
  protected async withStatus(ctx: Context, status: string, work: () => Promise<string | void>): Promise<void> {
    const msg = await ctx.reply(status);
    try {
      const done = await work();
      if (done) await ctx.api.editMessageText(msg.chat.id, msg.message_id, done, { parse_mode: 'HTML' });
      else await ctx.api.deleteMessage(msg.chat.id, msg.message_id).catch(() => undefined);
    } catch (err) {
      await ctx.api
        .editMessageText(msg.chat.id, msg.message_id, this.errorText(err), { parse_mode: 'HTML' })
        .catch(() => ctx.reply(this.errorText(err)));
    }
  }

  protected errorText(err: unknown): string {
    if (err instanceof AppError) return err.userMessage;
    this.logger.error('Unexpected command error', { command: this.names[0], error: err instanceof Error ? err.stack : String(err) });
    return '⚠️ Ocurrió un error inesperado. Revisa los logs del servidor.';
  }
}
