import type { Context } from 'grammy';
import type { ILogger } from '../../../domain/ports/ILogger.js';
import type { WatcherScheduler } from '../../scheduler/WatcherScheduler.js';
import { BaseCommand } from './Command.js';

export class CheckNowCommand extends BaseCommand {
  readonly names = ['check'];
  readonly description = 'Fuerza una revisión inmediata de todas las cuentas.';
  override readonly heavy = true;

  constructor(private readonly scheduler: WatcherScheduler, logger: ILogger) {
    super(logger);
  }

  async execute(ctx: Context): Promise<void> {
    await this.withStatus(ctx, '🔄 Revisando todas las cuentas…', async () => {
      const { checked, notified } = await this.scheduler.runNow();
      return `✅ Revisión completa: ${checked} cuentas, ${notified} posts nuevos enviados.`;
    });
  }
}
