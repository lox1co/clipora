import pLimit from 'p-limit';
import type { CheckNewPostsUseCase } from '../../application/use-cases/CheckNewPostsUseCase.js';
import type { ILogger } from '../../domain/ports/ILogger.js';
import type { IAccountRepository } from '../../domain/ports/repositories.js';

export interface SchedulerOptions {
  /** Cada cuánto se buscan cuentas "vencidas". */
  tickMs: number;
  concurrency: number;
  batchSize: number;
}

/**
 * Programa las revisiones. Cada cuenta guarda su `next_check_at`, así que el
 * número de cuentas es ilimitado: el trabajo se reparte en el tiempo y se
 * procesa por lotes con concurrencia limitada.
 */
export class WatcherScheduler {
  private timer: NodeJS.Timeout | null = null;
  private current: Promise<{ checked: number; notified: number }> | null = null;

  constructor(
    private readonly accounts: IAccountRepository,
    private readonly checkNewPosts: CheckNewPostsUseCase,
    private readonly logger: ILogger,
    private readonly options: SchedulerOptions,
  ) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), this.options.tickMs);
    void this.tick();
    this.logger.info('Watcher scheduler started', { ...this.options });
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.current?.catch(() => undefined);
  }

  /** Fuerza la revisión de todas las cuentas ahora mismo. */
  async runNow(): Promise<{ checked: number; notified: number }> {
    await this.current?.catch(() => undefined);
    await this.accounts.makeAllDueNow();
    return this.tick();
  }

  private tick(): Promise<{ checked: number; notified: number }> {
    if (this.current) return this.current; // evita solapamientos
    this.current = this.processDue().finally(() => {
      this.current = null;
    });
    return this.current;
  }

  private async processDue(): Promise<{ checked: number; notified: number }> {
    const limit = pLimit(this.options.concurrency);
    let checked = 0;
    let notified = 0;
    try {
      // Procesa lotes mientras sigan quedando cuentas vencidas.
      for (;;) {
        const due = await this.accounts.listDue(new Date(), this.options.batchSize);
        if (due.length === 0) break;
        const results = await Promise.all(due.map((a) => limit(() => this.checkNewPosts.execute(a))));
        checked += due.length;
        notified += results.reduce((s, n) => s + n, 0);
        if (due.length < this.options.batchSize || !this.timer) break;
      }
      if (checked > 0) this.logger.info('Watcher tick done', { checked, notified });
    } catch (err) {
      this.logger.error('Watcher tick failed', { error: String(err) });
    }
    return { checked, notified };
  }
}
