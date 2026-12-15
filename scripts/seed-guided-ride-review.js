require('dotenv').config({ path: '.env.local' });
const { Pool } = require('pg');

function createLocalPool() {
  const host = process.env.GUIDED_RIDE_REVIEW_TEST_DB_HOST || process.env.DB_HOST || 'localhost';
  if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
    throw new Error('Refusing to seed a non-local database. Set DB_HOST to localhost in .env.local.');
  }
  return new Pool({
    host,
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.GUIDED_RIDE_REVIEW_TEST_DB_NAME || process.env.DB_NAME || 'mtb_trail_finder',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
  });
}

async function seedGuidedRideReview() {
  const pool = createLocalPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const migration = await client.query(
      `SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'guided_ride_reviews'`
    );
    if (!migration.rowCount) {
      throw new Error('Guided ride review migration is missing. Apply migration 100 to the local test database first.');
    }

    const accounts = await client.query(
      `SELECT guide.id AS guide_id, guide.name AS guide_name,
              participant.id AS participant_id, participant.name AS participant_name,
              trail.id AS trail_id, trail.name AS trail_name
       FROM (SELECT * FROM users WHERE role = 'expert' AND is_verified_expert = TRUE
             AND COALESCE(is_hidden, FALSE) = FALSE ORDER BY created_at LIMIT 1) guide
       CROSS JOIN (SELECT * FROM users WHERE role = 'participant'
                   AND COALESCE(is_hidden, FALSE) = FALSE ORDER BY created_at LIMIT 1) participant
       CROSS JOIN (SELECT * FROM trails WHERE status = 'approved'
                   AND COALESCE(is_hidden, FALSE) = FALSE ORDER BY name LIMIT 1) trail`
    );
    const {
      guide_id: guideId, guide_name: guideName,
      participant_id: participantId, participant_name: participantName,
      trail_id: trailId, trail_name: trailName,
    } = accounts.rows[0] || {};
    if (!guideId || !participantId || !trailId) {
      throw new Error('Need one visible verified guide, participant, and approved trail in the local database.');
    }

    const fixtures = [
      { marker: '[LOCAL TEST SEED] completion action', status: 'confirmed', daysAgo: 200 },
      { marker: '[LOCAL TEST SEED] survey ready', status: 'completed', daysAgo: 2 },
      { marker: '[LOCAL TEST SEED] review submitted', status: 'completed', daysAgo: 4 },
    ];
    const seededIds = {};
    for (const fixture of fixtures) {
      const existing = await client.query(
        `SELECT id FROM guided_ride_requests WHERE notes = $1 LIMIT 1`,
        [fixture.marker]
      );
      let requestId = existing.rows[0]?.id;
      if (requestId) {
        await client.query(
          `UPDATE guided_ride_requests
           SET trail_id = $2, expert_user_id = $3, participant_user_id = $4,
               preferred_date = (NOW() AT TIME ZONE 'Asia/Kathmandu')::date - $5::integer,
               preferred_time = '08:00', group_size = 1, quoted_price_npr = 5000,
               commission_percent = 0.12, status = $6, updated_at = NOW()
           WHERE id = $1`,
          [requestId, trailId, guideId, participantId, fixture.daysAgo, fixture.status]
        );
      } else {
        const inserted = await client.query(
          `INSERT INTO guided_ride_requests (
             trail_id, expert_user_id, participant_user_id, preferred_date,
             preferred_time, group_size, notes, quoted_price_npr, commission_percent, status
           ) VALUES (
             $1, $2, $3, (NOW() AT TIME ZONE 'Asia/Kathmandu')::date - $4::integer,
             '08:00', 1, $5, 5000, 0.12, $6
           ) RETURNING id`,
          [trailId, guideId, participantId, fixture.daysAgo, fixture.marker, fixture.status]
        );
        requestId = inserted.rows[0].id;
      }
      seededIds[fixture.marker] = requestId;
    }

    await client.query(
      `INSERT INTO guided_ride_reviews (
         guided_ride_request_id, expert_user_id, reviewer_user_id, rating, comment, private_feedback
       ) VALUES ($1, $2, $3, 5,
         '[LOCAL TEST SEED] Friendly guide, clear route briefing, and a great ride.',
         '[LOCAL TEST SEED] Test private feedback for the admin payouts panel.')
       ON CONFLICT (guided_ride_request_id) DO UPDATE SET
         rating = EXCLUDED.rating, comment = EXCLUDED.comment,
         private_feedback = EXCLUDED.private_feedback, updated_at = NOW()`,
      [seededIds['[LOCAL TEST SEED] review submitted'], guideId, participantId]
    );

    await client.query('COMMIT');
    console.log('Seeded local guided ride survey scenarios:');
    console.table([
      { scenario: 'Guide marks ride complete', guided_ride_request_id: seededIds['[LOCAL TEST SEED] completion action'] },
      { scenario: 'Participant survey awaiting response', guided_ride_request_id: seededIds['[LOCAL TEST SEED] survey ready'] },
      { scenario: 'Submitted guide rating and private feedback', guided_ride_request_id: seededIds['[LOCAL TEST SEED] review submitted'] },
    ]);
    console.log(`Using local accounts: guide ${guideName || '(unnamed)'}, participant ${participantName || '(unnamed)'}, trail ${trailName}.`);
    console.log('Open /experts/me and /participants/me using the matching local guide and participant accounts.');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seedGuidedRideReview().catch((error) => {
  console.error('Guided ride review seed failed:', error.message || error);
  process.exitCode = 1;
});
