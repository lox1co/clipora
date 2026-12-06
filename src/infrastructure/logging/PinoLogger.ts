import { pino, type Logger } from 'pino';
import type { ILogger } from '../../domain/ports/ILogger.js';

/** Adaptador de pino al puerto ILogger. */
export class PinoLogger implements ILogger {
  private constructor(private readonly logger: Logger) {}

  static create(level: string, pretty: boolean): PinoLogger {
    return new PinoLogger(
      pino({
        level,
        ...(pretty ? { transport: { target: 'pino-pretty', options: { colorize: true } } } : {}),
      }),
    );
  }

  debug(msg: string, meta?: Record<string, unknown>): void { this.logger.debug(meta ?? {}, msg); }
  info(msg: string, meta?: Record<string, unknown>): void { this.logger.info(meta ?? {}, msg); }
  warn(msg: string, meta?: Record<string, unknown>): void { this.logger.warn(meta ?? {}, msg); }
  error(msg: string, meta?: Record<string, unknown>): void { this.logger.error(meta ?? {}, msg); }

  child(bindings: Record<string, unknown>): ILogger {
    return new PinoLogger(this.logger.child(bindings));
  }
}
