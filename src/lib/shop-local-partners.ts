import { randomUUID } from 'node:crypto';
import { toTrailSlug } from '@/lib/trail-slug';

type Queryable = {
  query: (sql: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
};

export type ShopLocalPartnerInput = {
  name: string;
  city: string;
  location: string;
  latitude: number;
  longitude: number;
  services?: string | null;
  hours?: string | null;
  phone?: string | null;
  contact_email?: string | null;
  website?: string | null;
  is_active?: boolean;
  created_by_user_id?: string | null;
};

export async function createShopLocalPartner(db: Queryable, shop: ShopLocalPartnerInput) {
  const slugBase = toTrailSlug(`${shop.name}-${shop.city}`).slice(0, 62) || 'bike-shop';
  const slug = `${slugBase}-shop-${randomUUID().slice(0, 12)}`;
  const result = await db.query(
    `
    INSERT INTO organizations (
      slug,
      name,
      organization_type,
      city,
      country,
      website_url,
      contact_email,
      contact_phone,
      is_verified,
      is_active,
      created_by_user_id,
      shop_location,
      shop_latitude,
      shop_longitude,
      shop_services,
      shop_hours
    )
    VALUES ($1, $2, 'bike_shop', $3, 'Nepal', $4, $5, $6, TRUE, $7, $8, $9, $10, $11, $12, $13)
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
      slug,
      shop.name,
      shop.city,
      shop.website || null,
      shop.contact_email || null,
      shop.phone || null,
      shop.is_active ?? true,
      shop.created_by_user_id || null,
      shop.location,
      shop.latitude,
      shop.longitude,
      shop.services || null,
      shop.hours || null,
    ]
  );
  return result.rows[0];
}
