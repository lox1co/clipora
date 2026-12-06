import type { ILogger } from '../../domain/ports/ILogger.js';
import type { Db } from './Database.js';
import type { Migration } from './migrations.js';

const LOCK_KEY = 727_001; // advisory lock para evitar carreras si hay varias réplicas

/** Aplica migraciones pendientes dentro de transacciones. */
export class Migrator {
  constructor(
    private readonly db: Db,
    private readonly migrations: readonly Migration[],
    private readonly logger: ILogger,
  ) {}

  async migrate(): Promise<void> {
    const client = await this.db.connect();
    try {
      await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
      await client.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          id INTEGER PRIMARY KEY,
          name TEXT NOT NULL,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`);
      const { rows } = await client.query<{ id: number }>('SELECT id FROM schema_migrations');
      const applied = new Set(rows.map((r) => r.id));

      for (const m of [...this.migrations].sort((a, b) => a.id - b.id)) {
        if (applied.has(m.id)) continue;
        this.logger.info('Applying migration', { id: m.id, name: m.name });
        await client.query('BEGIN');
        try {
          await client.query(m.sql);
          await client.query('INSERT INTO schema_migrations (id, name) VALUES ($1, $2)', [m.id, m.name]);
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        }
      }
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => undefined);
      client.release();
    }
  }
}
