import type { Subscription } from '../../domain/entities/Subscription.js';
import { InvalidInputError } from '../../domain/errors/AppError.js';
import type { IAccountRepository, ISubscriptionRepository } from '../../domain/ports/repositories.js';
import { TikTokUsername } from '../../domain/value-objects/TikTokUsername.js';

/** Listar, quitar, pausar y reanudar suscripciones de un chat. */
export class ManageSubscriptionUseCase {
  constructor(
    private readonly accounts: IAccountRepository,
    private readonly subscriptions: ISubscriptionRepository,
  ) {}

  list(chatId: number): Promise<Subscription[]> {
    return this.subscriptions.listByChat(chatId);
  }

  async unsubscribe(chatId: number, target: string): Promise<string> {
    const accountId = await this.requireAccountId(target);
    const removed = await this.subscriptions.remove(chatId, accountId.id);
    if (!removed) throw new InvalidInputError(`ℹ️ Este chat no seguía a @${accountId.username}.`);
    await this.accounts.deleteOrphans();
    return accountId.username;
  }

  async setPaused(chatId: number, target: string, paused: boolean): Promise<string> {
    const account = await this.requireAccountId(target);
    const ok = await this.subscriptions.setPaused(chatId, account.id, paused);
    if (!ok) throw new InvalidInputError(`ℹ️ Este chat no sigue a @${account.username}.`);
    return account.username;
  }

  private async requireAccountId(target: string): Promise<{ id: number; username: string }> {
    const username = TikTokUsername.parse(target);
    const account = await this.accounts.findByUsername(username.value);
    if (!account) throw new InvalidInputError(`ℹ️ No hay ningún watcher para @${username.value}.`);
    return { id: account.id, username: account.username };
  }
}
