import pg from 'pg';

// BIGINT (chat_id de Telegram) → number. Los IDs de Telegram caben en 2^53.
pg.types.setTypeParser(20, (v) => Number(v));

export type Db = pg.Pool;

export function createPool(connectionString: string): Db {
  return new pg.Pool({ connectionString, max: 10, idleTimeoutMillis: 30_000 });
}
