import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ requestId: string }> }
) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth || auth.role !== 'participant') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const account = await pool.query("SELECT id FROM users WHERE id = $1 AND role = 'participant' LIMIT 1", [auth.sub]);
    if (!account.rows.length) return NextResponse.json({ error: 'Participant account required.' }, { status: 403 });

    const { requestId } = await params;
    const result = await pool.query(
      `SELECT r.status, b.id AS booking_id, b.total_price_npr,
              p.id AS payment_id, p.status AS payment_status, p.proof_submitted_at,
              p.transaction_reference, p.review_note,
              settings.guided_ride_payment_qr_image_url AS qr_image_url,
              settings.guided_ride_payment_note AS payment_note
       FROM guided_ride_requests r
       LEFT JOIN bookings b ON b.guided_ride_request_id = r.id
       LEFT JOIN LATERAL (
         SELECT id, status, proof_submitted_at, transaction_reference, review_note
         FROM payments WHERE booking_id = b.id ORDER BY created_at DESC LIMIT 1
       ) p ON TRUE
       LEFT JOIN platform_subscription_settings settings ON settings.id = TRUE
       WHERE r.id = $1 AND r.participant_user_id = $2
       LIMIT 1`,
      [requestId, auth.sub]
    );
    const info = result.rows[0];
    if (!info) return NextResponse.json({ error: 'Guided ride request not found.' }, { status: 404 });
    if (info.status !== 'payment_pending' || !info.booking_id) {
      return NextResponse.json({ error: 'This guided ride is not awaiting payment.' }, { status: 409 });
    }
    if (info.payment_status === 'paid') {
      return NextResponse.json({ error: 'This payment has already been verified.' }, { status: 409 });
    }
    if (!info.qr_image_url) {
      return NextResponse.json({ error: 'LocoXperts payment QR is not configured yet. Please contact support.' }, { status: 503 });
    }

    return NextResponse.json({
      payment: {
        booking_id: info.booking_id,
        amount_npr: Number(info.total_price_npr || 0),
        payment_id: info.payment_id,
        payment_status: info.payment_status,
        proof_submitted_at: info.proof_submitted_at,
        transaction_reference: info.transaction_reference,
        review_note: info.review_note,
        qr_image_url: info.qr_image_url,
        payment_note: info.payment_note || 'Pay the exact amount to the LocoXperts QR. Your guide will verify the payment before the ride is confirmed.',
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Error fetching guided ride payment information:', error);
    return NextResponse.json({ error: 'Failed to load guided ride payment details.' }, { status: 500 });
  }
}
