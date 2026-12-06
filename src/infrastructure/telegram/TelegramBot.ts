import { autoRetry } from '@grammyjs/auto-retry';
import { Bot, type Context } from 'grammy';
import type { ILogger } from '../../domain/ports/ILogger.js';
import { MediaUrl } from '../../domain/value-objects/MediaUrl.js';
import type { TaskQueue } from '../queue/TaskQueue.js';
import type { CommandRegistry } from './CommandRegistry.js';
import type { MediaDownloadCommand } from './commands/MediaDownloadCommand.js';
import type { AuthMiddleware } from './middlewares/AuthMiddleware.js';

export interface TelegramBotDeps {
  auth: AuthMiddleware;
  registry: CommandRegistry;
  queue: TaskQueue;
  logger: ILogger;
}

/** Envuelve el ciclo de vida del bot de grammY (long polling). */
export class TelegramBot {
  readonly bot: Bot<Context>;
  private linkHandler: MediaDownloadCommand | null = null;

  constructor(token: string, apiRoot: string | undefined, private readonly deps: TelegramBotDeps) {
    this.bot = new Bot<Context>(token, apiRoot ? { client: { apiRoot } } : {});
    this.bot.api.config.use(autoRetry({ maxRetryAttempts: 3, maxDelaySeconds: 60 }));
  }

  /** Comando usado cuando se pega un enlace sin comando en un chat privado. */
  useLinkHandler(command: MediaDownloadCommand): void {
    this.linkHandler = command;
  }

  async start(): Promise<void> {
    const { auth, registry, queue, logger } = this.deps;

    this.bot.use(auth.middleware());
    registry.attach(this.bot);

    // Enlaces pegados directamente en chats privados.
    this.bot.chatType('private').on('message:text', (ctx) => {
      if (ctx.message.text.startsWith('/')) return;
      const url = MediaUrl.extractFrom(ctx.message.text);
      const handler = this.linkHandler;
      if (!url || !handler) return ctx.reply('Envíame un enlace o usa /help.');
      queue.enqueue('auto-link', () => handler.execute(ctx, url.value));
    });

    this.bot.catch((err) => logger.error('Bot error', { error: String(err.error), update: err.ctx.update.update_id }));

    await this.bot.init();
    await registry.publishMenu(this.bot).catch((err: unknown) => logger.warn('Could not set commands menu', { error: String(err) }));

    void this.bot.start({
      allowed_updates: ['message', 'channel_post'],
      onStart: (me) => logger.info('Telegram bot started', { username: me.username }),
    });
  }

  async stop(): Promise<void> {
    await this.bot.stop();
  }
}
