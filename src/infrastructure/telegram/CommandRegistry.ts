import type { Bot, Context } from 'grammy';
import type { ILogger } from '../../domain/ports/ILogger.js';
import type { TaskQueue } from '../queue/TaskQueue.js';
import type { ICommand } from './commands/Command.js';

/** Registra comandos en grammY y publica el menú de comandos en Telegram. */
export class CommandRegistry {
  private readonly commands: ICommand[] = [];

  constructor(
    private readonly queue: TaskQueue,
    private readonly logger: ILogger,
  ) {}

  add(...commands: ICommand[]): this {
    this.commands.push(...commands);
    return this;
  }

  list(): readonly ICommand[] {
    return this.commands;
  }

  attach(bot: Bot<Context>): void {
    for (const command of this.commands) {
      bot.command([...command.names], async (ctx) => {
        const args = typeof ctx.match === 'string' ? ctx.match : '';
        const run = (): Promise<void> => command.execute(ctx, args);
        if (command.heavy) {
          // No bloquea el procesamiento de otros updates.
          this.queue.enqueue(command.names[0]!, run);
        } else {
          await run().catch((err: unknown) =>
            this.logger.error('Command failed', { command: command.names[0], error: String(err) }),
          );
        }
      });
    }
  }

  async publishMenu(bot: Bot<Context>): Promise<void> {
    await bot.api.setMyCommands(
      this.commands
        .filter((c) => c.names[0] !== 'start')
        .map((c) => ({ command: c.names[0]!, description: c.description.slice(0, 256) })),
    );
  }
}
