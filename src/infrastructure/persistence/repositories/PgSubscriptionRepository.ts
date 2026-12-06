import type { Subscription } from '../../../domain/entities/Subscription.js';
import type { ISubscriptionRepository } from '../../../domain/ports/repositories.js';
import type { Db } from '../Database.js';

interface Row {
  id: number;
  chat_id: number;
  account_id: number;
  username: string;
  paused: boolean;
  created_by: number | null;
  created_at: Date;
}

export class PgSubscriptionRepository implements ISubscriptionRepository {
  constructor(private readonly db: Db) {}

  async add(chatId: number, accountId: number, createdBy: number | null): Promise<boolean> {
    const { rowCount } = await this.db.query(
      `INSERT INTO subscriptions (chat_id, account_id, created_by) VALUES ($1, $2, $3)
       ON CONFLICT (chat_id, account_id) DO NOTHING`,
      [chatId, accountId, createdBy],
    );
    return (rowCount ?? 0) > 0;
  }

  async remove(chatId: number, accountId: number): Promise<boolean> {
    const { rowCount } = await this.db.query('DELETE FROM subscriptions WHERE chat_id = $1 AND account_id = $2', [
      chatId,
      accountId,
    ]);
    return (rowCount ?? 0) > 0;
  }

  async setPaused(chatId: number, accountId: number, paused: boolean): Promise<boolean> {
    const { rowCount } = await this.db.query(
      'UPDATE subscriptions SET paused = $3 WHERE chat_id = $1 AND account_id = $2',
      [chatId, accountId, paused],
    );
    return (rowCount ?? 0) > 0;
  }

  async listByChat(chatId: number): Promise<Subscription[]> {
    const { rows } = await this.db.query<Row>(
      `SELECT s.*, a.username FROM subscriptions s
       JOIN tiktok_accounts a ON a.id = s.account_id
       WHERE s.chat_id = $1 ORDER BY a.username`,
      [chatId],
    );
    return rows.map((r) => ({
      id: r.id,
      chatId: r.chat_id,
      accountId: r.account_id,
      username: r.username,
      paused: r.paused,
      createdBy: r.created_by,
      createdAt: r.created_at,
    }));
  }

  async listActiveChatIds(accountId: number): Promise<number[]> {
    const { rows } = await this.db.query<{ chat_id: number }>(
      'SELECT chat_id FROM subscriptions WHERE account_id = $1 AND NOT paused',
      [accountId],
    );
    return rows.map((r) => r.chat_id);
  }

  async removeAllForChat(chatId: number): Promise<number> {
    const { rowCount } = await this.db.query('DELETE FROM subscriptions WHERE chat_id = $1', [chatId]);
    return rowCount ?? 0;
  }

  async count(): Promise<number> {
    const { rows } = await this.db.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM subscriptions');
    return rows[0]?.n ?? 0;
  }
}
