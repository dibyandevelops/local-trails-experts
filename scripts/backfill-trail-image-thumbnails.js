const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const sharp = require('sharp');
const { Pool } = require('pg');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

function getDirectDatabaseUrl() {
  const raw = process.env.DIRECT_DATABASE_URL || process.env.direct_database_url;
  if (!raw) throw new Error('DIRECT_DATABASE_URL is missing from the environment.');
  const url = new URL(raw);
  if (url.hostname.includes('-pooler.')) url.hostname = url.hostname.replace('-pooler.', '.');
  if (url.hostname.includes('-pooler')) throw new Error('A direct Neon database endpoint is required.');
  return url.toString();
}

async function createThumbnail(imageUrl) {
  const source = String(imageUrl || '').trim();
  if (!source) return null;
  if (!/^data:image\/(?:png|jpe?g|webp);base64,/i.test(source)) return source;
  const base64 = source.slice(source.indexOf(',') + 1);
  const thumbnail = await sharp(Buffer.from(base64, 'base64'), { failOn: 'none' })
    .rotate()
    .resize({ width: 480, height: 300, fit: 'cover', withoutEnlargement: true })
    .webp({ quality: 65, effort: 3 })
    .toBuffer();
  return `data:image/webp;base64,${thumbnail.toString('base64')}`;
}

async function main() {
  const pool = new Pool({
    connectionString: getDirectDatabaseUrl(),
    ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 10000,
  });
  let updated = 0;
  let failed = 0;
  try {
    const result = await pool.query(
      `SELECT id, image_url, trail_images
       FROM trails
       WHERE trail_thumbnail_url IS NULL
         AND (NULLIF(image_url, '') IS NOT NULL OR cardinality(COALESCE(trail_images, '{}'::text[])) > 0)
       ORDER BY created_at, id`
    );
    for (const trail of result.rows) {
      const source = trail.image_url || trail.trail_images?.[0] || null;
      try {
        const thumbnail = await createThumbnail(source);
        if (!thumbnail) continue;
        const update = await pool.query(
          'UPDATE trails SET trail_thumbnail_url = $1 WHERE id = $2 AND trail_thumbnail_url IS NULL',
          [thumbnail, trail.id]
        );
        if (update.rowCount) updated += 1;
      } catch {
        failed += 1;
      }
    }
    console.log(`Trail thumbnail backfill complete: ${updated} updated, ${failed} failed, ${result.rowCount} checked.`);
    if (failed) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Trail thumbnail backfill failed:', error.message);
  process.exitCode = 1;
});
