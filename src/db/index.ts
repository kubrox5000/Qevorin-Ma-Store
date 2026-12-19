import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, PoolConfig } from 'pg';
import * as schema from './schema.ts';

const envFilePath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envFilePath)) {
  dotenv.config({ path: envFilePath, override: true });
}

declare global {
  var _postgresPool: Pool | undefined;
}

const isServerless = Boolean(
  process.env.NETLIFY ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.VERCEL
);

const rawDatabaseUrl = process.env.DATABASE_URL?.trim() || '';
const hasValidDatabaseUrl =
  Boolean(rawDatabaseUrl) &&
  !rawDatabaseUrl.includes('ep-your-project.region.aws.neon.tech');

export const isDatabaseConfigured = Boolean(
  hasValidDatabaseUrl ||
    (process.env.SQL_HOST?.trim() && process.env.SQL_DB_NAME?.trim())
);

let _databaseAvailable = isDatabaseConfigured;

export function isDatabaseAvailable(): boolean {
  return _databaseAvailable;
}

export function markDatabaseUnavailable(reason?: unknown): void {
  if (_databaseAvailable) {
    _databaseAvailable = false;
    console.warn(
      '[AI Studio] PostgreSQL unavailable — falling back to in-memory store seeded from data/store.json',
      reason instanceof Error ? reason.message : ''
    );
  }
}

function buildPoolConfig(): PoolConfig {
  const connectionString = process.env.DATABASE_URL?.trim();

  if (connectionString) {
    const disableSsl =
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1') ||
      connectionString.includes('sslmode=disable');

    return {
      connectionString,
      ssl: disableSsl ? false : { rejectUnauthorized: false },
      max: isServerless ? 3 : 10,
      idleTimeoutMillis: isServerless ? 10000 : 30000,
      connectionTimeoutMillis: 10000,
    };
  }

  return {
    host: process.env.SQL_HOST,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    max: isServerless ? 3 : 10,
    idleTimeoutMillis: isServerless ? 10000 : 30000,
    connectionTimeoutMillis: 10000,
  };
}

export const createPool = (): Pool | null => {
  if (!isDatabaseConfigured) {
    return null;
  }
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

function createMockDb(): NodePgDatabase<typeof schema> {
  const chainable = (): any => {
    const fn: any = async () => [];
    return new Proxy(fn, {
      get: (_target, prop) => {
        if (prop === 'then') return undefined;
        return () => chainable();
      },
    });
  };
  const noOp = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (d: any) => d?.data ?? {},
    update: async (d: any) => d?.data ?? {},
    delete: async () => ({}),
  };
  return new Proxy({} as NodePgDatabase<typeof schema>, {
    get: (_target, prop) => {
      if (prop === 'query') {
        return new Proxy({}, { get: () => noOp });
      }
      return () => chainable();
    },
  });
}

let db: NodePgDatabase<typeof schema>;
if (isDatabaseConfigured) {
  try {
    const pool = createPool();
    db = pool ? drizzle(pool, { schema }) : createMockDb();
  } catch (err) {
    markDatabaseUnavailable(err);
    db = createMockDb();
  }
} else {
  console.warn('[AI Studio] Database not configured — using in-memory store seeded from data/store.json');
  db = createMockDb();
}

export { db };
