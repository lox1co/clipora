import type { Context } from 'grammy';
import type { GetStatsUseCase } from '../../../application/use-cases/GetStatsUseCase.js';
import type { ILogger } from '../../../domain/ports/ILogger.js';
import type { TaskQueue } from '../../queue/TaskQueue.js';
import { duration } from '../format.js';
import { BaseCommand } from './Command.js';

export class StatsCommand extends BaseCommand {
  readonly names = ['stats'];
  readonly description = 'Estadísticas del bot.';

  constructor(private readonly getStats: GetStatsUseCase, private readonly queue: TaskQueue, logger: ILogger) {
    super(logger);
  }

  async execute(ctx: Context): Promise<void> {
    const s = await this.getStats.execute();
    await this.replyHtml(
      ctx,
      [
        '📊 <b>Estadísticas</b>',
        '',
        `👀 Cuentas vigiladas: <b>${s.accounts}</b>`,
        `🔔 Suscripciones: <b>${s.subscriptions}</b>`,
        `⬇️ Descargas OK / fallidas: <b>${s.downloadsOk}</b> / <b>${s.downloadsFailed}</b>`,
        `🆕 Posts notificados: <b>${s.postsNotified}</b>`,
        `🔄 Escaneos (errores): <b>${s.scans}</b> (${s.scanErrors})`,
        `📥 Trabajos en cola: <b>${this.queue.pending}</b>`,
        `⏱ Activo desde hace: <b>${duration(s.uptimeSec)}</b>`,
      ].join('\n'),
    );
  }
}
