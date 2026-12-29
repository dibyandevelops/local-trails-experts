import axios from 'axios';
import { apiClient } from '@/services/api/client';
import type { OrganizationType } from '@/lib/organization-types';

export type ExpertApplicationStatus = 'pending' | 'approved' | 'rejected';

export type ExpertApplication = {
  id: string;
  name: string;
  email: string;
  city: string | null;
  sports: string[] | null;
  is_verified_expert: boolean;
  credentials: string;
  verification_years_experience?: string | null;
  verification_certifications?: string | null;
  verification_guiding_history?: string | null;
  verification_safety_training?: string | null;
  verification_achievements?: string | null;
  verification_strava_url?: string | null;
  verification_links?: string | null;
  status: ExpertApplicationStatus;
  created_at: string;
  reviewed_at: string | null;
};

export type PendingTrail = {
  id: string;
  name: string;
  description?: string | null;
  sport_type: string;
  difficulty: string;
  location: string;
  distance_km?: number | null;
  elevation_gain_m?: number | null;
  estimated_time_hours?: number | null;
  image_url?: string | null;
  trail_images?: string[] | null;
  safety_labels?: string[] | null;
  route_data?: unknown | null;
  status: 'pending' | 'approved' | 'rejected';
  submitted_by_name: string | null;
  submitted_by_email: string | null;
  created_at: string;
  updated_at?: string;
};

export type TrailInterestRequest = {
  id: string;
  trail_id: string;
  trail_name: string;
  trail_location: string | null;
  trail_sport_type: string | null;
  requester_name: string | null;
  requester_email: string;
  preferred_date: string | null;
  assigned_expert_user_id: string | null;
  assigned_expert_name: string | null;
  assigned_expert_email: string | null;
  preferred_time: string | null;
  offered_price_npr: number | null;
  nearest_point: string | null;
  needs_paid_shuttle: boolean;
  description: string | null;
  created_at: string;
};

export type AdminRideProgram = {
  id: string;
  expert_user_id: string;
  organization_id: string | null;
  trail_id: string;
  title: string;
  program_type: 'guided_ride' | 'training' | 'skills_clinic' | 'tour';
  description: string | null;
  price_npr: number | null;
  max_group_size: number;
  duration_note: string | null;
  meeting_point_note: string | null;
  availability_weekdays: string[] | null;
  available_time_note: string | null;
  skill_level: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  expert_name: string | null;
  expert_email: string;
  organization_name: string | null;
  trail_name: string;
  trail_slug: string | null;
  trail_location: string | null;
  request_count: number;
  pending_request_count: number;
};

export type AdminRideProgramRequest = {
  id: string;
  program_id: string;
  expert_user_id: string;
  trail_id: string;
  requester_user_id: string | null;
  requester_name: string | null;
  requester_email: string;
  requester_phone: string | null;
  preferred_date: string;
  preferred_time: string | null;
  group_size: number;
  offered_price_npr: number | null;
  notes: string | null;
  expert_response_note: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'completed' | 'cancelled';
  created_at: string;
  updated_at: string;
  program_title: string;
  expert_name: string | null;
  expert_email: string;
  trail_name: string;
  trail_slug: string | null;
  trail_location: string | null;
};

export type AdminRideNoteCategory =
  | 'trail_guide'
  | 'expert_note'
  | 'ride_report'
  | 'safety'
  | 'trail_work'
  | 'ride_note';

export type AdminRideNote = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  content: string;
  cover_image_url: string | null;
  category: AdminRideNoteCategory;
  status: 'draft' | 'pending_review' | 'published' | 'rejected';
  trail_id: string | null;
  expert_user_id: string | null;
  organization_id: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  trail_name: string | null;
  trail_slug: string | null;
  expert_name: string | null;
  organization_name: string | null;
};

export type AdminRideNoteTrailOption = {
  id: string;
  name: string;
  slug: string | null;
  location: string | null;
};

export type AdminRideNoteExpertOption = {
  id: string;
  name: string | null;
  email: string;
  city: string | null;
};

export type AdminRideNoteInput = {
  id?: string;
  title: string;
  excerpt?: string;
  content: string;
  cover_image_url?: string;
  category: AdminRideNoteCategory;
  status: AdminRideNote['status'];
  trail_id?: string;
  expert_user_id?: string;
  organization_id?: string;
};

export type AdminUser = {
  id: string;
  name: string | null;
  email: string;
  role: 'expert' | 'participant' | 'admin';
  city: string | null;
  sports: string[] | null;
  is_verified_expert: boolean;
  is_hidden?: boolean | null;
  phone: string | null;
  verification_years_experience?: string | null;
  verification_certifications?: string | null;
  verification_guiding_history?: string | null;
  verification_safety_training?: string | null;
  verification_achievements?: string | null;
  verification_strava_url?: string | null;
  verification_links?: string | null;
  organizations?: Array<{
    id: string;
    name: string;
    slug: string;
    organization_type: OrganizationType | null;
  }>;
  created_at: string;
};

