import type { IProfileScanner } from '../../domain/ports/IProfileScanner.js';
import type { IUrlResolver } from '../../domain/ports/IUrlResolver.js';
import type { IAccountRepository, ISentPostRepository, ISubscriptionRepository } from '../../domain/ports/repositories.js';
import { MediaUrl } from '../../domain/value-objects/MediaUrl.js';
import { TikTokUsername } from '../../domain/value-objects/TikTokUsername.js';

export interface SubscribeResult {
  username: string;
  created: boolean;
  baselinePosts: number;
}

/**
 * Suscribe un chat a una cuenta. Si la cuenta es nueva, registra los posts
 * actuales como "ya enviados" para no inundar el chat con contenido antiguo.
 */
export class SubscribeToAccountUseCase {
  constructor(
    private readonly accounts: IAccountRepository,
    private readonly subscriptions: ISubscriptionRepository,
    private readonly sentPosts: ISentPostRepository,
    private readonly scanner: IProfileScanner,
    private readonly resolver: IUrlResolver,
    private readonly scanDepth: number,
  ) {}

  async execute(input: { target: string; chatId: number; userId: number | null }): Promise<SubscribeResult> {
    const username = await this.parseUsername(input.target);
    // Valida que la cuenta exista antes de guardar nada (lanza AccountNotFoundError).
    const posts = await this.scanner.listLatestPosts(username, this.scanDepth);

    const account = await this.accounts.upsert(username.value);
    if (!account.initialized) {
      await this.sentPosts.markSent(account.id, posts.map((p) => p.id));
      await this.accounts.markInitialized(account.id);
    }
    const created = await this.subscriptions.add(input.chatId, account.id, input.userId);
    return { username: username.value, created, baselinePosts: posts.length };
  }

  private async parseUsername(target: string): Promise<TikTokUsername> {
    const direct = TikTokUsername.tryParse(target);
    if (direct) return direct;
    // Puede ser un enlace corto a un video: lo resolvemos y extraemos el @usuario.
    const resolved = await this.resolver.resolve(MediaUrl.parse(target));
    return TikTokUsername.parse(resolved.value);
  }
}
