const fs = require('fs');
const path = require('path');
const { withPool } = require('./db-utils');

const migrationFilename = process.argv.slice(2).filter((argument) => argument !== '--')[0];
const migrationsDir = path.join(__dirname, '../database/migrations');

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

async function revertMigration() {
  if (!migrationFilename || path.basename(migrationFilename) !== migrationFilename || !migrationFilename.endsWith('.sql')) {
    fail('Usage: pnpm db:migrate:revert -- <migration-filename.sql>');
    return;
  }

  const migrationPath = path.join(migrationsDir, migrationFilename);
  const rollbackFilename = migrationFilename.replace(/\.sql$/, '.down.sql');
  const rollbackPath = path.join(migrationsDir, rollbackFilename);

  if (!fs.existsSync(migrationPath)) {
    fail(`Migration file not found: ${migrationFilename}`);
    return;
  }

  if (!fs.existsSync(rollbackPath)) {
    fail(`Rollback file not found: ${rollbackFilename}. Add an explicit down migration before reverting.`);
    return;
  }

  const rollbackSQL = fs.readFileSync(rollbackPath, 'utf8');

  await withPool(async (pool) => {
    const client = await pool.connect();
    try {
      const applied = await client.query(
        'SELECT filename FROM migrations ORDER BY id DESC LIMIT 1'
      );
      const latestApplied = applied.rows[0]?.filename;

      if (!latestApplied) {
        fail('No applied migrations were found.');
        return;
      }

      if (latestApplied !== migrationFilename) {
        fail(`Only the latest applied migration can be reverted. Latest: ${latestApplied}`);
        return;
      }

      await client.query('BEGIN');
      await client.query(rollbackSQL);
      const deleted = await client.query(
        'DELETE FROM migrations WHERE filename = $1',
        [migrationFilename]
      );

      if (deleted.rowCount !== 1) {
        throw new Error(`Could not remove migration record for ${migrationFilename}`);
      }

      await client.query('COMMIT');
      console.log(`✓ Reverted migration: ${migrationFilename}`);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  });
}

revertMigration().catch((error) => {
  console.error('Migration revert failed:', error);
  process.exitCode = 1;
});