export type AdminExpertTrail = {
  id: string;
  slug: string | null;
  name: string;
  location: string | null;
  sport_type: string | null;
  difficulty: string | null;
  created_at: string;
  is_hidden: boolean;
  sort_order?: number | null;
};

export type AdminExpertTrailsResponse = {
  expert: Pick<AdminUser, 'id' | 'name' | 'email' | 'role'>;
  associated_trails: AdminExpertTrail[];
  available_trails: AdminExpertTrail[];
};

export type OrganizationOption = {
  id: string;
  slug: string;
  name: string;
  organization_type?: OrganizationType | null;
  tagline?: string | null;
  description?: string | null;
  logo_url?: string | null;
  website_url?: string | null;
  instagram_url?: string | null;
  facebook_url?: string | null;
  whatsapp_url?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  shop_location?: string | null;
  shop_latitude?: number | null;
  shop_longitude?: number | null;
  shop_services?: string | null;
  shop_hours?: string | null;
  city?: string | null;
  country?: string | null;
  is_verified: boolean;
  is_active: boolean;
  subscription_status?: 'inactive' | 'trialing' | 'active' | 'past_due' | 'cancelled';
  subscription_plan?: 'free' | 'starter' | 'partner' | 'pro';
  subscription_expires_at?: string | null;
  member_count?: number;
  trail_count?: number;
};

export type OrganizationMember = {
  id: string;
  organization_id: string;
  user_id: string;
  role: 'org_owner' | 'org_admin' | 'org_editor';
  status: 'active' | 'invited' | 'disabled';
  created_at: string;
  updated_at: string;
  user_name: string | null;
  user_email: string;
  user_role: 'admin' | 'expert' | 'participant';
  organization_name: string;
  organization_slug: string;
};

export type TrailOrganizationRelationType =
  | 'built_by'
  | 'verified_by'
  | 'maintained_by';

function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const apiError = error.response?.data as { error?: string } | undefined;
    return apiError?.error || fallback;
  }
  return fallback;
}

export async function fetchAdminExpertApplications(status: string) {
  try {
    const { data } = await apiClient.get<{ applications: ExpertApplication[] }>(
      '/api/admin/expert-applications',
      {
        params: status === 'all' ? undefined : { status },
      }
    );
    return data.applications || [];
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to load applications'));
  }
}

export async function updateAdminExpertApplicationStatus(
  id: string,
  status: ExpertApplicationStatus
) {
  try {
    const { data } = await apiClient.patch<{
      application?: { email?: string };
      tempPassword?: string | null;
    }>('/api/admin/expert-applications', { id, status });
    return data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to update application'));
  }
}

export async function sendAdminVerificationRequest(
  applicationId: string,
  message: string
) {
  try {
    const { data } = await apiClient.post<{ success?: boolean }>(
      '/api/admin/expert-applications/request-verification',
      { applicationId, message }
    );
    return data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to send email'));
  }
}

export async function fetchAdminPendingTrails() {
  try {
    const { data } = await apiClient.get<{ trails: PendingTrail[] }>(
      '/api/admin/trails',
      {
        params: { status: 'pending' },
      }
    );
    return data.trails || [];
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to fetch pending trails'));
  }
}

export async function moderateAdminTrail(
  id: string,
  status: 'approved' | 'rejected'
) {
  try {
    const { data } = await apiClient.patch<{ trail?: PendingTrail }>(
      '/api/admin/trails',
      { id, status }
    );
    return data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to update trail'));
  }
}

export async function fetchAdminTrailRequests() {
  try {
    const { data } = await apiClient.get<{ requests: TrailInterestRequest[] }>(
      '/api/admin/trail-requests'
    );
    return data.requests || [];
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to fetch trail requests'));
  }
}

export async function fetchAdminRidePrograms() {
  try {
    const { data } = await apiClient.get<{
      programs: AdminRideProgram[];
      requests: AdminRideProgramRequest[];
    }>('/api/admin/ride-programs');
    return {
      programs: data.programs || [],
      requests: data.requests || [],
    };
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to fetch ride programs'));
  }
}

export async function updateAdminRideProgramVisibility(programId: string, isActive: boolean) {
  try {
    const { data } = await apiClient.patch<{ program: Pick<AdminRideProgram, 'id' | 'is_active'> }>(
      '/api/admin/ride-programs',
      { id: programId, is_active: isActive }
    );
    return data.program;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to update ride program'));
  }
}

