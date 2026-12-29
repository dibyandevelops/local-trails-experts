import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { Store } from '@/types';
import { rateLimit } from '@/lib/rate-limit';
import { createShopLocalPartner } from '@/lib/shop-local-partners';

function toNumber(value: string | null) {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function GET(request: NextRequest) {
  const limited = await rateLimit(request, 'stores-list', 60, 60);
  if (limited) return limited;
  try {
    const auth = getAuthFromRequest(request);
    const searchParams = request.nextUrl.searchParams;
    const city = searchParams.get('city');
    const search = (searchParams.get('search') || '').trim();
    const lat = toNumber(searchParams.get('lat'));
    const lng = toNumber(searchParams.get('lng'));
    const radius = Math.max(1, Number(searchParams.get('radius') || '25')) || 25;
    const minLat = toNumber(searchParams.get('minLat'));
    const maxLat = toNumber(searchParams.get('maxLat'));
    const minLng = toNumber(searchParams.get('minLng'));
    const maxLng = toNumber(searchParams.get('maxLng'));

    const params: any[] = [];
    let paramIndex = 1;

    const includeInactive = searchParams.get('includeInactive') === 'true';
    let where = 'WHERE 1=1';
    if (!(includeInactive && auth?.role === 'admin')) {
      where += ` AND is_active = TRUE`;
    }
    if (city) {
      where += ` AND city = $${paramIndex}`;
      params.push(city);
      paramIndex++;
    }
    if (search) {
      where += ` AND (name ILIKE $${paramIndex} OR location ILIKE $${paramIndex} OR services ILIKE $${paramIndex})`;
      params.push(`%${search}%`);
      paramIndex++;
    }
    if (
      minLat !== null &&
      maxLat !== null &&
      minLng !== null &&
      maxLng !== null
    ) {
      where += ` AND latitude BETWEEN $${paramIndex} AND $${paramIndex + 1}`;
      where += ` AND longitude BETWEEN $${paramIndex + 2} AND $${paramIndex + 3}`;
      params.push(minLat, maxLat, minLng, maxLng);
      paramIndex += 4;
    }

    const distanceSelect =
      lat !== null && lng !== null
        ? `, (6371 * 2 * ASIN(SQRT(POWER(SIN(RADIANS(latitude - $${paramIndex}) / 2), 2) + COS(RADIANS($${paramIndex})) * COS(RADIANS(latitude)) * POWER(SIN(RADIANS(longitude - $${paramIndex +
            1}) / 2), 2)))) AS distance_km`
        : `, NULL::double precision AS distance_km`;

    if (lat !== null && lng !== null) {
      params.push(lat, lng);
      paramIndex += 2;
    }

    let query = `
      WITH shops AS (
        SELECT
          o.id,
          o.name,
          o.city,
          o.shop_location AS location,
          o.shop_latitude AS latitude,
          o.shop_longitude AS longitude,
          o.shop_services AS services,
          o.shop_hours AS hours,
          o.contact_phone AS phone,
          o.website_url AS website,
          o.is_active,
          o.created_at,
          o.updated_at,
          o.slug AS organization_slug
        FROM organizations o
        WHERE o.organization_type = 'bike_shop'
          AND o.shop_latitude IS NOT NULL
          AND o.shop_longitude IS NOT NULL

        UNION ALL

        SELECT
          s.id,
          s.name,
          s.city,
          s.location,
          s.latitude,
          s.longitude,
          s.services,
          s.hours,
          s.phone,
          s.website,
          s.is_active,
          s.created_at,
          s.updated_at,
          NULL::text AS organization_slug
        FROM stores s
        WHERE NOT EXISTS (
          SELECT 1 FROM organizations o WHERE o.source_store_id = s.id
        )
      )
      SELECT
        id, name, city, location, latitude, longitude,
        services, hours, phone, website, is_active, created_at, updated_at,
        organization_slug
        ${distanceSelect}
      FROM shops
      ${where}
    `;

    if (lat !== null && lng !== null) {
      query += ` ORDER BY distance_km ASC NULLS LAST`;
    } else {
      query += ` ORDER BY city ASC, name ASC`;
    }

    const result = await pool.query(query, params);
    const stores = result.rows as Store[];

    const hasBounds =
      minLat !== null && maxLat !== null && minLng !== null && maxLng !== null;
    const filtered =
      lat !== null && lng !== null && !hasBounds
        ? stores.filter((store) => store.distance_km == null || store.distance_km <= radius)
        : stores;

    return NextResponse.json({ stores: filtered }, { status: 200 });
  } catch (error) {
    console.error('Error fetching stores:', error);
    return NextResponse.json({ error: 'Failed to fetch stores' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth || auth.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = (await request.json()) as Partial<Store>;

    if (
      !body.name?.trim() ||
      !body.city?.trim() ||
      !body.location?.trim() ||
      typeof body.latitude !== 'number' || !Number.isFinite(body.latitude) ||
      typeof body.longitude !== 'number' || !Number.isFinite(body.longitude) ||
      body.latitude < -90 || body.latitude > 90 ||
      body.longitude < -180 || body.longitude > 180
    ) {
      return NextResponse.json(
        { error: 'Missing required fields: name, city, location, latitude, longitude' },
        { status: 400 }
      );
    }

    const store = await createShopLocalPartner(pool, {
      name: body.name.trim(),
      city: body.city.trim(),
      location: body.location.trim(),
      latitude: body.latitude,
      longitude: body.longitude,
      services: body.services || null,
      hours: body.hours || null,
      phone: body.phone || null,
      website: body.website || null,
      is_active: body.is_active ?? true,
      created_by_user_id: auth.sub,
    });

    return NextResponse.json({ store }, { status: 201 });
  } catch (error) {
    console.error('Error creating store:', error);
    return NextResponse.json({ error: 'Failed to create store' }, { status: 500 });
  }
}
