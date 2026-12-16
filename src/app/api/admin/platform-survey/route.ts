import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';

async function requireCurrentAdmin(request: NextRequest) {
  const auth = getAuthFromRequest(request);
  if (!auth || auth.role !== 'admin') return null;
  const result = await pool.query("SELECT 1 FROM users WHERE id = $1 AND role = 'admin' LIMIT 1", [auth.sub]);
  return result.rows.length ? auth : null;
}

export async function GET(request: NextRequest) {
  try {
    if (!(await requireCurrentAdmin(request))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const [summary, responses] = await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS response_count,
                ROUND(AVG(satisfaction_rating)::numeric, 1) AS average_satisfaction,
                COUNT(*) FILTER (WHERE 'rider' = ANY(audience_roles))::int AS rider_count,
                COUNT(*) FILTER (WHERE 'guide' = ANY(audience_roles))::int AS guide_count,
                COUNT(*) FILTER (WHERE 'organization' = ANY(audience_roles))::int AS organization_count
         FROM platform_survey_responses`
      ),
      pool.query(
        `SELECT id, audience_roles, satisfaction_rating, desired_features, ride_intent,
                ride_types, guide_listing_intent, organization_listing_intent,
                other_feedback, created_at
         FROM platform_survey_responses
         ORDER BY created_at DESC
         LIMIT 100`
      ),
    ]);
    return NextResponse.json({ summary: summary.rows[0], responses: responses.rows });
  } catch (error) {
    console.error('Failed to load platform survey responses:', error);
    return NextResponse.json({ error: 'Unable to load survey responses.' }, { status: 500 });
  }
}