export async function fetchAdminRideNotes(page = 1, pageSize = 10) {
  try {
    const { data } = await apiClient.get<{
      notes: AdminRideNote[];
      trails: AdminRideNoteTrailOption[];
      experts: AdminRideNoteExpertOption[];
      organizations: OrganizationOption[];
      pagination: {
        page: number;
        pageSize: number;
        totalCount: number;
        totalPages: number;
        publishedCount: number;
        pendingReviewCount: number;
      };
    }>('/api/admin/ride-notes', { params: { page, pageSize } });
    return {
      notes: data.notes || [],
      trails: data.trails || [],
      experts: data.experts || [],
      organizations: data.organizations || [],
      pagination: data.pagination,
    };
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to fetch ride notes'));
  }
}

export async function createAdminRideNote(input: AdminRideNoteInput) {
  try {
    const { data } = await apiClient.post<{ note: AdminRideNote }>('/api/admin/ride-notes', input);
    return data.note;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to create ride note'));
  }
}

export async function updateAdminRideNote(input: AdminRideNoteInput & { id: string }) {
  try {
    const { data } = await apiClient.patch<{ note: AdminRideNote }>('/api/admin/ride-notes', input);
    return data.note;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to update ride note'));
  }
}

export async function setAdminRideNoteVisibility(
  id: string,
  status: 'draft' | 'published'
) {
  try {
    const { data } = await apiClient.patch<{ note: AdminRideNote }>('/api/admin/ride-notes', {
      id,
      action: 'set_visibility',
      status,
    });
    return data.note;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to update ride note visibility'));
  }
}

export async function deleteAdminRideNote(noteId: string) {
  try {
    const { data } = await apiClient.delete<{ note: Pick<AdminRideNote, 'id' | 'title'> }>(
      '/api/admin/ride-notes',
      { params: { id: noteId } }
    );
    return data.note;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to delete ride note'));
  }
}

export async function fetchAdminUsers(role: 'expert' | 'participant') {
  try {
    const { data } = await apiClient.get<{ users: AdminUser[] }>(
      '/api/admin/users',
      { params: { role } }
    );
    return data.users || [];
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to fetch users'));
  }
}

export async function startAdminAccountSwitch(
  targetUserId: string,
  mode: 'preview' | 'action',
  reason: string
) {
  try {
    const { data } = await apiClient.post<{
      success: boolean;
      target: { id: string; role: 'expert' | 'participant' };
    }>('/api/admin/account-switch/start', {
      targetUserId,
      mode,
      reason,
    });
    return data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to switch account'));
  }
}

export async function updateAdminUserPassword(
  userId: string,
  action: 'set_password' | 'send_reset_link',
  password?: string
) {
  try {
    const { data } = await apiClient.post<{ success: boolean; action: string; email?: string }>(
      '/api/admin/users/' + encodeURIComponent(userId) + '/password',
      { action, password }
    );
    return data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to update account password'));
  }
}

export type AdminAccountSwitchAudit = {
  id: string;
  admin_user_id: string;
  admin_name: string | null;
  admin_email: string | null;
  target_user_id: string;
  target_name: string | null;
  target_email: string | null;
  target_role: 'expert' | 'participant' | null;
  mode: 'preview' | 'action';
  reason: string;
  started_at: string;
  expires_at: string;
  ended_at: string | null;
  action_attempt_count: number;
  blocked_action_count: number;
};

export async function fetchAdminAccountSwitchAudit() {
  try {
    const { data } = await apiClient.get<{ sessions: AdminAccountSwitchAudit[] }>(
      '/api/admin/account-switch/audit'
    );
    return data.sessions || [];
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to load account switch audit'));
  }
}

export async function deleteAdminUser(userId: string) {
  try {
    const { data } = await apiClient.delete<{ success?: boolean }>(
      `/api/admin/users/${userId}`
    );
    return data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to delete user'));
  }
}

export async function updateAdminExpertVisibility(userId: string, isHidden: boolean) {
  try {
    const { data } = await apiClient.patch<{ user: Pick<AdminUser, 'id' | 'is_hidden'> }>(
      '/api/admin/users',
      { id: userId, is_hidden: isHidden }
    );
    return data.user;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to update expert visibility'));
  }
}

export async function fetchAdminExpertTrails(expertUserId: string) {
  try {
    const { data } = await apiClient.get<AdminExpertTrailsResponse>(
      `/api/admin/experts/${expertUserId}/trails`
    );
    return {
      expert: data.expert,
      associated_trails: data.associated_trails || [],
      available_trails: data.available_trails || [],
    };
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to fetch expert trails'));
  }
}

