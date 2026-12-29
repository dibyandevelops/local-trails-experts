# Database reliability and recovery

## Application connections

The app uses `DIRECT_DATABASE_URL` from the deployment environment. Despite the
name, use Neon's pooled connection string for web traffic. The hostname contains
`-pooler`. Use a direct connection for migrations and backups. Check the
deployed setting in Vercel separately from local files.

Each application instance allows four connections. Read-only queries get at
most one retry for transient failures. Connection exhaustion and quota errors
are not retried. Pressure logs include pool counts and error codes, without
connection strings. Check Neon Monitoring and Billing for the actual quota
and usage trend. Pool limits cannot resolve an exhausted monthly allowance.

Public event counts are cached for up to five minutes. Public event and guide
lists refresh when the page is revisited or focused after becoming stale.
Booking and notification polling remains active for timely updates.

## Encrypted backups

Install PostgreSQL client tools with a `pg_dump` version compatible with the
server. Supply `BACKUP_DATABASE_URL` as a direct PostgreSQL URL and
`BACKUP_PASSPHRASE` as a strong, unique passphrase through a secure environment
or secret manager. Do not commit either value or put them in shell history.
The script does not load the app's environment files.

Run the following with a destination in a restricted directory.

    pnpm db:backup /secure/backups/locoxperts-YYYYMMDD.lxbackup

The script streams a custom-format dump into an AES-256-GCM encrypted file.
It refuses to overwrite an existing destination. Store an off-site copy in
access-controlled storage and keep the passphrase separately. Schedule this
command in a trusted environment and monitor failures. No schedule or remote
storage is provisioned by this change.

## Restore rehearsal

Use a separate, empty PostgreSQL database. Confirm the destination host and
database name before restoring. Provide the same backup passphrase securely.
Decrypt into a restricted temporary directory.

    pnpm db:backup:decrypt /secure/backups/locoxperts-YYYYMMDD.lxbackup /secure/tmp/locoxperts.dump
    pg_restore --list /secure/tmp/locoxperts.dump

Set the PostgreSQL connection environment variables for the isolated target
(`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGSSLMODE`). Then restore
into that empty database, replacing the example database name.

    pg_restore --exit-on-error --no-owner --no-acl --dbname=isolated_restore_db /secure/tmp/locoxperts.dump

Check representative trail, user, event and booking records and application
behavior against the isolated database. Extensions may need to be enabled by
the target administrator. Database roles and external image files are not
included in a single-database dump. Remove the plaintext dump securely after
the rehearsal according to your storage policy.

For an outage, check Neon status and usage first. If a provider migration is
needed, restore and validate a fresh backup on the destination, pause writes,
transfer any final changes, then switch the application connection and verify
reads and writes. Keep the old database available for rollback. A backup alone
does not provide automatic failover or preserve writes made after the dump.
