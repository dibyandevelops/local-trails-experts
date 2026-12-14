/**
 * Canonical participant count for event cards and details. Paid/registered
 * bookings are counted by spots; legacy guest registrations are added once
 * unless the same email already has an active booking.
 */
export function eventParticipantCountSql(eventAlias: 'e' = 'e') {
  return `(
    COALESCE((
      SELECT SUM(b.spots)::int
      FROM bookings b
      WHERE b.event_id = ${eventAlias}.id
        AND b.status <> 'cancelled'
    ), 0)
    + COALESCE((
      SELECT COUNT(DISTINCT LOWER(ep.participant_email))::int
      FROM event_participants ep
      WHERE ep.event_id = ${eventAlias}.id
        AND NOT EXISTS (
          SELECT 1
          FROM bookings b2
          JOIN users u2 ON u2.id = b2.user_id
          WHERE b2.event_id = ${eventAlias}.id
            AND b2.status <> 'cancelled'
            AND LOWER(u2.email) = LOWER(ep.participant_email)
        )
    ), 0)
  )`;
}
