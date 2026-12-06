export interface Migration {
  id: number;
  name: string;
  sql: string;
}

/** Migraciones versionadas. Nunca edites una ya publicada: añade una nueva. */
export const MIGRATIONS: readonly Migration[] = [
  {
    id: 1,
    name: 'initial_schema',
    sql: `
      CREATE TABLE tiktok_accounts (
        id              SERIAL PRIMARY KEY,
        username        TEXT NOT NULL UNIQUE,
        initialized     BOOLEAN NOT NULL DEFAULT FALSE,
        last_checked_at TIMESTAMPTZ,
        next_check_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        failure_count   INTEGER NOT NULL DEFAULT 0,
        last_error      TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE subscriptions (
        id         SERIAL PRIMARY KEY,
        chat_id    BIGINT NOT NULL,
        account_id INTEGER NOT NULL REFERENCES tiktok_accounts(id) ON DELETE CASCADE,
        paused     BOOLEAN NOT NULL DEFAULT FALSE,
        created_by BIGINT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (chat_id, account_id)
      );
      CREATE INDEX subscriptions_account_idx ON subscriptions (account_id) WHERE NOT paused;

      CREATE TABLE sent_posts (
        account_id INTEGER NOT NULL REFERENCES tiktok_accounts(id) ON DELETE CASCADE,
        post_id    TEXT NOT NULL,
        sent_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (account_id, post_id)
      );
      CREATE INDEX sent_posts_recent_idx ON sent_posts (account_id, sent_at DESC);
    `,
  },
];
