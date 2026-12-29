import { Pool } from 'pg';
import { getServerEnv } from '@/lib/env.server';
import { isRetryableDatabaseError, isRetryableReadSql } from '@/lib/database-retry-policy';

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Create a connection pool for PostgreSQL
const env = (key: keyof ReturnType<typeof getServerEnv>) => {
  const value = getServerEnv()[key];
  return typeof value === 'string' && value.trim().length > 0
    ? value
    : undefined;
};

const pool = new Pool({
  connectionString:
    env('DIRECT_DATABASE_URL') ||
    `postgresql://${env('DB_USER') || 'postgres'}:${env('DB_PASSWORD') || 'postgres'}@${env('DB_HOST') || 'localhost'}:${env('DB_PORT') || '5432'}/${env('DB_NAME') || 'mtb_trail_finder'}`,
  ssl:
    env('DB_SSL') === 'true' || env('DB_SSL') === '1'
      ? {
          rejectUnauthorized:
            env('DB_SSL_REJECT_UNAUTHORIZED') === 'false' ? false : true,
        }
      : env('DIRECT_DATABASE_URL')
      ? {
          rejectUnauthorized:
            env('DB_SSL_REJECT_UNAUTHORIZED') === 'false' ? false : true,
        }
      : undefined,
  max: 4,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000,
  keepAlive: true,
  allowExitOnIdle: true,
});

// Best-effort retry for read-only queries (safe to repeat) when the DB hiccups.
const originalQuery: any = pool.query.bind(pool);
(pool as any).query = async (...args: any[]) => {
  const firstArg = args[0];
  const sql =
    typeof firstArg === 'string'
      ? firstArg
      : typeof firstArg?.text === 'string'
        ? firstArg.text
        : '';

  // Avoid retries for writes to prevent duplicate side-effects.
  const shouldRetry = sql ? isRetryableReadSql(sql) : false;
  if (!shouldRetry) {
    return originalQuery(...args);
  }

  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await originalQuery(...args);
    } catch (error) {
      if (attempt === maxAttempts || !isRetryableDatabaseError(error)) {
        if (isRetryableDatabaseError(error) || ['53300', '53400', '53100'].includes((error as { code?: string })?.code || '') ||
            /quota|limit exceeded|connection timeout|timeout exceeded when trying to connect/i.test(String((error as Error)?.message))) {
          reportDatabasePressure(error);
        }
        throw error;
      }
      const base = 120 * attempt;
      const jitter = Math.floor(Math.random() * 80);
      await sleep(base + jitter);
    }
  }
};

let lastPressureReport = 0;
function reportDatabasePressure(error: unknown) {
  if (Date.now() - lastPressureReport < 60000) return;
  lastPressureReport = Date.now();
  const code = (error as { code?: unknown })?.code;
  console.warn('Database connection pressure', {
    code: typeof code === 'string' && /^[A-Z0-9_]{1,32}$/.test(code) ? code : 'unknown',
    total: pool.totalCount,
    idle: pool.idleCount,
    waiting: pool.waitingCount,
  });
}

pool.on('error', (err) => {
  reportDatabasePressure(err);
});

export default pool;
