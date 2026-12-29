// Encrypted PostgreSQL backups. No database connection is made in decrypt mode.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { pipeline } = require('node:stream/promises');

const MAGIC = Buffer.from('LXBACK01');
const HEADER_SIZE = MAGIC.length + 16 + 12;
const TAG_SIZE = 16;

function keyFor(salt) {
  const passphrase = process.env.BACKUP_PASSPHRASE;
  if (!passphrase || passphrase.length < 16) {
    throw new Error('Set BACKUP_PASSPHRASE to at least 16 characters.');
  }
  return crypto.scryptSync(passphrase, salt, 32);
}

function postgresEnvironment() {
  const raw = process.env.BACKUP_DATABASE_URL;
  if (!raw) throw new Error('Set BACKUP_DATABASE_URL to the direct PostgreSQL URL.');
  const url = new URL(raw);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.pathname.slice(1)) {
    throw new Error('Invalid PostgreSQL URL.');
  }
  const allowed = new Set(['sslmode', 'channel_binding']);
  for (const key of url.searchParams.keys()) {
    if (!allowed.has(key)) throw new Error('Unsupported connection option in backup URL.');
  }
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !key.startsWith('PG') && key !== 'BACKUP_PASSPHRASE' && key !== 'BACKUP_DATABASE_URL'
  ));
  return {
    ...env,
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    PGSSLMODE: url.searchParams.get('sslmode') || 'require',
    ...(url.searchParams.has('channel_binding') ? { PGCHANNELBINDING: url.searchParams.get('channel_binding') } : {}),
  };
}

async function backup(temporary) {
  const env = postgresEnvironment();
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFor(salt), iv);
  const handle = await fsp.open(temporary, 'wx', 0o600);
  try {
    await handle.writeFile(Buffer.concat([MAGIC, salt, iv]));
  } finally {
    await handle.close();
  }
  const child = spawn('pg_dump', ['--format=custom', '--no-owner', '--no-acl'], {
    env, stdio: ['ignore', 'pipe', 'pipe'],
  });
  // Do not print pg_dump stderr, which can contain connection details.
  child.stderr.resume();
  const exit = new Promise((resolve, reject) => {
    child.once('error', () => reject(new Error('Could not start pg_dump.')));
    child.once('close', (code) => code === 0 ? resolve() : reject(new Error('pg_dump failed.')));
  });
  try {
    await Promise.all([
      pipeline(child.stdout, cipher, fs.createWriteStream(temporary, { flags: 'a', mode: 0o600 })),
      exit,
    ]);
  } catch (error) {
    child.kill();
    throw error;
  }
  await fsp.appendFile(temporary, cipher.getAuthTag());
}

async function decrypt(input, temporary) {
  const handle = await fsp.open(input, 'r');
  let header, tag, size;
  try {
    size = (await handle.stat()).size;
    if (size < HEADER_SIZE + TAG_SIZE) throw new Error('Invalid backup file.');
    header = Buffer.alloc(HEADER_SIZE);
    tag = Buffer.alloc(TAG_SIZE);
    await handle.read(header, 0, HEADER_SIZE, 0);
    await handle.read(tag, 0, TAG_SIZE, size - TAG_SIZE);
  } finally {
    await handle.close();
  }
  if (!header.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('Invalid backup file.');
  const salt = header.subarray(MAGIC.length, MAGIC.length + 16);
  const iv = header.subarray(MAGIC.length + 16);
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyFor(salt), iv);
  decipher.setAuthTag(tag);
  await pipeline(
    fs.createReadStream(input, { start: HEADER_SIZE, end: size - TAG_SIZE - 1 }),
    decipher,
    fs.createWriteStream(temporary, { flags: 'wx', mode: 0o600 })
  );
}

async function main() {
  const [mode, first, second] = process.argv.slice(2);
  if (!((mode === 'backup' && first && !second) || (mode === 'decrypt' && first && second))) {
    throw new Error('Usage: database-backup.js backup OUTPUT.lxbackup | decrypt INPUT.lxbackup OUTPUT.dump');
  }
  const output = mode === 'backup' ? first : second;
  const temporary = output + '.' + crypto.randomBytes(12).toString('hex') + '.tmp';
  try {
    if (mode === 'backup') await backup(temporary);
    else await decrypt(first, temporary);
    // Publish only after successful authentication, without overwriting a file.
    await fsp.link(temporary, output);
    console.log(mode === 'backup' ? 'Encrypted backup created.' : 'Authenticated dump created.');
  } finally {
    await fsp.rm(temporary, { force: true });
  }
}

main().catch(() => {
  console.error('Backup operation failed. Check arguments, passphrase, connection settings and pg_dump availability.');
  process.exitCode = 1;
});
