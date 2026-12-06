import pLimit, { type LimitFunction } from 'p-limit';
import type { ILogger } from '../../domain/ports/ILogger.js';

/**
 * Cola con concurrencia limitada para trabajos pesados (descargas).
 * Permite que el bot siga respondiendo mientras se procesan descargas.
 */
export class TaskQueue {
  private readonly limit: LimitFunction;

  constructor(concurrency: number, private readonly logger: ILogger) {
    this.limit = pLimit(concurrency);
  }

  /** Encola sin esperar el resultado. Los errores se registran. */
  enqueue(name: string, task: () => Promise<void>): void {
    void this.limit(task).catch((err: unknown) => this.logger.error('Background task failed', { task: name, error: String(err) }));
  }

  get pending(): number {
    return this.limit.pendingCount + this.limit.activeCount;
  }

  /** Espera a que terminen los trabajos en curso (para shutdown), con tope. */
  async drain(timeoutMs: number): Promise<void> {
    const start = Date.now();
    while (this.pending > 0 && Date.now() - start < timeoutMs) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
}
