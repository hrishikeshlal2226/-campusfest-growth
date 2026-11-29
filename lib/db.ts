/**
 * Universal async database adapter.
 * - DATABASE_URL or POSTGRES_URL = postgres://... → Neon / Postgres
 * - DATABASE_URL = file path or unset → SQLite via better-sqlite3 (local dev)
 */
import path from 'path';
import fs from 'fs';

export type Row = Record<string, unknown>;

function getDbUrl(): string | undefined {
  return process.env.POSTGRES_URL || process.env.DATABASE_URL;
}

function isPostgresUrl(url: string | undefined): boolean {
  return !!url && (url.startsWith('postgres://') || url.startsWith('postgresql://'));
}

// ---- Postgres ----

let _pgPool: import('pg').Pool | null = null;

function getPgPool(): import('pg').Pool {
  if (_pgPool) return _pgPool;
  const dbUrl = getDbUrl();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pool } = require('pg') as typeof import('pg');
  _pgPool = new Pool({
    connectionString: dbUrl,
    max: 1,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
    ssl: dbUrl?.includes('localhost') ? false : { rejectUnauthorized: false },
  });
  return _pgPool;
}

/** Replace ? placeholders with $1, $2, … for Postgres */
function toPositional(sql: string): string {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

// ---- SQLite ----

const SQLITE_PATH = path.join(process.cwd(), 'data', 'growth.db');
let _sqliteDb: import('better-sqlite3').Database | null = null;

function getSqliteDb(): import('better-sqlite3').Database {
  if (_sqliteDb) return _sqliteDb;
  const dbPath = SQLITE_PATH;
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Database = require('better-sqlite3') as typeof import('better-sqlite3');
  _sqliteDb = new Database(dbPath);
  _sqliteDb.pragma('journal_mode = WAL');
  _sqliteDb.pragma('foreign_keys = ON');
  initSqliteSchema(_sqliteDb);
  return _sqliteDb;
}

function initSqliteSchema(db: import('better-sqlite3').Database) {
  const schemaPath = path.join(process.cwd(), 'scripts', 'schema.sql');
  if (fs.existsSync(schemaPath)) {
    db.exec(fs.readFileSync(schemaPath, 'utf-8'));
  }
}

// ---- Public async API ----

export async function dbQuery<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (isPostgresUrl(getDbUrl())) {
    const pool = getPgPool();
    const res = await pool.query(toPositional(sql), params);
    return res.rows as T[];
  }
  const db = getSqliteDb();
  return db.prepare(sql).all(...params) as T[];
}

export async function dbQueryOne<T = Row>(sql: string, params: unknown[] = []): Promise<T | null> {
  if (isPostgresUrl(getDbUrl())) {
    const pool = getPgPool();
    const res = await pool.query(toPositional(sql), params);
    return (res.rows[0] ?? null) as T | null;
  }
  const db = getSqliteDb();
  return (db.prepare(sql).get(...params) ?? null) as T | null;
}

export async function dbRun(sql: string, params: unknown[] = []): Promise<void> {
  if (isPostgresUrl(getDbUrl())) {
    const pool = getPgPool();
    await pool.query(toPositional(sql), params);
  } else {
    const db = getSqliteDb();
    db.prepare(sql).run(...params);
  }
}

/** Legacy sync getter — still used by seed script on SQLite only. Do not use in API routes. */
export function getDb(): import('better-sqlite3').Database {
  if (isPostgresUrl(getDbUrl())) {
    throw new Error('getDb() not available when using Postgres — use dbQuery/dbQueryOne/dbRun');
  }
  return getSqliteDb();
}

export function resetDb(): void {
  if (_sqliteDb) { _sqliteDb.close(); _sqliteDb = null; }
  if (fs.existsSync(/*turbopackIgnore: true*/ SQLITE_PATH)) fs.unlinkSync(SQLITE_PATH);
}
