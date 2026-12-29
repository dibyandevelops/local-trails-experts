'use client';

import { useQuery } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/services/constants/query-keys';
import type { OrganizationType } from '@/lib/organization-types';

export type OrganizationDetail = {
  id: string;
  slug: string;
  name: string;
  organization_type: OrganizationType | null;
  tagline: string | null;
  description: string | null;
  logo_url: string | null;
  website_url: string | null;
  instagram_url: string | null;
  facebook_url: string | null;
  whatsapp_url: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  city: string | null;
  country: string | null;
  is_verified: boolean;
  subscription_status?: 'inactive' | 'trialing' | 'active' | 'past_due' | 'cancelled' | null;
  subscription_plan?: 'free' | 'starter' | 'partner' | 'pro' | null;
  subscription_expires_at?: string | null;
  member_count?: number;
  trail_count?: number;
};

export type OrganizationTrailRelation = {
  trail_id: string;
  trail_slug: string | null;
  trail_name: string;
  trail_location: string | null;
  relation_type: 'built_by' | 'verified_by' | 'maintained_by';
  is_primary: boolean;
};

export type OrganizationGalleryItem = {
  id: string;
  image_url: string;
  caption: string | null;
  created_at: string;
};

export type OrganizationCampaign = {
  id: string;
  trail_id: string | null;
  title: string;
  description: string | null;
  target_amount_npr: string;
  raised_amount_npr: string;
  qr_image_url: string | null;
  payment_note: string | null;
  status: 'draft' | 'active' | 'looking_for_funds' | 'completed' | 'paused' | 'archived';
};

export type OrganizationMember = {
  id: string;
  role: 'org_owner' | 'org_admin' | 'org_editor';
  status: 'active' | 'invited' | 'disabled';
  created_at: string;
  user_id: string;
  user_name: string | null;
  user_city: string | null;
  user_role: 'admin' | 'expert' | 'participant';
};

export type OrganizationTrailUpdate = {
  id: string;
  trail_id: string;
  trail_slug: string | null;
  trail_name: string;
  update_type:
    | 'condition_update'
    | 'maintenance_done'
    | 'hazard_reported'
    | 'hazard_cleared'
    | 'route_changed'
    | 'metadata_updated';
  title: string;
  details: string | null;
  media_urls: string[] | null;
  created_at: string;
  actor_name: string | null;
};

export type OrganizationService = {
  id: string;
  category: string;
  title: string;
  description: string | null;
  price_npr: string | null;
  price_note: string | null;
  location: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  website_url: string | null;
  image_url: string | null;
};

export type OrganizationPromotion = {
  id: string;
  title: string;
  description: string | null;
  cta_label: string | null;
  cta_url: string | null;
  image_url: string | null;
  starts_at: string;
  ends_at: string | null;
};

export type OrganizationEvent = {
  id: string;
  title: string;
  event_date: string;
  organizer_name: string | null;
  host_name: string | null;
  trail_id: string | null;
  trail_slug: string | null;
  trail_name: string | null;
  meeting_point: string | null;
  city: string | null;
  sport_type: string | null;
  required_expertise: string;
  max_participants: number;
  current_participants: number;
  price_npr: string | number | null;
};

export type OrganizationDetailPayload = {
  organization: OrganizationDetail;
  trails: OrganizationTrailRelation[];
  galleryItems: OrganizationGalleryItem[];
  campaigns: OrganizationCampaign[];
  members: OrganizationMember[];
  updates: OrganizationTrailUpdate[];
  services: OrganizationService[];
  promotions: OrganizationPromotion[];
  events: OrganizationEvent[];
};

export class OrganizationDetailRequestError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'OrganizationDetailRequestError';
  }
}

async function fetchOrganizationDetail(slug: string): Promise<OrganizationDetailPayload> {
  const response = await fetch(`/api/organizations/${encodeURIComponent(slug)}?detail=true`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new OrganizationDetailRequestError(data?.error || 'Failed to load Local Partner', response.status);
  }
  return data;
}

export function useOrganizationDetail(slug: string) {
  return useQuery({
    queryKey: QUERY_KEYS.organizations.detail(slug),
    queryFn: () => fetchOrganizationDetail(slug),
    enabled: Boolean(slug),
  });
}
