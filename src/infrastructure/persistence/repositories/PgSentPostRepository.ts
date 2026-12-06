import type { ISentPostRepository } from '../../../domain/ports/repositories.js';
import type { Db } from '../Database.js';

export class PgSentPostRepository implements ISentPostRepository {
  constructor(private readonly db: Db) {}

  async filterUnsent(accountId: number, postIds: readonly string[]): Promise<string[]> {
    if (postIds.length === 0) return [];
    const { rows } = await this.db.query<{ post_id: string }>(
      'SELECT post_id FROM sent_posts WHERE account_id = $1 AND post_id = ANY($2::text[])',
      [accountId, postIds],
    );
    const sent = new Set(rows.map((r) => r.post_id));
    return postIds.filter((id) => !sent.has(id));
  }

  async markSent(accountId: number, postIds: readonly string[]): Promise<void> {
    if (postIds.length === 0) return;
    await this.db.query(
      `INSERT INTO sent_posts (account_id, post_id)
       SELECT $1, UNNEST($2::text[])
       ON CONFLICT DO NOTHING`,
      [accountId, postIds],
    );
  }

  async prune(accountId: number, keep: number): Promise<void> {
    await this.db.query(
      `DELETE FROM sent_posts WHERE account_id = $1 AND post_id NOT IN (
         SELECT post_id FROM sent_posts WHERE account_id = $1 ORDER BY sent_at DESC, post_id DESC LIMIT $2
       )`,
      [accountId, keep],
    );
  }
}
