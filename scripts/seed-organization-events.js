require('dotenv').config({ path: '.env.local' });
const { Pool } = require('pg');

function createLocalTestPool() {
  // Deliberately use DB_* from .env.local and never DIRECT_DATABASE_URL, which
  // may point at production. The target must remain on the local machine.
  const host = process.env.ORGANIZATION_EVENTS_TEST_DB_HOST || process.env.DB_HOST || 'localhost';
  if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
    throw new Error('Refusing to seed a non-local database. Set DB_HOST to localhost in .env.local.');
  }

  return new Pool({
    host,
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.ORGANIZATION_EVENTS_TEST_DB_NAME || process.env.DB_NAME || 'mtb_trail_finder',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
  });
}

async function seedOrganizationEvents() {
  const pool = createLocalTestPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const migration = await client.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_name = 'events' AND column_name = 'organization_id'`
    );
    if (migration.rowCount === 0) {
      throw new Error('Organization event migration is missing. Run database migrations on the local test database first.');
    }

    const organizationResult = await client.query(
      `SELECT
         o.id AS organization_id,
         o.name AS organization_name,
         o.slug AS organization_slug,
         o.city,
         u.id AS host_user_id,
         u.name AS host_name,
         u.email AS host_email,
         t.id AS trail_id,
         t.name AS trail_name
       FROM organizations o
       JOIN organization_members om
         ON om.organization_id = o.id AND om.status = 'active'
       JOIN users u
         ON u.id = om.user_id AND u.role = 'expert' AND u.is_verified_expert = TRUE
       LEFT JOIN LATERAL (
         SELECT tr.id, tr.name
         FROM trail_organizations tor
         JOIN trails tr ON tr.id = tor.trail_id
         WHERE tor.organization_id = o.id
         ORDER BY tor.is_primary DESC, tr.name
         LIMIT 1
       ) t ON TRUE
       WHERE o.is_active = TRUE AND o.is_verified = TRUE
       ORDER BY CASE WHEN o.slug = 'wheeloflife' THEN 0 ELSE 1 END, o.name, u.name
       LIMIT 1`
    );

    const organization = organizationResult.rows[0];
    if (!organization) {
      throw new Error('No active verified organization with an active verified guide was found in the local database.');
    }

    const events = [
      {
        title: '[TEST] Beginner MTB social ride',
        description: 'Seeded example for checking an available, beginner-friendly organization event.',
        sport: 'mtb',
        expertise: 'beginner',
        difficulty: 'easy',
        days: 5,
        capacity: 12,
        joined: 4,
      },
      {
        title: '[TEST] Intermediate trail ride',
        description: 'Seeded example for checking a nearly full intermediate organization event.',
        sport: 'mtb',
        expertise: 'intermediate',
        difficulty: 'moderate',
        days: 12,
        capacity: 8,
        joined: 7,
      },
      {
        title: '[TEST] Community skills meetup',
        description: 'Seeded example for testing a non-ride event type and full-capacity display.',
        sport: 'training',
        expertise: 'beginner',
        difficulty: 'easy',
        days: 19,
        capacity: 10,
        joined: 10,
      },
    ];

    for (const event of events) {
      await client.query(
        `INSERT INTO events (
           title, description, trail_id, event_date, organizer_name, organizer_email,
           max_participants, current_participants, meeting_point, difficulty,
           required_expertise, sport_type, city, host_user_id, organization_id
         )
         SELECT $1::varchar, $2::text, $3::uuid, NOW() + ($4::integer * INTERVAL '1 day'), $5::varchar, $6::varchar,
                $7::integer, $8::integer, $9::varchar, $10::varchar, $11::varchar, $12::varchar, $13::varchar, $14::uuid, $15::uuid
         WHERE NOT EXISTS (
           SELECT 1 FROM events WHERE organization_id = $15::uuid AND title = $1::varchar
         )`,
        [
          event.title,
          event.description,
          organization.trail_id,
          event.days,
          organization.host_name,
          organization.host_email,
          event.capacity,
          event.joined,
          organization.trail_name || organization.city || 'Meet-up details shared after signup',
          event.difficulty,
          event.expertise,
          event.sport,
          organization.city || 'Kathmandu',
          organization.host_user_id,
          organization.organization_id,
        ]
      );

      const seededEvent = await client.query(
        'SELECT id FROM events WHERE organization_id = $1 AND title = $2 LIMIT 1',
        [organization.organization_id, event.title]
      );
      const eventId = seededEvent.rows[0]?.id;
      if (!eventId) throw new Error(`Could not find seeded event: ${event.title}`);

      for (let participantIndex = 0; participantIndex < event.joined; participantIndex += 1) {
        const guestNumber = participantIndex + 1;
        await client.query(
          `INSERT INTO event_participants (
             event_id, participant_name, participant_email, expertise_level
           )
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (event_id, participant_email) DO NOTHING`,
          [
            eventId,
            `Test Rider ${guestNumber}`,
            `seed-${eventId}-${guestNumber}@locoxperts.test`,
            event.expertise,
          ]
        );
      }

      await client.query(
        'UPDATE events SET current_participants = $2 WHERE id = $1',
        [eventId, event.joined]
      );
    }

    const seeded = await client.query(
      `SELECT title, event_date, sport_type, current_participants, max_participants
       FROM events
       WHERE organization_id = $1 AND title LIKE '[TEST] %'
       ORDER BY event_date`,
      [organization.organization_id]
    );

    await client.query('COMMIT');
    console.log(`Seeded organization events for ${organization.organization_name} (/organizations/${organization.organization_slug}).`);
    console.table(seeded.rows);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seedOrganizationEvents().catch((error) => {
  const details = error.errors?.map((item) => `${item.code || item.name}: ${item.message}`).join('; ');
  const summary = details || error.message || error.code || error.name;
  console.error('Organization event seed failed:', error.position ? `${summary} (SQL position ${error.position})` : summary);
  process.exitCode = 1;
});
