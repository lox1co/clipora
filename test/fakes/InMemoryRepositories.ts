import type { Subscription } from '../../src/domain/entities/Subscription.js';
import { TikTokAccount, type TikTokAccountProps } from '../../src/domain/entities/TikTokAccount.js';
import type { IAccountRepository, ISentPostRepository, ISubscriptionRepository } from '../../src/domain/ports/repositories.js';

export class InMemoryAccountRepository implements IAccountRepository {
  rows: TikTokAccountProps[] = [];
  private seq = 1;
  constructor(private readonly subs?: InMemorySubscriptionRepository) {}

  async findByUsername(u: string) { const r = this.rows.find((x) => x.username === u); return r ? new TikTokAccount({ ...r }) : null; }
  async findById(id: number) { const r = this.rows.find((x) => x.id === id); return r ? new TikTokAccount({ ...r }) : null; }
  async upsert(username: string) {
    let r = this.rows.find((x) => x.username === username);
    if (!r) {
      r = { id: this.seq++, username, initialized: false, lastCheckedAt: null, nextCheckAt: new Date(0), failureCount: 0, lastError: null };
      this.rows.push(r);
    }
    return new TikTokAccount({ ...r });
  }
  async listDue(now: Date, limit: number) {
    return this.rows
      .filter((r) => r.nextCheckAt <= now && (!this.subs || this.subs.rows.some((s) => s.accountId === r.id && !s.paused)))
      .slice(0, limit)
      .map((r) => new TikTokAccount({ ...r }));
  }
  private get(id: number) { return this.rows.find((r) => r.id === id)!; }
  async markInitialized(id: number) { this.get(id).initialized = true; }
  async recordSuccess(id: number, at: Date, next: Date) { Object.assign(this.get(id), { lastCheckedAt: at, nextCheckAt: next, failureCount: 0, lastError: null }); }
  async recordFailure(id: number, error: string, next: Date) { const r = this.get(id); r.failureCount++; r.lastError = error; r.nextCheckAt = next; }
  async makeAllDueNow() { this.rows.forEach((r) => (r.nextCheckAt = new Date(0))); }
  async deleteOrphans() {
    const before = this.rows.length;
    if (this.subs) this.rows = this.rows.filter((r) => this.subs!.rows.some((s) => s.accountId === r.id));
    return before - this.rows.length;
  }
  async count() { return this.rows.length; }
}

export class InMemorySubscriptionRepository implements ISubscriptionRepository {
  rows: Subscription[] = [];
  private seq = 1;
  async add(chatId: number, accountId: number, createdBy: number | null) {
    if (this.rows.some((r) => r.chatId === chatId && r.accountId === accountId)) return false;
    this.rows.push({ id: this.seq++, chatId, accountId, username: '', paused: false, createdBy, createdAt: new Date() });
    return true;
  }
  async remove(chatId: number, accountId: number) {
    const before = this.rows.length;
    this.rows = this.rows.filter((r) => !(r.chatId === chatId && r.accountId === accountId));
    return this.rows.length < before;
  }
  async setPaused(chatId: number, accountId: number, paused: boolean) {
    const r = this.rows.find((x) => x.chatId === chatId && x.accountId === accountId);
    if (!r) return false;
    r.paused = paused;
    return true;
  }
  async listByChat(chatId: number) { return this.rows.filter((r) => r.chatId === chatId); }
  async listActiveChatIds(accountId: number) { return this.rows.filter((r) => r.accountId === accountId && !r.paused).map((r) => r.chatId); }
  async removeAllForChat(chatId: number) { const b = this.rows.length; this.rows = this.rows.filter((r) => r.chatId !== chatId); return b - this.rows.length; }
  async count() { return this.rows.length; }
}

export class InMemorySentPostRepository implements ISentPostRepository {
  sent = new Map<number, string[]>();
  async filterUnsent(accountId: number, ids: readonly string[]) { const s = this.sent.get(accountId) ?? []; return ids.filter((id) => !s.includes(id)); }
  async markSent(accountId: number, ids: readonly string[]) { const s = this.sent.get(accountId) ?? []; for (const id of ids) if (!s.includes(id)) s.push(id); this.sent.set(accountId, s); }
  async prune(accountId: number, keep: number) { const s = this.sent.get(accountId) ?? []; this.sent.set(accountId, s.slice(-keep)); }
}
