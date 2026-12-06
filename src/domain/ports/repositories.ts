import type { Subscription } from '../entities/Subscription.js';
import type { TikTokAccount } from '../entities/TikTokAccount.js';

export interface IAccountRepository {
  findByUsername(username: string): Promise<TikTokAccount | null>;
  findById(id: number): Promise<TikTokAccount | null>;
  /** Crea la cuenta si no existe y la devuelve. */
  upsert(username: string): Promise<TikTokAccount>;
  /** Cuentas con al menos una suscripción activa cuyo próximo chequeo ya venció. */
  listDue(now: Date, limit: number): Promise<TikTokAccount[]>;
  markInitialized(id: number): Promise<void>;
  recordSuccess(id: number, checkedAt: Date, nextCheckAt: Date): Promise<void>;
  recordFailure(id: number, error: string, nextCheckAt: Date): Promise<void>;
  /** Fuerza que todas las cuentas se revisen ya. */
  makeAllDueNow(): Promise<void>;
  /** Elimina cuentas sin suscripciones. Devuelve cuántas borró. */
  deleteOrphans(): Promise<number>;
  count(): Promise<number>;
}

export interface ISubscriptionRepository {
  /** Devuelve true si se creó, false si ya existía. */
  add(chatId: number, accountId: number, createdBy: number | null): Promise<boolean>;
  remove(chatId: number, accountId: number): Promise<boolean>;
  setPaused(chatId: number, accountId: number, paused: boolean): Promise<boolean>;
  listByChat(chatId: number): Promise<Subscription[]>;
  listActiveChatIds(accountId: number): Promise<number[]>;
  /** Borra todas las suscripciones de un chat (p. ej. si el bot fue expulsado). */
  removeAllForChat(chatId: number): Promise<number>;
  count(): Promise<number>;
}

export interface ISentPostRepository {
  /** Devuelve los IDs que aún no se han enviado. */
  filterUnsent(accountId: number, postIds: readonly string[]): Promise<string[]>;
  markSent(accountId: number, postIds: readonly string[]): Promise<void>;
  /** Conserva solo los `keep` más recientes por cuenta. */
  prune(accountId: number, keep: number): Promise<void>;
}