export async function updateAdminExpertTrails(expertUserId: string, trailIds: string[]) {
  try {
    const { data } = await apiClient.patch<{ associated_trails: AdminExpertTrail[] }>(
      `/api/admin/experts/${expertUserId}/trails`,
      { trail_ids: trailIds }
    );
    return data.associated_trails || [];
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to update expert trails'));
  }
}

export async function fetchAdminOrganizations() {
  try {
    const { data } = await apiClient.get<{ organizations: OrganizationOption[] }>(
      '/api/organizations'
    );
    return data.organizations || [];
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to fetch organizations'));
  }
}

export async function createAdminOrganization(input: {
  slug: string;
  name: string;
  organization_type?: OrganizationType | null;
  tagline?: string;
  description?: string;
  city?: string;
  country?: string;
  website_url?: string;
  contact_email?: string;
  contact_phone?: string;
  shop_location?: string | null;
  shop_latitude?: number | null;
  shop_longitude?: number | null;
  shop_services?: string | null;
  shop_hours?: string | null;
  whatsapp_url?: string;
  instagram_url?: string;
  facebook_url?: string;
  logo_url?: string;
  is_verified?: boolean;
  is_active?: boolean;
  subscription_status?: 'inactive' | 'trialing' | 'active' | 'past_due' | 'cancelled';
  subscription_plan?: 'free' | 'starter' | 'partner' | 'pro';
  subscription_expires_at?: string | null;
}) {
  try {
    const { data } = await apiClient.post<{ organization: OrganizationOption }>(
      '/api/organizations',
      input
    );
    return data.organization;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to create organization'));
  }
}

export async function updateAdminOrganization(
  idOrSlug: string,
  input: Partial<{
    slug: string;
    name: string;
    organization_type: OrganizationType | null;
    tagline: string;
    description: string;
    city: string;
    country: string;
    website_url: string;
    contact_email: string;
    contact_phone: string;
    shop_location: string | null;
    shop_latitude: number | null;
    shop_longitude: number | null;
    shop_services: string | null;
    shop_hours: string | null;
    whatsapp_url: string;
    instagram_url: string;
    facebook_url: string;
    logo_url: string;
    is_verified: boolean;
    is_active: boolean;
    subscription_status: 'inactive' | 'trialing' | 'active' | 'past_due' | 'cancelled';
    subscription_plan: 'free' | 'starter' | 'partner' | 'pro';
    subscription_expires_at: string | null;
  }>
) {
  try {
    const { data } = await apiClient.patch<{ organization: OrganizationOption }>(
      `/api/organizations/${idOrSlug}`,
      input
    );
    return data.organization;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to update organization'));
  }
}

export async function deleteAdminOrganization(idOrSlug: string) {
  try {
    const { data } = await apiClient.delete<{ organization: Pick<OrganizationOption, 'id' | 'name'> }>(
      `/api/organizations/${idOrSlug}`
    );
    return data.organization;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to delete organization'));
  }
}

export async function assignTrailOrganization(input: {
  trail_id: string;
  organization_id: string;
  relation_type: TrailOrganizationRelationType;
  is_primary?: boolean;
}) {
  try {
    const { data } = await apiClient.post<{ assignment?: unknown }>(
      '/api/admin/trail-organizations',
      input
    );
    return data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to assign organization'));
  }
}

export async function fetchAdminOrganizationMembers(organizationId: string) {
  try {
    const { data } = await apiClient.get<{ members: OrganizationMember[] }>(
      '/api/admin/organization-members',
      { params: { organization_id: organizationId } }
    );
    return data.members || [];
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to fetch organization members'));
  }
}

export async function upsertAdminOrganizationMember(input: {
  organization_id: string;
  user_id: string;
  role: 'org_owner' | 'org_admin' | 'org_editor';
  status?: 'active' | 'invited' | 'disabled';
}) {
  try {
    const { data } = await apiClient.post<{ member: OrganizationMember }>(
      '/api/admin/organization-members',
      input
    );
    return data.member;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to save organization member'));
  }
}

export async function updateAdminOrganizationMember(
  memberId: string,
  input: {
    role?: 'org_owner' | 'org_admin' | 'org_editor';
    status?: 'active' | 'invited' | 'disabled';
  }
) {
  try {
    const { data } = await apiClient.patch<{ member: OrganizationMember }>(
      `/api/admin/organization-members/${memberId}`,
      input
    );
    return data.member;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to update organization member'));
  }
}

export async function deleteAdminOrganizationMember(memberId: string) {
  try {
    const { data } = await apiClient.delete<{ success: boolean }>(
      `/api/admin/organization-members/${memberId}`
    );
    return data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to delete organization member'));
  }
}
