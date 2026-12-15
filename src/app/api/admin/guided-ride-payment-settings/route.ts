import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { isAllowedImageUrl } from '@/lib/image-url';

const MAX_QR_IMAGE_LENGTH = 650_000;
const MAX_NOTE_LENGTH = 600;
const DEFAULT_PAYMENT_NOTE = 'Pay the exact amount to the LocoXperts QR, then submit your transaction reference and payment screenshot. Your guide will verify the payment before the ride is confirmed.';

async function requireCurrentAdmin(request: NextRequest) {
  const auth = getAuthFromRequest(request);
  if (!auth || auth.role !== 'admin') return null;
  const result = await pool.query("SELECT id FROM users WHERE id = $1 AND role = 'admin' LIMIT 1", [auth.sub]);
  return result.rows[0] ? auth : null;
}

async function readSettings() {
  const result = await pool.query(
    `SELECT s.guided_ride_payment_qr_image_url AS qr_image_url,
            s.guided_ride_payment_note AS payment_note,
            s.guided_ride_payment_updated_at AS updated_at,
            u.name AS updated_by_name, u.email AS updated_by_email
     FROM platform_subscription_settings s
     LEFT JOIN users u ON u.id = s.guided_ride_payment_updated_by_admin_id
     WHERE s.id = TRUE LIMIT 1`
  );
  const row = result.rows[0];
  return {
    qr_image_url: row?.qr_image_url || null,
    payment_note: row?.payment_note || DEFAULT_PAYMENT_NOTE,
    updated_at: row?.updated_at || null,
    updated_by_name: row?.updated_by_name || null,
    updated_by_email: row?.updated_by_email || null,
  };
}

export async function GET(request: NextRequest) {
  try {
    const admin = await requireCurrentAdmin(request);
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    return NextResponse.json({ settings: await readSettings() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Error loading guided ride payment settings:', error);
    return NextResponse.json({ error: 'Failed to load guided ride payment settings.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireCurrentAdmin(request);
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    const body = await request.json().catch(() => ({}));
    const qrImageUrl = typeof body?.qr_image_url === 'string' ? body.qr_image_url.trim() : null;
    const paymentNote = typeof body?.payment_note === 'string' ? body.payment_note.trim().slice(0, MAX_NOTE_LENGTH) : '';

    if (body?.qr_image_url != null && !qrImageUrl) {
      return NextResponse.json({ error: 'Upload a valid LocoXperts payment QR image.' }, { status: 400 });
    }
    if (qrImageUrl && !isAllowedImageUrl(qrImageUrl, MAX_QR_IMAGE_LENGTH)) {
      return NextResponse.json({ error: 'Payment QR must be a valid HTTPS image or supported uploaded image.' }, { status: 400 });
    }

    await pool.query(
      `INSERT INTO platform_subscription_settings (
         id, guided_ride_payment_qr_image_url, guided_ride_payment_note,
         guided_ride_payment_updated_at, guided_ride_payment_updated_by_admin_id
       ) VALUES (TRUE, $1, $2, NOW(), $3)
       ON CONFLICT (id) DO UPDATE SET
         guided_ride_payment_qr_image_url = EXCLUDED.guided_ride_payment_qr_image_url,
         guided_ride_payment_note = EXCLUDED.guided_ride_payment_note,
         guided_ride_payment_updated_at = NOW(),
         guided_ride_payment_updated_by_admin_id = EXCLUDED.guided_ride_payment_updated_by_admin_id`,
      [qrImageUrl, paymentNote || DEFAULT_PAYMENT_NOTE, admin.sub]
    );
    return NextResponse.json({ settings: await readSettings() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Error saving guided ride payment settings:', error);
    return NextResponse.json({ error: 'Failed to save guided ride payment settings.' }, { status: 500 });
  }
}
