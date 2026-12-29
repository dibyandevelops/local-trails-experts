export function isRetryableReadSql(sql: string) {
  const trimmed = sql.trim().toLowerCase();
  // Exclude CTEs, locking reads and known side-effecting functions.
  return /^(select|show)\b/.test(trimmed) &&
    !/;\s*\S/.test(trimmed) &&
    !/\bfor\s+(update|share|no\s+key\s+update|key\s+share)\b/.test(trimmed) &&
    !/\b(pg_(?:try_)?advisory\w*|nextval|setval|set_config)\s*\(/.test(trimmed);
}

export function isRetryableDatabaseError(error: unknown) {
  const err = error as { code?: unknown; message?: unknown } | null;
  const code = typeof err?.code === 'string' ? err.code : '';
  const message = typeof err?.message === 'string' ? err.message : '';
  if (['53300', '53400', '53100'].includes(code) ||
      /too many connections|quota|limit exceeded|connection timeout|timeout exceeded when trying to connect/i.test(message)) {
    return false;
  }
  return ['ECONNRESET', 'ETIMEDOUT', 'EPIPE', '57P01', '57P02', '57P03', '08006', '08003'].includes(code) ||
    /terminating connection|connection terminated unexpectedly|server closed the connection unexpectedly|socket hang up/i.test(message);
}
