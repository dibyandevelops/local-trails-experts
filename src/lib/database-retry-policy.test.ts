import { describe, expect, it } from 'vitest';
import { isRetryableDatabaseError, isRetryableReadSql } from './database-retry-policy';

describe('database retry policy', () => {
  it('allows simple reads and excludes writes, locks and side effects', () => {
    expect(isRetryableReadSql(' SELECT name FROM trails WHERE id = $1 ')).toBe(true);
    for (const sql of [
      'UPDATE trails SET name = $1',
      'WITH x AS (DELETE FROM trails RETURNING *) SELECT * FROM x',
      'SELECT * FROM trails FOR UPDATE',
      'SELECT pg_advisory_xact_lock(1)',
      "SELECT nextval('sequence')",
      'SELECT 1; DELETE FROM trails',
    ]) expect(isRetryableReadSql(sql)).toBe(false);
  });

  it('retries transient failures without retrying exhausted limits', () => {
    expect(isRetryableDatabaseError({ code: '57P03' })).toBe(true);
    expect(isRetryableDatabaseError({ code: 'ECONNRESET' })).toBe(true);
    expect(isRetryableDatabaseError({ code: '53300', message: 'too many connections' })).toBe(false);
    expect(isRetryableDatabaseError({ code: 'ETIMEDOUT', message: 'quota exceeded' })).toBe(false);
    expect(isRetryableDatabaseError({ code: 'ENOTFOUND' })).toBe(false);
  });
});
