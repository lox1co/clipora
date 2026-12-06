import type { AccountInfo } from '../../domain/entities/AccountInfo.js';
import { AccountNotFoundError } from '../../domain/errors/AppError.js';
import type { IAccountInfoProvider } from '../../domain/ports/IAccountInfoProvider.js';
import type { ILogger } from '../../domain/ports/ILogger.js';
import type { TikTokUsername } from '../../domain/value-objects/TikTokUsername.js';

/** Prueba proveedores en orden; AccountNotFound corta la cadena. */
export class FallbackAccountInfoProvider implements IAccountInfoProvider {
  constructor(
    private readonly providers: readonly IAccountInfoProvider[],
    private readonly logger: ILogger,
  ) {}

  async getInfo(username: TikTokUsername): Promise<AccountInfo> {
    let lastError: unknown = null;
    for (const provider of this.providers) {
      try {
        return await provider.getInfo(username);
      } catch (err) {
        if (err instanceof AccountNotFoundError) throw err;
        lastError = err;
        this.logger.warn('Account info provider failed', { provider: provider.constructor.name, error: String(err) });
      }
    }
    throw lastError ?? new Error('No account info providers configured');
  }
}
