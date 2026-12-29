import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth || auth.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    if (
      !String(body.name || '').trim() ||
      !String(body.city || '').trim() ||
      !String(body.location || '').trim() ||
      !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180
    ) {
      return NextResponse.json({ error: 'Enter a shop name, city, address, and valid map coordinates.' }, { status: 400 });
    }

    const partnerResult = await pool.query(
      `
      UPDATE organizations
      SET
        name = $1,
        city = $2,
        shop_location = $3,
        shop_latitude = $4,
        shop_longitude = $5,
        shop_services = $6,
        shop_hours = $7,
        contact_phone = $8,
        website_url = $9,
        is_active = COALESCE($11, is_active),
        updated_at = NOW()
      WHERE id = $10 AND organization_type = 'bike_shop'
      RETURNING
        id,
        slug AS organization_slug,
        name,
        city,
        shop_location AS location,
        shop_latitude AS latitude,
        shop_longitude AS longitude,
        shop_services AS services,
        shop_hours AS hours,
        contact_phone AS phone,
        website_url AS website,
        is_active,
        created_at,
        updated_at
      `,
      [
        body.name,
        body.city,
        body.location,
        latitude,
        longitude,
        body.services || null,
        body.hours || null,
        body.phone || null,
        body.website || null,
        id,
        typeof body.is_active === 'boolean' ? body.is_active : null,
      ]
    );
    if (partnerResult.rows.length > 0) {
      return NextResponse.json({ store: partnerResult.rows[0] }, { status: 200 });
    }

    const result = await pool.query(
      `
      UPDATE stores
      SET
        name = $1,
        city = $2,
        location = $3,
        latitude = $4,
        longitude = $5,
        services = $6,
        hours = $7,
        phone = $8,
        website = $9,
        is_active = COALESCE($11, is_active),
        updated_at = NOW()
      WHERE id = $10
      RETURNING *
      `,
      [
        body.name,
        body.city,
        body.location,
        latitude,
        longitude,
        body.services || null,
        body.hours || null,
        body.phone || null,
        body.website || null,
        id,
        typeof body.is_active === 'boolean' ? body.is_active : null,
      ]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Store not found' }, { status: 404 });
    }

    return NextResponse.json({ store: result.rows[0] }, { status: 200 });
  } catch (error) {
    console.error('Error updating store:', error);
    return NextResponse.json({ error: 'Failed to update store' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth || auth.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { id } = await params;

    const partnerResult = await pool.query(
      `UPDATE organizations SET is_active = FALSE, updated_at = NOW() WHERE id = $1 AND organization_type = 'bike_shop' RETURNING id`,
      [id]
    );
    if (partnerResult.rows.length > 0) {
      return NextResponse.json({ success: true }, { status: 200 });
    }

    const result = await pool.query(`DELETE FROM stores WHERE id = $1 RETURNING id`, [id]);

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Store not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error('Error deleting store:', error);
    return NextResponse.json({ error: 'Failed to delete store' }, { status: 500 });
  }
}
