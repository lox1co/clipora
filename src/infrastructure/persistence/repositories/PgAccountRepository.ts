import { TikTokAccount } from '../../../domain/entities/TikTokAccount.js';
import type { IAccountRepository } from '../../../domain/ports/repositories.js';
import type { Db } from '../Database.js';

interface Row {
  id: number;
  username: string;
  initialized: boolean;
  last_checked_at: Date | null;
  next_check_at: Date;
  failure_count: number;
  last_error: string | null;
}

const toEntity = (r: Row): TikTokAccount =>
  new TikTokAccount({
    id: r.id,
    username: r.username,
    initialized: r.initialized,
    lastCheckedAt: r.last_checked_at,
    nextCheckAt: r.next_check_at,
    failureCount: r.failure_count,
    lastError: r.last_error,
  });

export class PgAccountRepository implements IAccountRepository {
  constructor(private readonly db: Db) {}

  async findByUsername(username: string): Promise<TikTokAccount | null> {
    const { rows } = await this.db.query<Row>('SELECT * FROM tiktok_accounts WHERE username = $1', [username]);
    return rows[0] ? toEntity(rows[0]) : null;
  }

  async findById(id: number): Promise<TikTokAccount | null> {
    const { rows } = await this.db.query<Row>('SELECT * FROM tiktok_accounts WHERE id = $1', [id]);
    return rows[0] ? toEntity(rows[0]) : null;
  }

  async upsert(username: string): Promise<TikTokAccount> {
    const { rows } = await this.db.query<Row>(
      `INSERT INTO tiktok_accounts (username) VALUES ($1)
       ON CONFLICT (username) DO UPDATE SET username = EXCLUDED.username
       RETURNING *`,
      [username],
    );
    return toEntity(rows[0]!);
  }

  async listDue(now: Date, limit: number): Promise<TikTokAccount[]> {
    const { rows } = await this.db.query<Row>(
      `SELECT a.* FROM tiktok_accounts a
       WHERE a.next_check_at <= $1
         AND EXISTS (SELECT 1 FROM subscriptions s WHERE s.account_id = a.id AND NOT s.paused)
       ORDER BY a.next_check_at ASC
       LIMIT $2`,
      [now, limit],
    );
    return rows.map(toEntity);
  }

  async markInitialized(id: number): Promise<void> {
    await this.db.query('UPDATE tiktok_accounts SET initialized = TRUE WHERE id = $1', [id]);
  }

  async recordSuccess(id: number, checkedAt: Date, nextCheckAt: Date): Promise<void> {
    await this.db.query(
      `UPDATE tiktok_accounts
       SET last_checked_at = $2, next_check_at = $3, failure_count = 0, last_error = NULL
       WHERE id = $1`,
      [id, checkedAt, nextCheckAt],
    );
  }

  async recordFailure(id: number, error: string, nextCheckAt: Date): Promise<void> {
    await this.db.query(
      `UPDATE tiktok_accounts
       SET failure_count = failure_count + 1, last_error = $2, next_check_at = $3, last_checked_at = NOW()
       WHERE id = $1`,
      [id, error, nextCheckAt],
    );
  }

  async makeAllDueNow(): Promise<void> {
    await this.db.query('UPDATE tiktok_accounts SET next_check_at = NOW()');
  }

  async deleteOrphans(): Promise<number> {
    const { rowCount } = await this.db.query(
      'DELETE FROM tiktok_accounts a WHERE NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.account_id = a.id)',
    );
    return rowCount ?? 0;
  }

  async count(): Promise<number> {
    const { rows } = await this.db.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM tiktok_accounts');
    return rows[0]?.n ?? 0;
  }
}
