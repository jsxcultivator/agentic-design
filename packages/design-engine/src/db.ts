import fs from 'node:fs';
import path from 'node:path';

export interface Db {
  readonly dialect: 'postgres' | 'pglite';
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

/** Schema migrations, applied in order and recorded in `schema_migrations`. Append only. */
const MIGRATIONS: string[] = [
  `create table if not exists projects (id text primary key, name text not null, description text, created_at timestamptz not null default now());
   create table if not exists api_keys (id text primary key, project_id text references projects(id) on delete cascade, name text not null, prefix text not null, hash text not null unique, role text not null default 'project', created_at timestamptz not null default now(), last_used_at timestamptz, revoked_at timestamptz);
   create table if not exists designs (id text primary key, project_id text not null references projects(id) on delete cascade, name text not null, kind text not null, type text not null, doc jsonb not null, version integer not null default 1, head_version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);
   create index if not exists designs_project_idx on designs (project_id, updated_at desc);
   create table if not exists design_versions (design_id text not null references designs(id) on delete cascade, version integer not null, doc jsonb not null, summary text, created_at timestamptz not null default now(), primary key (design_id, version));
   create table if not exists assets (id text primary key, project_id text not null references projects(id) on delete cascade, name text not null, kind text not null, mime text not null, size bigint not null, width integer, height integer, tags jsonb not null default '[]', storage_key text not null, source text not null, meta jsonb, created_at timestamptz not null default now());
   create index if not exists assets_project_idx on assets (project_id, created_at desc);
   create table if not exists tasks (id text primary key, project_id text not null references projects(id) on delete cascade, tool text not null, status text not null, progress real not null default 0, message text, input jsonb, result jsonb, error jsonb, design_id text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
   create index if not exists tasks_project_idx on tasks (project_id, created_at desc);
   create table if not exists design_systems (id text primary key, project_id text not null references projects(id) on delete cascade, name text not null, theme jsonb not null, source text, created_at timestamptz not null default now());
   create table if not exists settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
   create table if not exists usage_events (id text primary key, project_id text, api_key_id text, tool text not null, ok boolean not null, duration_ms integer not null, created_at timestamptz not null default now());
   create index if not exists usage_project_idx on usage_events (project_id, created_at desc);`,
];

async function migrate(db: Db) {
  await db.query('create table if not exists schema_migrations (version integer primary key, applied_at timestamptz not null default now())');
  const done = new Set((await db.query<{ version: number }>('select version from schema_migrations')).map((r) => Number(r.version)));
  for (let i = 0; i < MIGRATIONS.length; i++) {
    if (done.has(i + 1)) continue;
    for (const stmt of MIGRATIONS[i].split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) await db.query(stmt);
    await db.query('insert into schema_migrations (version) values ($1)', [i + 1]);
  }
}

export interface DbConfig { url?: string; dataDir?: string; memory?: boolean }

/**
 * PostgreSQL in production (DATABASE_URL). With no URL the same SQL runs on PGlite, an
 * embedded Postgres, so local development and tests need no database server.
 */
export async function createDb(cfg: DbConfig = {}): Promise<Db> {
  let db: Db;
  if (cfg.url) {
    const pg = await import('pg');
    const pool = new pg.default.Pool({ connectionString: cfg.url, max: Number(process.env.ADI_DB_POOL ?? 10) });
    db = { dialect: 'postgres', query: async (sql, params) => (await pool.query(sql, params as unknown[])).rows, close: () => pool.end() };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    let dir: string | undefined;
    if (!cfg.memory) { dir = path.resolve(cfg.dataDir ?? '.adi-data', 'pglite'); fs.mkdirSync(dir, { recursive: true }); }
    const lite = new PGlite(dir);
    // PGlite is single-connection: serialise queries.
    let chain: Promise<unknown> = Promise.resolve();
    db = {
      dialect: 'pglite',
      query: (sql, params) => { const run = chain.then(() => lite.query(sql, params as unknown[])).then((r) => r.rows as never[]); chain = run.catch(() => undefined); return run; },
      close: () => lite.close(),
    };
  }
  await migrate(db);
  return db;
}
