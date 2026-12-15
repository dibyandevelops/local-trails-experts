import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ requestId: string }> }
) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth || auth.role !== 'participant') {
      return NextResponse.json({ error: 'Participant sign-in is required.' }, { status: 401 });
    }
    const account = await pool.query("SELECT id FROM users WHERE id = $1 AND role = 'participant' LIMIT 1", [auth.sub]);
    if (!account.rows.length) return NextResponse.json({ error: 'Participant account required.' }, { status: 403 });

    const { requestId } = await params;
    const ride = await pool.query(
      `SELECT expert_user_id FROM guided_ride_requests
       WHERE id = $1 AND participant_user_id = $2 AND status = 'completed' LIMIT 1`,
      [requestId, auth.sub]
    );
    if (!ride.rows.length) return NextResponse.json({ error: 'Feedback is available after your guide marks the ride complete.' }, { status: 409 });

    const body = await request.json();
    const rating = Number(body?.rating);
    const comment = typeof body?.comment === 'string' ? body.comment.trim() : '';
    const privateFeedback = typeof body?.private_feedback === 'string' ? body.private_feedback.trim() : '';
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: 'Choose a guide rating from 1 to 5.' }, { status: 400 });
    }
    if (comment.length > 2000 || privateFeedback.length > 2000) {
      return NextResponse.json({ error: 'Feedback must be 2,000 characters or fewer.' }, { status: 400 });
    }

    await pool.query(
      `INSERT INTO guided_ride_reviews
         (guided_ride_request_id, expert_user_id, reviewer_user_id, rating, comment, private_feedback)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (guided_ride_request_id) DO UPDATE SET
         rating = EXCLUDED.rating, comment = EXCLUDED.comment,
         private_feedback = EXCLUDED.private_feedback, updated_at = NOW()`,
      [requestId, ride.rows[0].expert_user_id, auth.sub, rating, comment || null, privateFeedback || null]
    );
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error('Error saving guided ride feedback:', error);
    return NextResponse.json({ error: 'Could not save ride feedback.' }, { status: 500 });
  }
}
