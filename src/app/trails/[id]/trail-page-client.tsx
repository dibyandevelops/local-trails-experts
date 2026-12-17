'use client';

import * as React from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import * as Dialog from '@radix-ui/react-dialog';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as Toast from '@radix-ui/react-toast';
import { Trail, RouteData, User, SportType, TrailReview } from '@/types';
import {
  getSafetyLabelText,
  TRAIL_SAFETY_OPTIONS,
  type TrailSafetyLabel,
} from '@/lib/trail-safety';
import { useCurrentUser } from '@/hooks/use-current-user';
import { useAppFeedback } from '@/components/app-feedback-provider';
import { getSportLabel, TRAIL_SPORTS } from '@/services/constants/sports';
import { extractKomootEmbedUrl, getKomootNavigateUrl } from '@/lib/komoot';
import { getNavigatorDeepLink } from '@/lib/navigation-links';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/services/constants/query-keys';
import { fetchVerifiedExperts } from '@/services/events/events.service';
import { fetchTrailReviews, submitTrailReview } from '@/services/reviews/reviews.service';
import { fetchMyParticipantEvents } from '@/services/participants/participants.service';
import {
  deleteTrail,
  fetchTrailById,
  fetchTrailMapById,
  hideTrail,
  requestTrail,
  removeTrailRoute,
  updateTrail,
  uploadTrailRoute,
} from '@/services/trails/trails.service';
import {
  getMapLibreCompatibleMapStyle,
  getMapStyle,
  type MapStyleMode,
} from '@/lib/map-styles';
import { resizeImageToDataUrl } from '@/lib/image';
import DateText from '@/components/ui/date-text';
import { getTrailAttributionLabel } from '@/lib/trail-attribution';
import { cacheTrailsForOffline } from '@/lib/offline-trails';
import { normalizeYouTubeVideoUrl } from '@/lib/youtube-video';
import { normalizeTrailSuitability, TRAIL_SUITABILITY_OPTIONS } from '@/lib/trail-suitability';
import ThemedDropdown, { type ThemedDropdownItem } from '@/components/ui/themed-dropdown';
import AppDialog from '@/components/ui/app-dialog';
import { EXPERTS_BETA_ENABLED } from '@/lib/feature-flags';
import { getDifficultyLabel, normalizeDifficulty } from '@/services/constants/difficulty';
import { isShuttleEligibleSport } from '@/lib/shuttle';
import { normalizeTrailVerificationDate } from '@/lib/trail-content';
import GuidedRideRequestDialog from '@/components/feature-components/guided-rides/guided-ride-request-dialog';
import {
  getTrailUpdateTypeBadgeClass,
  trailUpdateTypeLabelByValue,
  type TrailUpdateType,
} from '@/lib/trail-updates';

const TRAILS_LAST_URL_KEY = 'trails_last_url';
const EXPERT_ASSOCIATED_TRAILS_QUERY_KEY = ['expert-associated-trails'];

type TrailPageClientProps = {
  trailId: string;
  initialTrail: Trail | null;
  rideNotes?: TrailRideNote[];
};

type GeoJSON = {
  type: string;
  geometry: {
    type: string;
    coordinates: number[][];
  };
} | null;

type ParticipantTrailRequest = {
  id: string;
  trail_id: string;
};
type ExpertTrailsResponse = {
  associated_trails?: Trail[];
};
type TrailOrganization = {
  id: string;
  relation_type: 'built_by' | 'verified_by' | 'maintained_by';
  is_primary: boolean;
  organization_slug: string;
  organization_name: string;
  organization_logo_url?: string | null;
  organization_website_url?: string | null;
  organization_is_verified?: boolean | null;
};
type TrailUpdateLog = {
  id: string;
  update_type: TrailUpdateType;
  title: string;
  details?: string | null;
  created_at: string;
  organization_name?: string | null;
  actor_name?: string | null;
};
type TrailRideNote = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  category: string;
  published_at: string | null;
  created_at: string;
  expert_name: string | null;
};
type TrailService = {
  id: string;
  service_type: 'shuttle' | 'lift' | 'support_vehicle';
  title: string;
  description: string | null;
  contact_phone: string | null;
  contact_whatsapp: string | null;
  contact_email: string | null;
  price_note: string | null;
  schedule_note: string | null;
  is_active: boolean;
  organization_name?: string | null;
};
const MapSection = dynamic(() => import('./trail-map-section'), {
  ssr: false,
  loading: () => (
    <div className="mb-6 flex h-[300px] w-full items-center justify-center rounded-xl border border-gray-200 bg-gray-100 shadow-sm sm:h-[460px] lg:h-[600px] dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white/90 px-4 py-3 text-sm font-semibold text-gray-700 shadow-sm dark:border-slate-700 dark:bg-slate-950/90 dark:text-slate-200">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-600" aria-hidden="true" />
        Loading trail map...
      </div>
    </div>
  ),
});
const EventForm = dynamic(() => import('@/components/feature-components/event-form/event-form'), {
  ssr: false,
  loading: () => (
    <div className="grid min-h-64 place-items-center rounded-xl border border-gray-200 bg-gray-50 p-6 text-sm font-semibold text-gray-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
      Loading event form...
    </div>
  ),
});
const TrailImageCarouselModal = dynamic(() => import('@/components/ui/trail-image-carousel-modal'), {
  ssr: false,
});
const TrailWeatherForecast = dynamic(() => import('./trail-weather-forecast'), {
  ssr: false,
});

type TrailContextSectionProps = {
  title: string;
  eyebrow?: string;
  count?: number;
  tone?: 'neutral' | 'amber' | 'emerald' | 'cyan' | 'rose';
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
};

function TrailContextSection({
  title,
  eyebrow,
  count,
  tone = 'neutral',
  defaultOpen = false,
  className = '',
  children,
}: TrailContextSectionProps) {
  const [open, setOpen] = React.useState(defaultOpen);
  const toneClasses = {
    neutral:
      'border-gray-200 bg-white/85 text-gray-900 dark:border-slate-800 dark:bg-slate-900/75 dark:text-white',
    amber:
      'border-amber-200 bg-amber-50/85 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-50',
    emerald:
      'border-emerald-200 bg-emerald-50/80 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-50',
    cyan:
      'border-cyan-200 bg-cyan-50/80 text-cyan-950 dark:border-cyan-900/60 dark:bg-cyan-950/30 dark:text-cyan-50',
    rose:
      'border-rose-200 bg-rose-50/85 text-rose-950 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-50',
  };

  return (
    <section className={`overflow-hidden rounded-2xl border backdrop-blur ${toneClasses[tone]} ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        aria-expanded={open}
      >
        <span className="min-w-0">
          {eyebrow && (
            <span className="block text-[11px] font-semibold uppercase tracking-[0.18em] opacity-70">
              {eyebrow}
            </span>
          )}
          <span className={`${eyebrow ? 'mt-1' : ''} block truncate text-sm font-semibold`}>
            {title}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {typeof count === 'number' && (
            <span className="rounded-full border border-current/20 bg-white/55 px-2 py-0.5 text-xs font-semibold dark:bg-slate-950/40">
              {count}
            </span>
          )}
          <svg
            viewBox="0 0 20 20"
            aria-hidden="true"
            className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`}
          >
            <path
              d="M5.2 7.4a1 1 0 0 1 1.4-.1L10 10.2l3.4-2.9a1 1 0 1 1 1.3 1.5l-4 3.4a1 1 0 0 1-1.3 0l-4-3.4a1 1 0 0 1-.2-1.4Z"
              fill="currentColor"
            />
          </svg>
        </span>
      </button>
      {open && <div className="border-t border-current/10 px-4 pb-4 pt-3">{children}</div>}
    </section>
  );
}

type TrailAlertsDropdownProps = {
  updates: TrailUpdateLog[];
};

function TrailAlertsDropdown({ updates }: TrailAlertsDropdownProps) {
  const count = updates.length;

  if (count === 0) return null;

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-sky-300 bg-white text-sky-800 hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-100 dark:hover:bg-sky-950/40"
          aria-label={`Trail alerts: ${count}`}
          title={`${count} trail alert${count === 1 ? '' : 's'}`}
        >
          <svg viewBox="0 0 20 20" className="h-5 w-5 fill-current" aria-hidden="true">
            <path d="M10 2a6 6 0 0 0-6 6v2.6l-1.2 2A1.6 1.6 0 0 0 4.2 15h11.6a1.6 1.6 0 0 0 1.4-2.4l-1.2-2V8a6 6 0 0 0-6-6Zm0 16a2.4 2.4 0 0 0 2.3-1.7H7.7A2.4 2.4 0 0 0 10 18Z" />
          </svg>
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full border border-white bg-sky-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white dark:border-slate-900">
            {count}
          </span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-sky-200 bg-white p-0 dark:border-sky-900/60 dark:bg-slate-950"
        >
          <div className="border-b border-sky-100 bg-sky-50/80 px-4 py-3 dark:border-sky-900/60 dark:bg-sky-950/30">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-700 dark:text-sky-300">
              Trail alerts
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-950 dark:text-slate-50">
              {count} update{count === 1 ? '' : 's'} from organizations
            </p>
          </div>
          <div className="max-h-[420px] space-y-2 overflow-y-auto p-3">
            {updates.map((update) => (
              <article
                key={`alert-dropdown-${update.id}`}
                className="rounded-xl border border-sky-200/80 bg-sky-50/45 p-3 dark:border-sky-900/60 dark:bg-sky-950/20"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getTrailUpdateTypeBadgeClass(update.update_type)}`}
                  >
                    {trailUpdateTypeLabelByValue[update.update_type]}
                  </span>
                  <span className="text-[11px] text-sky-800/75 dark:text-sky-100/75">
                    <DateText value={update.created_at} pattern="PPP" />
                  </span>
                </div>
                <h4 className="mt-2 text-sm font-semibold text-sky-950 dark:text-sky-50">
                  {update.title}
                </h4>
                {update.details && (
                  <p className="mt-1 line-clamp-4 text-xs leading-5 text-sky-900/85 dark:text-sky-100/85">
                    {update.details}
                  </p>
                )}
                <p className="mt-2 text-[11px] text-sky-800/70 dark:text-sky-100/70">
                  {update.organization_name || 'LocoXperts'} · {update.actor_name || 'System'}
                </p>
              </article>
            ))}
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

type TrailCampaignSummary = NonNullable<Trail['active_campaigns']>[number];

type CampaignSupportDropdownProps = {
  campaigns: TrailCampaignSummary[];
};

function CampaignSupportDropdown({ campaigns }: CampaignSupportDropdownProps) {
  const count = campaigns.length;

  if (count === 0) return null;

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-amber-300 bg-white text-amber-800 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-100 dark:hover:bg-amber-950/40"
          aria-label={`Campaign support: ${count}`}
          title={`${count} active campaign${count === 1 ? '' : 's'} for this trail`}
        >
          <svg viewBox="0 0 20 20" className="h-5 w-5 fill-current" aria-hidden="true">
            <path d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm.9 3.5v1.1c1.4.2 2.4 1 2.4 2.2h-1.9c0-.5-.4-.8-1.2-.8-.7 0-1.1.3-1.1.7 0 .5.5.7 1.6 1 1.8.5 2.8 1.1 2.8 2.6 0 1.3-1 2.2-2.6 2.4v1.1H9.3v-1.1c-1.7-.2-2.8-1.1-2.8-2.5h1.9c0 .7.6 1 1.5 1 .8 0 1.3-.3 1.3-.8s-.5-.8-1.7-1.1c-1.7-.5-2.6-1.1-2.6-2.5 0-1.2.9-2.1 2.4-2.3V5.5h1.6Z" />
          </svg>
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full border border-white bg-amber-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white dark:border-slate-900">
            {count}
          </span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-amber-200 bg-white p-0 dark:border-amber-900/60 dark:bg-slate-950"
        >
          <div className="border-b border-amber-100 bg-amber-50/80 px-4 py-3 dark:border-amber-900/60 dark:bg-amber-950/30">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
              Campaign support
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-950 dark:text-slate-50">
              {count} active campaign{count === 1 ? '' : 's'}
            </p>
          </div>
          <div className="max-h-[420px] space-y-2 overflow-y-auto p-3">
            {campaigns.map((campaign) => {
              const target = Number(campaign.target_amount_npr || 0);
              const raised = Number(campaign.raised_amount_npr || 0);
              const progress = target > 0 ? Math.min(100, Math.round((raised / target) * 100)) : 0;

              return (
                <article
                  key={`campaign-dropdown-${campaign.id}`}
                  className="rounded-xl border border-amber-200/80 bg-amber-50/45 p-3 dark:border-amber-900/60 dark:bg-amber-950/20"
                >
                  <h4 className="line-clamp-2 text-sm font-semibold text-amber-950 dark:text-amber-50">
                    {campaign.title}
                  </h4>
                  {campaign.description && (
                    <p className="mt-1 line-clamp-3 text-xs leading-5 text-amber-900/85 dark:text-amber-100/85">
                      {campaign.description}
                    </p>
                  )}
                  {target > 0 && (
                    <div className="mt-3">
                      <div className="h-2 overflow-hidden rounded-full bg-amber-100 dark:bg-amber-900/50">
                        <div
                          className="h-full rounded-full bg-amber-600"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] font-medium text-amber-900 dark:text-amber-100">
                        NPR {raised.toLocaleString()} / NPR {target.toLocaleString()} ({progress}%)
                      </p>
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <a
                      href={`/campaigns/${campaign.id}`}
                      className="inline-flex rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                    >
                      View campaign
                    </a>
                    {campaign.organization_slug && (
                      <a
                        href={`/organizations/${campaign.organization_slug}`}
                        className="text-xs font-semibold text-amber-800 hover:underline dark:text-amber-200"
                      >
                        {campaign.organization_name || 'Trail builder'}
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const TrailPageClient: React.FunctionComponent<TrailPageClientProps> = ({
  trailId,
  initialTrail,
  rideNotes = [],
}) => {
  const { confirm } = useAppFeedback();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const autoRequestHandledRef = useRef(false);
  const { data: currentUser, isLoading: loadingCurrentUser } = useCurrentUser();
  const [uploading, setUploading] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoUploadingCount, setPhotoUploadingCount] = useState(0);
  const [replaceConfirmOpen, setReplaceConfirmOpen] = useState(false);
  const [pendingGpxFile, setPendingGpxFile] = useState<File | null>(null);
  const [adminMessage, setAdminMessage] = useState<string | null>(null);
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [guidedRideExpert, setGuidedRideExpert] = useState<{ id: string; name: string | null } | null>(null);
  const [allAssociatedExpertsOpen, setAllAssociatedExpertsOpen] = useState(false);
  const [galleryModalOpen, setGalleryModalOpen] = useState(false);
  const [galleryInitialIndex, setGalleryInitialIndex] = useState(0);
  const [youtubeVideoOpen, setYoutubeVideoOpen] = useState(false);
  const [createEventOpen, setCreateEventOpen] = useState(false);
  const [requestDescription, setRequestDescription] = useState('');
  const [selectedExpertId, setSelectedExpertId] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredTime, setPreferredTime] = useState('');
  const [offeredPriceNpr, setOfferedPriceNpr] = useState('');
  const [nearestPoint, setNearestPoint] = useState('');
  const [needsPaidShuttle, setNeedsPaidShuttle] = useState(false);
  const [requestAcceptTerms, setRequestAcceptTerms] = useState(false);
  const [requestMessage, setRequestMessage] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [toastOpen, setToastOpen] = useState(false);
  const [toastTitle, setToastTitle] = useState('Trail updated');
  const [toastDescription, setToastDescription] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('info');
  const [toastAction, setToastAction] = useState<{ label: string; onClick: () => void } | null>(null);

  const showToast = (
    title: string,
    description = '',
    type: 'success' | 'error' | 'info' = 'info',
    action: { label: string; onClick: () => void } | null = null
  ) => {
    setToastTitle(title);
    setToastDescription(description);
    setToastType(type);
    setToastAction(action);
    setToastOpen(true);
  };
  const [safetyDraft, setSafetyDraft] = useState<TrailSafetyLabel[]>([]);
  const [hazardousDraft, setHazardousDraft] = useState(false);
  const [hazardNoteDraft, setHazardNoteDraft] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewAcceptTerms, setReviewAcceptTerms] = useState(false);
  const [reviewMessage, setReviewMessage] = useState<string | null>(null);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<'review' | 'condition' | 'hazard' | 'route_correction' | 'trail_details'>('review');
  const [feedbackDetails, setFeedbackDetails] = useState('');
  const [feedbackObservedAt, setFeedbackObservedAt] = useState('');
  const [feedbackGpxFile, setFeedbackGpxFile] = useState<File | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [sportTypeDraft, setSportTypeDraft] = useState<Trail['sport_type']>('mtb');
  const [sportSafetyModalOpen, setSportSafetyModalOpen] = useState(false);
  const [hazardModalOpen, setHazardModalOpen] = useState(false);
  const [coverModalOpen, setCoverModalOpen] = useState(false);
  const [coverUploadBusy, setCoverUploadBusy] = useState(false);
  const [coverMessage, setCoverMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [mapStyleMode, setMapStyleMode] = useState<MapStyleMode>(() => {
    if (typeof window === 'undefined') return 'map';
    const saved = window.localStorage.getItem('mtb_map_style_mode');
    return saved === 'map' || saved === 'satellite' ? saved : 'map';
  });
  const [mapProvider, setMapProvider] = useState<'internal' | 'komoot'>('internal');
  const [mapEngine, setMapEngine] = useState<'free' | 'mapbox'>('free');
  const [hideMapSwitchOnMobile, setHideMapSwitchOnMobile] = useState(false);
  const [loadSecondaryDetails, setLoadSecondaryDetails] = useState(false);
  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN || '';
  const mapStyle = useMemo(
    () => (mapEngine === 'mapbox' && mapboxToken ? getMapStyle(mapStyleMode) : getMapLibreCompatibleMapStyle(mapStyleMode)),
    [mapEngine, mapStyleMode, mapboxToken]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem('mtb_map_style_mode', mapStyleMode);
    } catch {
      // ignore
    }
  }, [mapStyleMode]);

  useEffect(() => {
    const updateMapSwitchVisibility = () => {
      if (window.matchMedia('(min-width: 640px)').matches) {
        setHideMapSwitchOnMobile(false);
        return;
      }

      setHideMapSwitchOnMobile(window.scrollY > 8);
    };

    updateMapSwitchVisibility();
    window.addEventListener('scroll', updateMapSwitchVisibility, { passive: true });
    window.addEventListener('resize', updateMapSwitchVisibility);
    return () => {
      window.removeEventListener('scroll', updateMapSwitchVisibility);
      window.removeEventListener('resize', updateMapSwitchVisibility);
    };
  }, []);

  useEffect(() => {
    if (loadSecondaryDetails) return;

    const idleCallback =
      typeof window !== 'undefined' && 'requestIdleCallback' in window
        ? window.requestIdleCallback
        : null;
    if (idleCallback) {
      const idleId = idleCallback(() => setLoadSecondaryDetails(true), { timeout: 1800 });
      return () => window.cancelIdleCallback?.(idleId);
    }

    const timeoutId = window.setTimeout(() => setLoadSecondaryDetails(true), 800);
    return () => window.clearTimeout(timeoutId);
  }, [loadSecondaryDetails]);

  useEffect(() => {
    const closeTransientUi = () => {
      setRequestModalOpen(false);
      setReviewModalOpen(false);
      setGalleryModalOpen(false);
      setCreateEventOpen(false);
      setReplaceConfirmOpen(false);
      setPendingGpxFile(null);
      setAdminMessage(null);
      setRequestAcceptTerms(false);
    };
    window.addEventListener('pageshow', closeTransientUi);
    return () => window.removeEventListener('pageshow', closeTransientUi);
  }, []);

  const {
    data: trail,
    isLoading: loading,
    error,
  } = useQuery<Trail>({
    queryKey: [...QUERY_KEYS.trails.byId(trailId), 'summary'],
    queryFn: ({ signal }) => fetchTrailById(trailId, signal, { includeRoute: false }),
    enabled: Boolean(trailId),
    initialData: initialTrail ?? undefined,
    staleTime: 60_000,
    refetchOnMount: false,
  });
  const youtubeEmbedUrl = normalizeYouTubeVideoUrl(trail?.youtube_video_url || '');
  const canonicalTrailId = trail?.id || trailId;
  const otherActivityLabels = normalizeTrailSuitability(trail?.suitable_activities)
    .filter((activity) => activity !== trail?.sport_type)
    .map((activity) => TRAIL_SUITABILITY_OPTIONS.find((option) => option.value === activity)?.label)
    .filter((label): label is string => Boolean(label));

  const { data: trailMapData, isLoading: loadingTrailMap } = useQuery<Trail>({
    queryKey: ['trail-map', canonicalTrailId],
    queryFn: ({ signal }) => fetchTrailMapById(canonicalTrailId, signal),
    enabled: Boolean(trail?.id),
    initialData: initialTrail?.route_data ? initialTrail : undefined,
    staleTime: 5 * 60_000,
  });

  const { data: experts = [] } = useQuery<User[]>({
    queryKey: QUERY_KEYS.experts.verified,
    queryFn: ({ signal }) => fetchVerifiedExperts(signal),
    enabled: requestModalOpen && !EXPERTS_BETA_ENABLED,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const { data: trailOrganizations = [] } = useQuery<TrailOrganization[]>({
    queryKey: ['trail-organizations', trailId],
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/trails/${trailId}/organizations`, { signal });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Failed to fetch trail organizations');
      }
      return (data?.organizations || []) as TrailOrganization[];
    },
    enabled: loadSecondaryDetails && Boolean(trailId),
  });
  const { data: trailUpdates = [] } = useQuery<TrailUpdateLog[]>({
    queryKey: ['trail-updates', trailId],
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/trails/${trailId}/updates`, { signal });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Failed to fetch trail updates');
      }
      return (data?.updates || []) as TrailUpdateLog[];
    },
    enabled: loadSecondaryDetails && Boolean(trailId),
  });
  const { data: trailServices = [] } = useQuery<TrailService[]>({
    queryKey: ['trail-services', trailId],
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/trails/${trailId}/services`, { signal });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Failed to fetch trail services');
      }
      return (data?.services || []) as TrailService[];
    },
    enabled: loadSecondaryDetails && Boolean(trailId),
    staleTime: 60_000,
  });

  const { data: reviewData, isLoading: loadingReviews } = useQuery<{
    reviews: TrailReview[];
    summary: { averageRating: number; count: number };
  }>({
    queryKey: QUERY_KEYS.trails.reviews(trailId),
    queryFn: ({ signal }) => fetchTrailReviews(trailId, signal),
    enabled: loadSecondaryDetails && Boolean(trailId),
  });
  const { data: recentTrailFeedback = [] } = useQuery<Array<{
    id: string;
    report_type: 'condition' | 'hazard' | 'route_correction' | 'trail_details';
    details: string;
    observed_at: string | null;
    status: 'pending' | 'verified';
    created_at: string;
  }>>({
    queryKey: ['trail-feedback', canonicalTrailId],
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/trails/${canonicalTrailId}/feedback`, { signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || 'Failed to load trail feedback');
      return Array.isArray(data?.reports) ? data.reports : [];
    },
    enabled: Boolean(trail?.id),
    staleTime: 60_000,
  });
  const { data: joinedEvents = [] } = useQuery({
    queryKey: QUERY_KEYS.events.joinedByParticipant,
    queryFn: ({ signal }) => fetchMyParticipantEvents(signal),
    enabled: currentUser?.role === 'participant',
  });
  const { data: savedTrailState } = useQuery<{ saved: boolean }>({
    queryKey: ['saved-trail', canonicalTrailId, currentUser?.id],
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/trails/${canonicalTrailId}/save`, { signal });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Failed to check saved trail');
      }
      return data as { saved: boolean };
    },
    enabled: Boolean(currentUser && canonicalTrailId),
  });
  const { data: participantRequests = [], refetch: refetchParticipantRequests } = useQuery<
    ParticipantTrailRequest[]
  >({
    queryKey: ['participant-trail-requests', trailId, currentUser?.id],
    queryFn: async () => {
      const response = await fetch('/api/participants/me/trail-requests', {
        cache: 'no-store',
      });
      if (!response.ok) return [];
      const data = await response.json();
      return Array.isArray(data?.requests) ? data.requests : [];
    },
    enabled: currentUser?.role === 'participant' && Boolean(trailId),
  });
  const { data: expertTrailsData, isLoading: loadingExpertTrails } =
    useQuery<ExpertTrailsResponse>({
      queryKey: EXPERT_ASSOCIATED_TRAILS_QUERY_KEY,
      enabled: currentUser?.role === 'expert',
      queryFn: async ({ signal }) => {
        const response = await fetch('/api/experts/me/trails', { signal });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error || 'Failed to load associated trails');
        }
        return data as ExpertTrailsResponse;
      },
    });
  const associatedTrailIds = useMemo(
    () => new Set((expertTrailsData?.associated_trails || []).map((item) => item.id)),
    [expertTrailsData?.associated_trails]
  );

  const hasLocation = trail?.latitude != null && trail?.longitude != null;
  const routeData =
    ((trailMapData?.route_data || trail?.route_data) as RouteData | null) ?? null;
  const hasRoute = useMemo(
    () => Boolean(routeData && routeData.coordinates && routeData.coordinates.length > 0),
    [routeData]
  );
  const mapBounds = useMemo(
    () => (hasRoute && routeData ? getMapBounds(routeData) : null),
    [hasRoute, routeData]
  );
  const routeGeoJSON = useMemo(
    () => (hasRoute && routeData ? getRouteGeoJSON(routeData) : null),
    [hasRoute, routeData]
  );
  const trailImages = useMemo(
    () =>
      [trail?.image_url, ...(trail?.trail_images || [])]
        .filter((image): image is string => Boolean(image))
        .filter((image, index, arr) => arr.indexOf(image) === index),
    [trail?.image_url, trail?.trail_images]
  );
  const komootNavigateUrl = useMemo(
    () => getKomootNavigateUrl(trail?.komoot_embed_url),
    [trail?.komoot_embed_url]
  );
  const navigatorUrl = useMemo(
    () => getNavigatorDeepLink(trail?.slug || trail?.id || trailId),
    [trail?.id, trail?.slug, trailId]
  );
  const hasKomootEmbed = useMemo(
    () => Boolean(extractKomootEmbedUrl((trail?.komoot_embed_url || '').trim())),
    [trail?.komoot_embed_url]
  );

  useEffect(() => {
    // Show the Komoot route automatically when this trail has no local GPX route.
    setMapProvider(!loadingTrailMap && !hasRoute && hasKomootEmbed ? 'komoot' : 'internal');
  }, [trailId, loadingTrailMap, hasRoute, hasKomootEmbed]);
  const mapCenter = useMemo(() => {
    if (mapBounds) {
      return {
        longitude: mapBounds.centerLon,
        latitude: mapBounds.centerLat,
        zoom: getInitialZoom(mapBounds),
      };
    }
    if (hasLocation && trail?.longitude != null && trail?.latitude != null) {
      return {
        longitude: trail.longitude,
        latitude: trail.latitude,
        zoom: 14,
      };
    }
    return { longitude: 0, latitude: 0, zoom: 2 };
  }, [mapBounds, hasLocation, trail?.latitude, trail?.longitude]);

  useEffect(() => {
    if (!trail) return;
    setSafetyDraft((trail.safety_labels || []) as TrailSafetyLabel[]);
    setHazardousDraft(Boolean(trail.is_hazardous));
    setHazardNoteDraft(trail.hazard_note || '');
    setSportTypeDraft((trail.sport_type || 'mtb') as Trail['sport_type']);
  }, [trail]);

  const existingReview = useMemo(
    () =>
      reviewData?.reviews?.find((review) => review.reviewer_user_id === currentUser?.id) ||
      null,
    [reviewData?.reviews, currentUser?.id]
  );
  const canReviewTrail =
    currentUser?.role === 'admin' ||
    (currentUser?.role === 'participant' &&
      joinedEvents.some((event) => event.trail_id === trailId));
  const associatedExperts = useMemo(
    () => {
      const guides = (Array.isArray(trail?.associated_experts) ? trail.associated_experts : []).slice();
      const allHaveEnoughReviews = guides.length > 0 && guides.every((guide) => Number(guide.review_count || 0) >= 3);
      return guides.sort((a, b) => {
        if (allHaveEnoughReviews) {
          const ratingDiff = Number(b.average_rating || 0) - Number(a.average_rating || 0);
          if (ratingDiff !== 0) return ratingDiff;
          const reviewDiff = Number(b.review_count || 0) - Number(a.review_count || 0);
          if (reviewDiff !== 0) return reviewDiff;
        }
        return (a.name || a.email || '').localeCompare(b.name || b.email || '') || a.id.localeCompare(b.id);
      });
    },
    [trail?.associated_experts]
  );
  const visibleAssociatedExperts = associatedExperts.slice(0, 3);
  const hiddenAssociatedExpertCount = Math.max(0, associatedExperts.length - visibleAssociatedExperts.length);
  const associatedExpertIds = useMemo(
    () => new Set(associatedExperts.map((expert) => expert.id)),
    [associatedExperts]
  );
  const requestExpertOptions = useMemo(
    () => [
      ...associatedExperts.filter((expert) => expert.is_verified_expert),
      ...experts.filter((expert) => !associatedExpertIds.has(expert.id)),
    ],
    [associatedExperts, associatedExpertIds, experts]
  );

  useEffect(() => {
    if (!existingReview) {
      setReviewRating(5);
      setReviewComment('');
      return;
    }
    setReviewRating(existingReview.rating || 5);
    setReviewComment(existingReview.comment || '');
  }, [existingReview?.id]);

  const uploadRouteMutation = useMutation({
    mutationFn: (file: File) => uploadTrailRoute(trailId, file),
    onSuccess: (updatedTrail) => {
      queryClient.setQueryData([...QUERY_KEYS.trails.byId(trailId), 'summary'], updatedTrail);
      queryClient.setQueryData(QUERY_KEYS.trails.byId(trailId), updatedTrail);
      queryClient.setQueryData(['trail-map', trailId], updatedTrail);
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trails.byId(trailId) });
      queryClient.invalidateQueries({ queryKey: ['trail-map', trailId] });
    },
  });

  const updateTrailMutation = useMutation({
    mutationFn: (payload: Partial<Trail>) => updateTrail(trailId, payload),
    onSuccess: (updatedTrail) => {
      queryClient.setQueryData([...QUERY_KEYS.trails.byId(trailId), 'summary'], updatedTrail);
      queryClient.setQueryData(QUERY_KEYS.trails.byId(trailId), updatedTrail);
      if (updatedTrail?.id && updatedTrail.id !== trailId) {
        queryClient.setQueryData([...QUERY_KEYS.trails.byId(updatedTrail.id), 'summary'], updatedTrail);
        queryClient.setQueryData(QUERY_KEYS.trails.byId(updatedTrail.id), updatedTrail);
      }
      if (updatedTrail?.slug && updatedTrail.slug !== trailId) {
        queryClient.setQueryData([...QUERY_KEYS.trails.byId(updatedTrail.slug), 'summary'], updatedTrail);
        queryClient.setQueryData(QUERY_KEYS.trails.byId(updatedTrail.slug), updatedTrail);
      }
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trails.byId(trailId) });
      queryClient.invalidateQueries({ queryKey: ['trail-map', trailId] });
    },
  });

  const reviewMutation = useMutation({
    mutationFn: (payload: { rating: number; comment?: string }) =>
      submitTrailReview(trailId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trails.reviews(trailId) });
      setReviewMessage('Review submitted. Thanks for the feedback!');
      setReviewAcceptTerms(false);
    },
    onError: (error) => {
      setReviewMessage(error instanceof Error ? error.message : 'Failed to submit review.');
    },
  });

  const feedbackReportMutation = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      form.set('report_type', feedbackType);
      form.set('details', feedbackDetails);
      if (feedbackObservedAt) form.set('observed_at', feedbackObservedAt);
      if (feedbackType === 'route_correction' && feedbackGpxFile) form.set('gpx_file', feedbackGpxFile);
      const response = await fetch(`/api/trails/${canonicalTrailId}/feedback`, { method: 'POST', body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || 'Failed to send feedback');
      return data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['trail-feedback', canonicalTrailId] });
      setFeedbackMessage('Thanks. Your feedback has been sent for review.');
      setFeedbackDetails('');
      setFeedbackObservedAt('');
      setFeedbackGpxFile(null);
    },
    onError: (error) => {
      setFeedbackMessage(error instanceof Error ? error.message : 'Failed to send feedback.');
    },
  });

  const savedTrailMutation = useMutation({
    mutationFn: async (saved: boolean) => {
      const response = await fetch(`/api/trails/${canonicalTrailId}/save`, {
        method: saved ? 'DELETE' : 'POST',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Failed to update saved trail');
      }
      return data as { saved: boolean };
    },
    onSuccess: (data) => {
      queryClient.setQueryData(
        ['saved-trail', canonicalTrailId, currentUser?.id],
        data
      );
      queryClient.invalidateQueries({ queryKey: ['saved-trails', currentUser?.id] });
      if (data.saved && trail?.id) {
        cacheTrailsForOffline([{ id: trail.id, slug: trail.slug }]);
      }
      showToast(
        data.saved ? 'Trail Saved' : 'Trail Removed',
        data.saved ? 'Added to your saved trails.' : 'Removed from your saved trails.',
        'info'
      );
    },
    onError: (error) => {
      showToast(
        'Unable to Update Saved Trail',
        error instanceof Error ? error.message : 'Please try again later.',
        'error'
      );
    },
  });

  const removeRouteMutation = useMutation({
    mutationFn: () => removeTrailRoute(trailId),
    onSuccess: (updatedTrail) => {
      queryClient.setQueryData(QUERY_KEYS.trails.byId(trailId), updatedTrail);
      setAdminMessage('GPX route removed.');
    },
    onError: (error) => {
      setAdminMessage(error instanceof Error ? error.message : 'Failed to remove route.');
    },
  });

  const deleteTrailMutation = useMutation({
    mutationFn: () => deleteTrail(trailId),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: QUERY_KEYS.trails.byId(trailId) });
      queryClient.invalidateQueries({ queryKey: ['trails'] });
      queryClient.invalidateQueries({ queryKey: ['trails-paginated'] });
      queryClient.invalidateQueries({ queryKey: ['trails-infinite'] });
      const lastListUrl = sessionStorage.getItem(TRAILS_LAST_URL_KEY);
      router.push(lastListUrl || '/trails', { scroll: false });
    },
  });

  const hideTrailMutation = useMutation({
    mutationFn: () => hideTrail(trailId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trails.byId(trailId) });
      queryClient.invalidateQueries({ queryKey: ['trails'] });
      queryClient.invalidateQueries({ queryKey: ['trails-paginated'] });
      queryClient.invalidateQueries({ queryKey: ['trails-infinite'] });
      setAdminMessage('Trail hidden.');
    },
  });


  const requestTrailMutation = useMutation({
    mutationFn: () =>
      requestTrail(trailId, {
        description: requestDescription.trim(),
        expert_user_id: EXPERTS_BETA_ENABLED ? undefined : selectedExpertId,
        preferred_date: preferredDate,
        preferred_time: preferredTime || undefined,
        offered_price_npr:
          offeredPriceNpr.trim() === '' ? null : Number(offeredPriceNpr),
        nearest_point: nearestPoint.trim() || undefined,
        needs_paid_shuttle: shuttleEligible ? needsPaidShuttle : false,
      }),
    onSuccess: () => {
      setRequestMessage('Request sent successfully.');
      setRequestDescription('');
      setSelectedExpertId('');
      setPreferredDate('');
      setPreferredTime('');
      setOfferedPriceNpr('');
      setNearestPoint('');
      setNeedsPaidShuttle(false);
      setRequestModalOpen(false);
      refetchParticipantRequests();
    },
  });
  const cancelRequestMutation = useMutation({
    mutationFn: async (requestId: string) => {
      const response = await fetch(`/api/participants/me/trail-requests/${requestId}`, {
        method: 'DELETE',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || 'Failed to cancel request');
      }
      return data;
    },
    onSuccess: () => {
      setRequestMessage('Trail request cancelled.');
      refetchParticipantRequests();
    },
  });
  const expertTrailAssociationMutation = useMutation({
    mutationFn: async (payload: { isAssociated: boolean }) => {
      if (!canonicalTrailId) {
        throw new Error('Trail is not ready yet.');
      }
      const currentIds = Array.from(associatedTrailIds);
      const nextIds = payload.isAssociated
        ? currentIds.filter((id) => id !== canonicalTrailId)
        : [...currentIds, canonicalTrailId];

      if (!payload.isAssociated && currentIds.length >= 12) {
        throw new Error('You can associate up to 12 trails.');
      }

      const response = await fetch('/api/experts/me/trails', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trail_ids: nextIds }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Failed to update associated trails');
      }
      return data as ExpertTrailsResponse;
    },
    onSuccess: (data) => {
      queryClient.setQueryData<ExpertTrailsResponse>(
        EXPERT_ASSOCIATED_TRAILS_QUERY_KEY,
        (current) => ({
          ...(current || {}),
          associated_trails: data.associated_trails || [],
        })
      );
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trails.byId(trailId) });
      showToast(
        isAssociatedToExpert ? 'Trail Removed from Profile' : 'Trail Pinned',
        isAssociatedToExpert
          ? 'This trail was removed from your guide profile.'
          : 'This trail now appears on your guide profile.',
        'success'
      );
    },
    onError: (error) => {
      showToast(
        'Update Failed',
        error instanceof Error ? error.message : 'Failed to update guide profile trails.',
        'error'
      );
    },
  });

  const performRouteUpload = async (file: File) => {
    setUploading(true);
    try {
      await uploadRouteMutation.mutateAsync(file);
      showToast('Route Uploaded', 'GPX route was uploaded and map data has been updated.', 'success');
    } catch (err) {
      showToast('Route Upload Failed', err instanceof Error ? err.message : 'Failed to upload route.', 'error');
      console.error('Error uploading route:', err);
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const hasExistingRoute =
      Boolean(trail?.route_data?.coordinates) &&
      (trail?.route_data?.coordinates?.length || 0) > 0;

    if (hasExistingRoute) {
      setPendingGpxFile(file);
      setReplaceConfirmOpen(true);
      return;
    }

    await performRouteUpload(file);
  };

  const isAdmin = currentUser?.role === 'admin';
  const isOwnerExpert =
    currentUser?.role === 'expert' && trail?.submitted_by_user_id === currentUser?.id;
  const canManageTrail = isAdmin || isOwnerExpert;
  const shuttleEligible = isShuttleEligibleSport(trail?.sport_type);
  const canUploadPhotos = canManageTrail;
  const canCreateEvent = currentUser?.role === 'admin' || currentUser?.role === 'expert';
  const canRequestTrail = currentUser?.role === 'participant' || !currentUser;
  const canAssociateExpertTrail =
    currentUser?.role === 'expert' && !loadingExpertTrails && Boolean(expertTrailsData);
  const isAssociatedToExpert = associatedTrailIds.has(canonicalTrailId);
  const existingTrailRequest = participantRequests.find((request) => request.trail_id === trailId);
  const hasRequestedTrail = Boolean(existingTrailRequest);
  const hasCreatedEventForRequestedTrail =
    hasRequestedTrail &&
    currentUser?.role === 'participant' &&
    joinedEvents.some((event) => event.trail_id === trailId);

  const toggleSafetyLabel = (value: TrailSafetyLabel) => {
    setSafetyDraft((prev) =>
      prev.includes(value)
        ? prev.filter((label) => label !== value)
        : [...prev, value]
    );
  };

  const handleSaveSafetyLabels = async () => {
    if (!canManageTrail || !trail) return;
    setAdminMessage(null);
    try {
      await updateTrailMutation.mutateAsync({ safety_labels: safetyDraft });
      setAdminMessage('Safety labels updated.');
    } catch (err) {
      setAdminMessage(
        err instanceof Error ? err.message : 'Failed to save safety labels'
      );
    }
  };

  const handleDeleteTrail = async () => {
    if (!canManageTrail || !trail) return;
    const confirmed = await confirm({
      title: isAdmin ? `Delete ${trail.name}?` : `Hide ${trail.name}?`,
      description: isAdmin ? 'This action cannot be undone.' : 'It will no longer appear in public listings.',
      confirmLabel: isAdmin ? 'Delete trail' : 'Hide trail',
      destructive: true,
    });
    if (!confirmed) return;

    setAdminMessage(null);
    try {
      if (isAdmin) {
        await deleteTrailMutation.mutateAsync();
      } else {
        await hideTrailMutation.mutateAsync();
      }
    } catch (err) {
      setAdminMessage(err instanceof Error ? err.message : 'Failed to delete trail');
    }
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!canUploadPhotos || !trail) return;
    const files = Array.from(event.target.files ?? []).filter((file) =>
      file.type.startsWith('image/')
    );
    if (files.length === 0) return;
    const count = files.length;
    setPhotoUploadingCount(count);
    setPhotoUploading(true);
    try {
      const newImages = await Promise.all(files.map((file) => resizeImageToDataUrl(file)));
      const merged = [...trailImages, ...newImages].filter(Boolean);
      const unique = merged.filter((image, index, arr) => arr.indexOf(image) === index);
      const updated = await updateTrailMutation.mutateAsync({
        image_url: unique[0] || null,
        trail_images: unique,
      });
      if (updated) {
        queryClient.setQueryData([...QUERY_KEYS.trails.byId(trailId), 'summary'], updated);
        queryClient.setQueryData(QUERY_KEYS.trails.byId(trailId), updated);
      }
      showToast(
        'Photos Uploaded',
        `Successfully added ${count} photo${count === 1 ? '' : 's'} to this trail.`,
        'success',
        {
          label: 'View in gallery',
          onClick: () => {
            setGalleryInitialIndex(0);
            setGalleryModalOpen(true);
          },
        }
      );
      if (event.target) {
        event.target.value = '';
      }
    } catch (error) {
      showToast(
        'Photo Upload Failed',
        error instanceof Error ? error.message : 'Failed to upload trail photos.',
        'error'
      );
    } finally {
      setPhotoUploading(false);
      setPhotoUploadingCount(0);
    }
  };

  const applyTrailCoverImage = async (nextImageUrl: string) => {
    if (!trail || !nextImageUrl.trim()) return;
    const cleaned = nextImageUrl.trim();
    const merged = [cleaned, ...trailImages].filter(Boolean);
    const unique = merged.filter((image, index, arr) => arr.indexOf(image) === index);
    await updateTrailMutation.mutateAsync({
      image_url: cleaned,
      trail_images: unique,
    });
  };

  const handleCoverUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!canManageTrail) return;
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setCoverMessage('Please choose a valid image file.');
      return;
    }
    setCoverUploadBusy(true);
    setCoverMessage(null);
    try {
      const dataUrl = await resizeImageToDataUrl(file, { maxDimension: 1400, quality: 0.86 });
      await applyTrailCoverImage(dataUrl);
      setCoverMessage('Cover image updated.');
      showToast('Cover Updated', 'The trail cover image has been updated.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to upload cover image.';
      setCoverMessage(msg);
      showToast('Cover Upload Failed', msg, 'error');
    } finally {
      setCoverUploadBusy(false);
      if (event.target) event.target.value = '';
    }
  };

  // Calculate map bounds from route coordinates
  function getMapBounds(routeData: RouteData) {
    if (!routeData || !routeData.coordinates || routeData.coordinates.length === 0) {
      return null;
    }

    const lats = routeData.coordinates.map((c) => c.latitude);
    const lons = routeData.coordinates.map((c) => c.longitude);

    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);

    return {
      minLat,
      maxLat,
      minLon,
      maxLon,
      centerLat: (minLat + maxLat) / 2,
      centerLon: (minLon + maxLon) / 2,
    };
  }

  // Convert route coordinates to GeoJSON LineString
  function getRouteGeoJSON(routeData: RouteData) {
    if (!routeData || !routeData.coordinates) {
      return null;
    }

    return {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: routeData.coordinates.map((c) => [c.longitude, c.latitude]),
      },
    };
  }


  function getInitialZoom(bounds: {
    minLat: number;
    maxLat: number;
    minLon: number;
    maxLon: number;
  }) {
    const latSpan = Math.abs(bounds.maxLat - bounds.minLat);
    const lonSpan = Math.abs(bounds.maxLon - bounds.minLon);
    const maxSpan = Math.max(latSpan, lonSpan);
    if (maxSpan < 0.004) return 16;
    if (maxSpan < 0.008) return 15;
    if (maxSpan < 0.02) return 14;
    if (maxSpan < 0.05) return 13;
    if (maxSpan < 0.1) return 12;
    if (maxSpan < 0.25) return 11;
    if (maxSpan < 0.6) return 10;
    return 9;
  }

  const downloadGpx = (trailName: string, data: RouteData) => {
    const esc = (value: string) =>
      value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&apos;');
    const trkpts = data.coordinates
      .map((point) => {
        const eleTag =
          typeof point.elevation === 'number'
            ? `<ele>${point.elevation.toFixed(1)}</ele>`
            : '';
        return `<trkpt lat="${point.latitude}" lon="${point.longitude}">${eleTag}</trkpt>`;
      })
      .join('');
    const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="MTB Trail Finder" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>${esc(trailName)}</name>
    <trkseg>${trkpts}</trkseg>
  </trk>
</gpx>`;
    const blob = new Blob([gpx], { type: 'application/gpx+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${trailName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.gpx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Prepare elevation chart data
  // const getElevationData = (routeData: RouteData) => {
  //   if (!routeData || !routeData.coordinates) {
  //     return [];
  //   }

  //   return routeData.coordinates
  //     .filter((c) => c.elevation !== undefined)
  //     .map((c) => ({
  //       distance: c.distance || 0,
  //       elevation: c.elevation || 0,
  //     }));
  // };

  const handleOpenRequestRide = () => {
    if (loadingCurrentUser) {
      setRequestMessage('Checking your account. Please try again in a second.');
      return;
    }
    if (!currentUser) {
      const next =
        typeof window !== 'undefined'
          ? `${window.location.pathname}${window.location.search}`
          : `/trails/${trail?.id || ''}`;
      window.dispatchEvent(
        new CustomEvent('open-register', {
          detail: {
            message: 'Create a participant account to request a trail activity.',
            next,
          },
        })
      );
      return;
    }
    if (hasRequestedTrail) {
      setRequestMessage('You have already requested this trail.');
      return;
    }
    setRequestMessage(null);
    setRequestModalOpen(true);
  };

  useEffect(() => {
    if (loading || autoRequestHandledRef.current) return;
    if (searchParams.get('request') !== 'ride') return;
    if (loadingCurrentUser) return;

    autoRequestHandledRef.current = true;
    handleOpenRequestRide();
  }, [loading, loadingCurrentUser, searchParams]);

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="animate-pulse">
          <div className="mb-6 h-9 w-2/3 rounded bg-gray-200 sm:h-10 sm:w-1/2 dark:bg-slate-800" />
          <div className="mb-5 h-5 w-1/3 rounded bg-gray-200 dark:bg-slate-800" />
          <div className="mb-6 flex flex-wrap gap-2">
            <div className="h-7 w-24 rounded-full bg-gray-200 dark:bg-slate-800" />
            <div className="h-7 w-24 rounded-full bg-gray-200 dark:bg-slate-800" />
            <div className="h-7 w-24 rounded-full bg-gray-200 dark:bg-slate-800" />
          </div>
          <div className="mb-6 h-[320px] w-full rounded-xl bg-gray-200 sm:h-[420px] dark:bg-slate-800" />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="h-28 rounded-lg bg-gray-200 sm:h-32 dark:bg-slate-800" />
            <div className="h-28 rounded-lg bg-gray-200 sm:h-32 dark:bg-slate-800" />
            <div className="h-28 rounded-lg bg-gray-200 sm:h-32 dark:bg-slate-800" />
            <div className="h-28 rounded-lg bg-gray-200 sm:h-32 dark:bg-slate-800" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !trail) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="text-center py-12">
          <p className="text-red-600">
            {(error as Error)?.message || 'Trail not found'}
          </p>
        </div>
      </div>
    );
  }

  // const elevationData = hasRoute && routeData ? getElevationData(routeData) : [];

  const copyTrailLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1800);
    } catch {
      showToast('Unable to copy link', 'Please copy URL from browser address bar.', 'error');
    }
  };

  const handleToggleSavedTrail = () => {
    if (loadingCurrentUser) {
      showToast('Checking account', 'Please try again in a moment.', 'info');
      return;
    }
    if (!currentUser) {
      const next =
        typeof window !== 'undefined'
          ? `${window.location.pathname}${window.location.search}`
          : `/trails/${trail.slug || trail.id}`;
      window.dispatchEvent(
        new CustomEvent('open-register', {
          detail: {
            message: 'Create an account to save trails for later.',
            next,
          },
        })
      );
      return;
    }
    savedTrailMutation.mutate(Boolean(savedTrailState?.saved));
  };

  const handleRequestGuidedRide = (expert: NonNullable<Trail['associated_experts']>[number]) => {
    if (loadingCurrentUser) {
      showToast('One moment', 'Checking your account. Please try again shortly.', 'info');
      return;
    }
    if (!currentUser) {
      window.dispatchEvent(new CustomEvent('open-register', {
        detail: {
          message: 'Create a rider account to request a guided ride.',
          next: `${window.location.pathname}${window.location.search}`,
        },
      }));
      return;
    }
    if (currentUser.role !== 'participant') {
      showToast('Rider account required', 'Sign in with a rider account to request a guided ride.', 'info');
      return;
    }
    if (!expert.is_verified_expert) {
      showToast('Guide unavailable', 'Only verified guides can accept paid ride bookings.', 'info');
      return;
    }
    setAllAssociatedExpertsOpen(false);
    setGuidedRideExpert({ id: expert.id, name: expert.name });
  };

  const handlePlanRideWithExpert = () => {
    setSelectedExpertId(
      associatedExperts.find((expert) => expert.is_verified_expert)?.id || ''
    );
    handleOpenRequestRide();
  };

  const handleOpenReviewModal = () => {
    if (loadingCurrentUser) {
      setFeedbackMessage('Checking your account. You can continue in a moment.');
      setReviewModalOpen(true);
      return;
    }
    if (!currentUser) {
      const next =
        typeof window !== 'undefined'
          ? `${window.location.pathname}${window.location.search}`
          : `/trails/${trail.id}`;
      window.dispatchEvent(
        new CustomEvent('open-login', {
          detail: {
            message: 'Login to share feedback about this trail.',
            next,
          },
        })
      );
      return;
    }
    setReviewMessage(null);
    setFeedbackMessage(null);
    setFeedbackType('review');
    setReviewRating(existingReview?.rating || 5);
    setReviewComment(existingReview?.comment || '');
    setReviewModalOpen(true);
  };

  const handleBackToTrails = () => {
    const lastListUrl = sessionStorage.getItem(TRAILS_LAST_URL_KEY);
    if (lastListUrl) {
      router.push(lastListUrl, { scroll: false });
      return;
    }
    if (window.history.length > 1) {
      router.back();
      return;
    }
    router.push('/trails', { scroll: false });
  };

  const scrollToTrailSection = (sectionId: 'trail-map' | 'route-guide') => {
    const element = document.getElementById(sectionId);
    if (!element) return;
    const top = element.getBoundingClientRect().top + window.scrollY - 96;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  };

  const reviewSummary = reviewData?.summary || { averageRating: 0, count: 0 };
  const normalizedDifficulty = normalizeDifficulty(trail.difficulty);
  const activeCampaigns = Array.isArray(trail.active_campaigns) ? trail.active_campaigns : [];
  const hasRightRail =
    trailServices.length > 0 ||
    associatedExperts.length > 0;
  const rideSupportCount = associatedExperts.length + trailServices.length;
  const primaryTrailOrganization =
    trailOrganizations.find((organization) => organization.is_primary) ||
    trailOrganizations[0] ||
    null;
  const trailContributorName = trail.submitted_by_name?.trim() || 'LocoXperts Admin';
  const trailFieldNotes = [
    { label: 'Getting there', value: trail.how_to_get_there },
    { label: 'Water stops', value: trail.water_stops },
    { label: 'Repair stops', value: trail.repair_stops },
    { label: 'Best season', value: trail.best_season },
    { label: 'Last verified', value: normalizeTrailVerificationDate(trail.last_verified_at) },
  ].filter((item): item is { label: string; value: string } => Boolean(item.value?.trim()));
  const trailConsiderations = [
    trail.is_hazardous
      ? `Hazard alert: ${trail.hazard_note || 'check latest conditions before riding.'}`
      : 'No active hazard alert, but ride with normal caution.',
    ...(trail.safety_labels || []).slice(0, 3).map((label) => getSafetyLabelText(label)),
    normalizedDifficulty === 'expert'
      ? 'Expert rating: advanced technical skill, conditioning, and risk planning required.'
      : normalizedDifficulty === 'hard'
      ? 'Hard rating: expect demanding sections and sustained effort.'
      : normalizedDifficulty === 'moderate'
        ? 'Moderate rating: suitable for riders with regular off-road experience.'
        : normalizedDifficulty === 'novice'
          ? 'Novice rating: suitable for first-time riders and guided intro sessions.'
        : 'Easy rating: suitable for most beginners with basic fitness.',
  ];

  const renderStars = (rating: number) => (
    <div className="flex items-center gap-0.5 text-amber-500">
      {Array.from({ length: 5 }).map((_, index) => (
        <span key={`star-${index}`} className="text-sm">
          {index < Math.round(rating) ? '★' : '☆'}
        </span>
      ))}
    </div>
  );
  const trailActionItems: ThemedDropdownItem[] = [
    {
      label: !currentUser
        ? 'Save trail (Create account)'
        : savedTrailState?.saved
          ? 'Remove from saved trails'
          : 'Save trail',
      onSelect: handleToggleSavedTrail,
      disabled: savedTrailMutation.isPending,
    },
    ...(komootNavigateUrl
      ? [
          {
            label: 'Open in Komoot',
            href: komootNavigateUrl,
            separatorBefore: true,
          } as ThemedDropdownItem,
        ]
      : []),
    {
      label: 'Open in app navigator',
      href: navigatorUrl,
      separatorBefore: Boolean(komootNavigateUrl),
    },
    {
      label: 'Jump to map',
      onSelect: () => scrollToTrailSection('trail-map'),
    },
    ...(hasRoute && routeData
      ? [
          {
            label: 'Download GPX route',
            onSelect: () => downloadGpx(trail.name, routeData),
            separatorBefore: true,
          } as ThemedDropdownItem,
        ]
      : []),
    {
      label: 'Jump to route guide',
      onSelect: () => scrollToTrailSection('route-guide'),
    },
    ...(canRequestTrail && !hasRequestedTrail
      ? [
          {
            label: 'Request a local guide',
            onSelect: handleOpenRequestRide,
            separatorBefore: true,
          } as ThemedDropdownItem,
        ]
      : []),
    ...(canRequestTrail && hasRequestedTrail
      ? [
          {
            label: hasCreatedEventForRequestedTrail
              ? 'Trail Requested (Event Created)'
              : 'Trail Requested',
            disabled: true,
          } as ThemedDropdownItem,
          {
            label: cancelRequestMutation.isPending
              ? 'Cancelling...'
              : hasCreatedEventForRequestedTrail
                ? 'Event Created'
                : 'Cancel Request',
            onSelect: async () => {
              if (hasCreatedEventForRequestedTrail) return;
              if (!existingTrailRequest?.id) return;
              try {
                await cancelRequestMutation.mutateAsync(existingTrailRequest.id);
              } catch (error) {
                setRequestMessage(
                  error instanceof Error ? error.message : 'Failed to cancel request'
                );
              }
            },
            disabled: cancelRequestMutation.isPending || hasCreatedEventForRequestedTrail,
            separatorBefore: true,
          } as ThemedDropdownItem,
        ]
      : []),
    ...(canCreateEvent
      ? [
          {
            label: 'Create event',
            onSelect: () => setCreateEventOpen(true),
            separatorBefore: !canRequestTrail,
          } as ThemedDropdownItem,
        ]
      : []),
    ...(canAssociateExpertTrail
      ? [
          {
            label: expertTrailAssociationMutation.isPending
              ? isAssociatedToExpert
                ? 'Removing...'
                : 'Pinning...'
              : isAssociatedToExpert
                ? 'Remove from my guide profile'
                : 'Pin to my guide profile',
            onSelect: () =>
              expertTrailAssociationMutation.mutate({
                isAssociated: isAssociatedToExpert,
              }),
            disabled: expertTrailAssociationMutation.isPending,
            separatorBefore: true,
          } as ThemedDropdownItem,
        ]
      : []),
    ...(canManageTrail
      ? [
          {
            label: 'Change cover',
            onSelect: () => setCoverModalOpen(true),
            separatorBefore: !isAdmin,
          } as ThemedDropdownItem,
        ]
      : []),
    ...(canUploadPhotos
      ? [
          {
            label: photoUploading ? 'Uploading photos...' : 'Upload photos',
            onSelect: () => photoInputRef.current?.click(),
            separatorBefore: !canManageTrail,
          } as ThemedDropdownItem,
        ]
      : []),
    ...(isAdmin
      ? [
          {
            label: uploading ? 'Uploading route...' : 'Upload GPX route',
            onSelect: () => fileInputRef.current?.click(),
            separatorBefore: true,
          } as ThemedDropdownItem,
          ...(hasRoute
            ? [
                {
                  label: removeRouteMutation.isPending ? 'Removing...' : 'Remove GPX route',
                  onSelect: async () => {
                    const confirmed = await confirm({ title: 'Remove the GPX route?', description: 'The trail route will no longer appear on the map.', confirmLabel: 'Remove route', destructive: true });
                    if (!confirmed) return;
                    await removeRouteMutation.mutateAsync();
                  },
                  disabled: removeRouteMutation.isPending,
                } as ThemedDropdownItem,
              ]
            : []),
          {
            label: 'Edit sport & safety',
            onSelect: () => setSportSafetyModalOpen(true),
          } as ThemedDropdownItem,
          {
            label: 'Edit hazard status',
            onSelect: () => setHazardModalOpen(true),
          } as ThemedDropdownItem,
          {
            label: 'Edit trail',
            onSelect: () => router.push(`/upload?trailId=${trailId}`),
          } as ThemedDropdownItem,
          {
            label:
              deleteTrailMutation.isPending || hideTrailMutation.isPending
                ? 'Deleting...'
                : 'Delete trail',
            onSelect: handleDeleteTrail,
            disabled: deleteTrailMutation.isPending || hideTrailMutation.isPending,
            separatorBefore: true,
            tone: 'danger',
          } as ThemedDropdownItem,
        ]
      : []),
  ];

  const rideSupportContent = hasRightRail ? (
    <>
              {associatedExperts.length > 0 && (
                <TrailContextSection
                  eyebrow="Local guides"
                  title="Local guides for this trail"
                  count={associatedExperts.length}
                  tone="cyan"
                  defaultOpen
                >
                  <div className="space-y-2">
                    {visibleAssociatedExperts.map((expert) => {
                      const initials =
                        (expert.name || expert.email || 'Guide')
                          .split(' ')
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((part) => part[0])
                          .join('')
                          .toUpperCase() || 'EX';
                      return (
                        <article
                          key={expert.id}
                          className="rounded-xl border border-cyan-100 bg-white/80 p-3 dark:border-cyan-900/60 dark:bg-slate-950/35"
                        >
                          <a href={`/experts/${expert.id}`} className="flex items-center gap-3 rounded-lg transition hover:bg-cyan-50 dark:hover:bg-cyan-950/30">
                            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-cyan-100 bg-cyan-50 text-xs font-semibold text-cyan-800 dark:border-cyan-900/60 dark:bg-cyan-950/50 dark:text-cyan-100">
                              {expert.profile_photo_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={expert.profile_photo_url} alt={expert.name || 'Guide'} className="h-full w-full object-cover" />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center">{initials}</div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                                {expert.name || expert.email || 'Local guide'}
                              </p>
                              <p className="text-xs text-cyan-700 dark:text-cyan-300">
                                {expert.city || 'Kathmandu, Nepal'}
                                {expert.is_verified_expert ? ' · Verified guide' : ' · Not verified for booking'}
                              </p>
                              {(expert.review_count || 0) > 0 && (
                                <p className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                                  {Number(expert.average_rating || 0).toFixed(1)} ★ · {expert.review_count} {expert.review_count === 1 ? 'review' : 'reviews'}
                                </p>
                              )}
                              {(expert.review_count || 0) === 0 && (
                                <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">No reviews yet</p>
                              )}
                            </div>
                          </a>
                          {expert.is_verified_expert && (
                            <button type="button" onClick={() => handleRequestGuidedRide(expert)} className="mt-3 w-full rounded-lg bg-cyan-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-cyan-800 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2 dark:focus:ring-offset-slate-950">
                              Request guided ride
                            </button>
                          )}
                        </article>
                      );
                    })}
                  </div>
                  {hiddenAssociatedExpertCount > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setAllAssociatedExpertsOpen(true)}
                        className="rounded-lg border border-cyan-300 bg-white px-3 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-50 dark:border-cyan-800 dark:bg-slate-950 dark:text-cyan-100 dark:hover:bg-cyan-950/40"
                      >
                        View all guides
                      </button>
                    </div>
                  )}
                </TrailContextSection>
              )}

              {trailServices.length > 0 && (
                <TrailContextSection
                  eyebrow=""
                  title="Services"
                  count={trailServices.length}
                  tone="cyan"
                  defaultOpen
                >
                  <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                    {trailServices.map((service) => (
                      <article
                        key={`facility-inline-${service.id}`}
                        className="rounded-lg border border-cyan-200/80 bg-cyan-50/45 p-3 dark:border-cyan-900/60 dark:bg-cyan-950/20"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full border border-cyan-300 bg-white px-2 py-0.5 text-[10px] font-semibold capitalize text-cyan-800 dark:border-cyan-800 dark:bg-slate-950/50 dark:text-cyan-100">
                            {service.service_type.replaceAll('_', ' ')}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              service.is_active
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                                : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {service.is_active ? 'Available' : 'Out of service'}
                          </span>
                        </div>
                        <h4 className="mt-2 text-sm font-semibold text-cyan-950 dark:text-cyan-50">
                          {service.title}
                        </h4>
                        {service.description && (
                          <p className="mt-1 line-clamp-3 text-xs leading-5 text-cyan-900/85 dark:text-cyan-100/85">
                            {service.description}
                          </p>
                        )}
                        <div className="mt-2 space-y-1 text-[11px] text-cyan-900/75 dark:text-cyan-100/75">
                          {service.organization_name && <p>{service.organization_name}</p>}
                          {service.price_note && <p>Price: {service.price_note}</p>}
                          {service.schedule_note && <p>Schedule: {service.schedule_note}</p>}
                          {service.contact_phone && <p>Phone: {service.contact_phone}</p>}
                          {service.contact_whatsapp && <p>WhatsApp: {service.contact_whatsapp}</p>}
                          {service.contact_email && <p>Email: {service.contact_email}</p>}
                        </div>
                      </article>
                    ))}
                  </div>
                </TrailContextSection>
              )}

    </>
  ) : null;

  return (
    <div className="container mx-auto px-3 py-5 pb-24 sm:px-4 sm:py-8 sm:pb-8">
      <div className="mb-4 sm:mb-5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleBackToTrails}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label="Back to trails"
            title="Back to trails"
          >
            <svg viewBox="0 0 20 20" className="h-5 w-5 fill-current" aria-hidden="true">
              <path d="M12.9 15.3a1 1 0 0 0 0-1.4L9 10l3.9-3.9a1 1 0 1 0-1.4-1.4l-4.6 4.6a1 1 0 0 0 0 1.4l4.6 4.6a1 1 0 0 0 1.4 0Z" />
            </svg>
          </button>
          <div
            role="toolbar"
            aria-label="Trail actions"
            className="ml-auto flex min-w-0 max-w-[calc(100vw_-_4rem)] items-center gap-2 overflow-x-auto pb-1 sm:max-w-none sm:flex-wrap sm:overflow-visible [&>*]:shrink-0"
          >
            {hasRightRail && (
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    className="group relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-100 dark:hover:bg-emerald-950/40"
                    aria-label="Ride support"
                    title="View local guides and services for this trail."
                  >
                    <svg viewBox="0 0 20 20" className="h-5 w-5 fill-current" aria-hidden="true">
                      <path d="M10 2.25A6.75 6.75 0 0 0 3.25 9v3.25A2.75 2.75 0 0 0 6 15h.5A1.5 1.5 0 0 0 8 13.5v-3A1.5 1.5 0 0 0 6.5 9H5.25a4.75 4.75 0 0 1 9.5 0H13.5a1.5 1.5 0 0 0-1.5 1.5v3a1.5 1.5 0 0 0 1.5 1.5h.8A3.5 3.5 0 0 1 11 17h-1a1 1 0 1 0 0 2h1a5.5 5.5 0 0 0 5.5-5.5V9A6.75 6.75 0 0 0 10 2.25Z" />
                    </svg>
                    <span className="pointer-events-none absolute right-0 top-12 z-20 hidden w-56 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs font-medium leading-5 text-slate-700 shadow-lg group-hover:block group-focus-visible:block dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                      View local guides and services for this trail.
                    </span>
                    <span className="absolute -right-1 -top-1 min-w-5 rounded-full border border-white bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white dark:border-slate-900">
                      {rideSupportCount}
                    </span>
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={8}
                    className="z-50 w-[min(92vw,400px)] overflow-hidden rounded-2xl border border-emerald-200 bg-white p-0 dark:border-emerald-900/60 dark:bg-slate-950"
                  >
                    <div className="border-b border-emerald-100 bg-emerald-50/80 px-4 py-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
                        Ride support
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-950 dark:text-slate-50">
                        Guides and services
                      </p>
                    </div>
                    <div className="max-h-[520px] space-y-3 overflow-y-auto p-3">
                      {rideSupportContent}
                    </div>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            )}
            <CampaignSupportDropdown campaigns={activeCampaigns} />
            <TrailAlertsDropdown updates={trailUpdates} />
            {youtubeEmbedUrl && (
              <Dialog.Root open={youtubeVideoOpen} onOpenChange={setYoutubeVideoOpen}>
                <Dialog.Trigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-3 text-sm font-semibold text-red-600 transition hover:border-red-300 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 dark:border-slate-700 dark:bg-slate-900 dark:text-red-400 dark:hover:border-red-800 dark:hover:bg-red-950/40"
                    aria-label="Watch trail video"
                    title="Watch trail video"
                  >
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                      <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1C24 15.9 24 12 24 12s0-3.9-.5-5.8ZM9.6 15.6V8.4l6.2 3.6-6.2 3.6Z" />
                    </svg>
                    <span>Trail video</span>
                  </button>
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-sm" />
                  <Dialog.Content className="fixed left-1/2 top-1/2 z-[80] w-[calc(100vw-1.5rem)] max-w-5xl -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-700 bg-slate-950 p-4 shadow-2xl sm:p-6">
                    <div className="mb-3 flex items-start justify-between gap-4">
                      <div>
                        <Dialog.Title className="text-lg font-bold text-white">{trail.name} trail video</Dialog.Title>
                        <Dialog.Description className="mt-1 text-sm text-slate-300">YouTube video for this trail.</Dialog.Description>
                      </div>
                      <Dialog.Close
                        aria-label="Close trail video"
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-600 text-xl leading-none text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300"
                      >
                        ×
                      </Dialog.Close>
                    </div>
                    {youtubeVideoOpen && (
                      <div className="aspect-video overflow-hidden rounded-xl bg-black">
                        <iframe
                          className="h-full w-full"
                          src={youtubeEmbedUrl}
                          title={`${trail.name} trail video`}
                          referrerPolicy="strict-origin-when-cross-origin"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                        />
                      </div>
                    )}
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>
            )}
            <button
              type="button"
              onClick={copyTrailLink}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-100"
              aria-label={shareCopied ? 'Trail link copied' : 'Share trail'}
              title={shareCopied ? 'Copied' : 'Share trail'}
            >
              {shareCopied ? (
                <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
                  <path
                    d="m4.5 10.3 3.4 3.4 7.6-7.8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : (
                <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
                  <path
                    d="M7.45 8.75 12.25 6M7.45 11.25l4.8 2.75"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                  <circle cx="5.5" cy="10" r="2.3" fill="currentColor" />
                  <circle cx="14.5" cy="4.75" r="2.3" fill="currentColor" />
                  <circle cx="14.5" cy="15.25" r="2.3" fill="currentColor" />
                </svg>
              )}
            </button>
            <button
              type="button"
              onClick={handleToggleSavedTrail}
              disabled={savedTrailMutation.isPending}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:cursor-wait disabled:opacity-60 ${
                savedTrailState?.saved
                  ? 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800 dark:border-emerald-400 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-400'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-100'
              }`}
              aria-label={savedTrailState?.saved ? 'Remove from saved trails' : 'Save trail'}
              title={
                savedTrailState?.saved
                  ? 'Remove from saved trails'
                  : currentUser
                    ? 'Save trail'
                    : 'Create an account to save trail'
              }
            >
              <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
                <path
                  d="M5.25 3.75A1.75 1.75 0 0 1 7 2h6a1.75 1.75 0 0 1 1.75 1.75v13.1a.65.65 0 0 1-1.02.54L10 14.9l-3.73 2.49a.65.65 0 0 1-1.02-.54V3.75Z"
                  fill={savedTrailState?.saved ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            {trailImages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setGalleryInitialIndex(0);
                  setGalleryModalOpen(true);
                }}
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                aria-label={`${trailImages.length} trail photo${trailImages.length === 1 ? '' : 's'}`}
                title={`${trailImages.length} trail photo${trailImages.length === 1 ? '' : 's'}`}
              >
                <svg viewBox="0 0 20 20" className="h-5 w-5 fill-current" aria-hidden="true">
                  <path d="M4.5 4A2.5 2.5 0 0 0 2 6.5v7A2.5 2.5 0 0 0 4.5 16h11a2.5 2.5 0 0 0 2.5-2.5v-7A2.5 2.5 0 0 0 15.5 4h-11Zm0 2h11a.5.5 0 0 1 .5.5v5.1l-2.2-2.2a1.5 1.5 0 0 0-2.1 0L9.9 11.2l-.7-.7a1.5 1.5 0 0 0-2.1 0L4 13.6V6.5a.5.5 0 0 1 .5-.5Zm9.25 1.25a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z" />
                </svg>
                <span className="absolute -right-1 -top-1 min-w-5 rounded-full border border-white bg-slate-700 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white dark:border-slate-900 dark:bg-slate-500">
                  {trailImages.length}
                </span>
              </button>
            )}
            <ThemedDropdown
              label="Actions"
              hideCaret
              triggerContent={
                <svg
                  viewBox="0 0 20 20"
                  aria-hidden="true"
                  className="h-5 w-5 fill-slate-800 dark:fill-slate-200"
                >
                  <circle cx="10" cy="4" r="1.6" />
                  <circle cx="10" cy="10" r="1.6" />
                  <circle cx="10" cy="16" r="1.6" />
                </svg>
              }
              triggerClassName="h-10 w-10 justify-center rounded-full border border-gray-300 bg-white px-0 py-0 text-xl font-bold text-slate-800 hover:bg-slate-100/70 focus-visible:ring-green-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800/60"
              items={trailActionItems}
            />
          </div>
        </div>
      </div>
      {isAdmin && (
        <input
          ref={fileInputRef}
          type="file"
          accept=".gpx"
          onChange={handleFileUpload}
          className="hidden"
        />
      )}
      {canUploadPhotos && (
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handlePhotoUpload}
          className="hidden"
        />
      )}

      {/* Floating Uploading Feedback */}
      {(photoUploading || uploading) && (
        <aside
          role="status"
          aria-live="polite"
          aria-label={photoUploading ? 'Uploading trail photos' : 'Uploading GPX route'}
          className="fixed bottom-6 right-6 z-50 animate-in fade-in slide-in-from-bottom-4 duration-300 pointer-events-auto"
        >
          <div className="flex items-center gap-3.5 rounded-2xl border border-emerald-400/40 bg-slate-950/95 px-5 py-3.5 text-white shadow-2xl backdrop-blur-md dark:border-emerald-500/50 dark:bg-slate-900/95">
            <div className="relative flex h-7 w-7 shrink-0 items-center justify-center">
              <span className="absolute h-full w-full animate-ping rounded-full bg-emerald-400/25" />
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-300/30 border-t-emerald-400" />
            </div>
            <div className="min-w-0 pr-1">
              <p className="text-xs font-bold text-white">
                {photoUploading
                  ? `Uploading ${photoUploadingCount > 1 ? `${photoUploadingCount} photos` : 'photo'}...`
                  : 'Uploading GPX route...'}
              </p>
              <p className="text-[11px] text-slate-300">
                {photoUploading
                  ? 'Optimizing and adding to trail gallery'
                  : 'Processing track coordinates'}
              </p>
            </div>
          </div>
        </aside>
      )}

      <section className="relative overflow-hidden rounded-3xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50 via-white to-lime-50 p-4 shadow-lg shadow-emerald-100/60 sm:p-5 dark:border-emerald-900/70 dark:from-emerald-950 dark:via-slate-950 dark:to-emerald-900/30 dark:shadow-emerald-950/30">
        <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-emerald-200/40 blur-3xl dark:bg-emerald-700/30" />
        <div className="pointer-events-none absolute -bottom-24 -left-20 h-60 w-60 rounded-full bg-lime-200/40 blur-3xl dark:bg-lime-700/20" />

        <div className="relative grid gap-5">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-emerald-200 bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:border-emerald-900 dark:bg-slate-900/60 dark:text-emerald-200">
                Nepal Trail Network
              </span>
              {trail.sport_type && (
                <span className="rounded-full border border-emerald-200 bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-700 dark:border-emerald-900 dark:bg-slate-900/60 dark:text-emerald-200">
                  {getSportLabel(trail.sport_type)}
                </span>
              )}
              {otherActivityLabels.length > 0 && (
                <span className="max-w-full break-words rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-semibold text-sky-800 dark:border-sky-900/70 dark:bg-sky-950/40 dark:text-sky-200">
                  Also suitable for {otherActivityLabels.join(' · ')}
                </span>
              )}
              {trail.status === 'pending' && (
                <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                  Pending
                </span>
              )}
              {trail.is_hazardous && (
                <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                  Hazardous
                </span>
              )}
              {hasRequestedTrail && (
                <span className="inline-flex items-center rounded-full border border-green-700 bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700 dark:border-green-800 dark:bg-green-950/30 dark:text-green-200">
                  Trail Requested
                </span>
              )}
            </div>

            <div className="mt-4 rounded-2xl border border-white/70 bg-white/80 p-4 shadow-sm backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/70">
              <div>
                <h1 className="text-balance break-words text-3xl font-extrabold leading-tight text-green-900 sm:text-4xl lg:text-5xl dark:text-green-100">
                  {trail.name}
                </h1>
                {primaryTrailOrganization && (
                  <a
                    href={`/organizations/${primaryTrailOrganization.organization_slug}`}
                    className="mt-3 inline-flex max-w-full items-center gap-2 rounded-full border border-emerald-200 bg-white/80 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:border-emerald-300 hover:bg-emerald-50 dark:border-emerald-900/60 dark:bg-slate-900/70 dark:text-emerald-100 dark:hover:border-emerald-700"
                    title={`${getTrailAttributionLabel(primaryTrailOrganization.relation_type)}: ${primaryTrailOrganization.organization_name}`}
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full border border-emerald-200 bg-white text-[9px] font-bold text-emerald-800 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-100">
                      {primaryTrailOrganization.organization_logo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={primaryTrailOrganization.organization_logo_url}
                          alt={primaryTrailOrganization.organization_name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        primaryTrailOrganization.organization_name.slice(0, 2).toUpperCase()
                      )}
                    </span>
                    <span className="truncate">
                      {getTrailAttributionLabel(primaryTrailOrganization.relation_type)}: {primaryTrailOrganization.organization_name}
                    </span>
                  </a>
                )}
                <p className="mt-2 text-sm text-gray-600 dark:text-slate-300">{trail.location}</p>
                <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
                  <button
                    type="button"
                    onClick={handleOpenReviewModal}
                    className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-lime-300 px-4 text-xs font-black text-emerald-950 shadow-sm transition hover:bg-lime-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 sm:w-auto"
                  >
                    Ridden this trail recently?
                  </button>
                  {canRequestTrail && (
                    hasRequestedTrail ? (
                      <span className="inline-flex min-h-11 items-center justify-center rounded-full border border-green-200 bg-green-50 px-4 text-xs font-bold text-green-800 dark:border-green-900/60 dark:bg-green-950/30 dark:text-green-200">
                        Ride request sent
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handlePlanRideWithExpert}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-emerald-700 px-4 text-xs font-black text-white shadow-sm transition hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-400 sm:w-auto"
                      >
                        <svg viewBox="0 0 20 20" className="h-4 w-4 fill-current" aria-hidden="true">
                          <path d="M10 2.5a5.5 5.5 0 0 0-5.5 5.5c0 4.18 5 8.96 5.21 9.16a.42.42 0 0 0 .58 0c.21-.2 5.21-4.98 5.21-9.16A5.5 5.5 0 0 0 10 2.5Zm0 7.7A2.2 2.2 0 1 1 10 5.8a2.2 2.2 0 0 1 0 4.4Z" />
                        </svg>
                        Plan with a guide
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>

        </div>
      </section>

      <div id="trail-map" className="relative mt-6 ml-[calc(50%-50vw)] w-screen scroll-mt-32 sm:ml-0 sm:w-auto sm:scroll-mt-28">
        <MapSection
          hasRoute={hasRoute}
          isRouteLoading={loadingTrailMap && !routeData}
          routeGeoJSON={routeGeoJSON}
          routeData={routeData}
          mapCenter={mapCenter}
          mapStyle={mapStyle}
          mapStyleMode={mapStyleMode}
          mapEngine={mapEngine}
          mapboxToken={mapboxToken}
          hideSwitchOnMobile={hideMapSwitchOnMobile}
          onMapEngineChange={setMapEngine}
          onStyleModeChange={setMapStyleMode}
          komootEmbedUrl={trail.komoot_embed_url || null}
          mapProvider={mapProvider}
          onMapProviderChange={setMapProvider}
        />
      </div>

      {!isAdmin && canManageTrail && (
        <section className="mt-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-gray-900 dark:text-slate-100">
                Safety Labels
              </h2>
              <p className="text-sm text-gray-600 dark:text-slate-300">
                Update safety labels and manage this trail.
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {TRAIL_SAFETY_OPTIONS.map((option) => {
              const selected = safetyDraft.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => toggleSafetyLabel(option.value)}
                  className={`rounded-full border px-3 py-1 text-sm ${
                    selected
                      ? 'border-amber-600 bg-amber-500 text-white'
                      : 'border-gray-300 bg-white text-gray-700 hover:border-amber-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <select
              value={trail.sport_type || 'mtb'}
              onChange={async (e) => {
                try {
                  await updateTrailMutation.mutateAsync({
                    sport_type: e.target.value as Trail['sport_type'],
                  });
                  setAdminMessage('Trail sport updated.');
                } catch (err) {
                  setAdminMessage(
                    err instanceof Error ? err.message : 'Failed to update sport type'
                  );
                }
              }}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {TRAIL_SPORTS.map((sport) => (
                <option key={sport.value} value={sport.value}>
                  {sport.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleSaveSafetyLabels}
              disabled={updateTrailMutation.isPending}
              className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {updateTrailMutation.isPending ? 'Saving...' : 'Save Labels'}
            </button>
            <button
              type="button"
              onClick={handleDeleteTrail}
              disabled={deleteTrailMutation.isPending || hideTrailMutation.isPending}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {deleteTrailMutation.isPending || hideTrailMutation.isPending
                ? 'Deleting...'
                : 'Delete Trail'}
            </button>
          </div>
          {adminMessage && (
            <p className="mt-2 text-sm text-gray-700 dark:text-slate-300">{adminMessage}</p>
          )}
        </section>
      )}

      <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(trail.distance_km || routeData?.totalDistance) && (
          <div className="flex min-h-[106px] items-center gap-4 rounded-2xl border border-gray-200 bg-white px-5 py-4 text-gray-900 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md sm:min-h-[126px] sm:px-6 sm:py-5 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
            <span className="rounded-full bg-emerald-100 p-3 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200">
              <svg viewBox="0 0 24 24" className="h-8 w-8" aria-hidden="true">
                <path
                  d="M4 12a8 8 0 1 1 16 0 8 8 0 0 1-16 0Zm8-6a6 6 0 0 0 0 12h.5v-6.2l3.6-2.4-.9-1.4-3.2 2.1H12V6Z"
                  fill="currentColor"
                />
              </svg>
            </span>
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
                Distance
              </p>
              <p className="text-lg font-semibold">
                {trail.distance_km != null
                  ? `${Number(trail.distance_km).toFixed(2)} km`
                  : routeData?.totalDistance != null
                    ? `${routeData.totalDistance.toFixed(2)} km`
                    : '—'}
              </p>
            </div>
          </div>
        )}
        {(trail.elevation_gain_m || routeData?.elevationGain) && (
          <div className="flex min-h-[106px] items-center gap-4 rounded-2xl border border-gray-200 bg-white px-5 py-4 text-gray-900 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md sm:min-h-[126px] sm:px-6 sm:py-5 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
            <span className="rounded-full bg-emerald-100 p-3 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200">
              <svg viewBox="0 0 24 24" className="h-8 w-8" aria-hidden="true">
                <path
                  d="M3 18h18l-6-10-4 6-3-4-5 8Zm9-8 2 3h-4l2-3Z"
                  fill="currentColor"
                />
              </svg>
            </span>
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
                Climb
              </p>
              <p className="text-lg font-semibold">
                {trail.elevation_gain_m != null
                  ? `+${Math.round(Number(trail.elevation_gain_m))} m`
                  : routeData?.elevationGain != null
                    ? `+${routeData.elevationGain.toFixed(0)} m`
                    : '—'}
              </p>
            </div>
          </div>
        )}
        {trail.estimated_time_hours && (
          <div className="flex min-h-[106px] items-center gap-4 rounded-2xl border border-gray-200 bg-white px-5 py-4 text-gray-900 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md sm:min-h-[126px] sm:px-6 sm:py-5 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
            <span className="rounded-full bg-emerald-100 p-3 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200">
              <svg viewBox="0 0 24 24" className="h-8 w-8" aria-hidden="true">
                <path
                  d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm1 5h-2v6l4.5 2.7 1-1.6-3.5-2.1V7Z"
                  fill="currentColor"
                />
              </svg>
            </span>
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
                Time
              </p>
              <p className="text-lg font-semibold">~{trail.estimated_time_hours} hrs</p>
            </div>
          </div>
        )}
        {trail.difficulty && (
          <div className="flex min-h-[106px] items-center gap-4 rounded-2xl border border-gray-200 bg-white px-5 py-4 text-gray-900 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md sm:min-h-[126px] sm:px-6 sm:py-5 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
            <span className="rounded-full bg-emerald-100 p-3 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200">
              <svg viewBox="0 0 24 24" className="h-8 w-8" aria-hidden="true">
                <path
                  d="M4 19h16l-6-10-4 6-3-4-3 8Zm9-7 2 3h-4l2-3Z"
                  fill="currentColor"
                />
              </svg>
            </span>
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
                Level
              </p>
              <p className="text-lg font-semibold">{getDifficultyLabel(trail.difficulty)}</p>
            </div>
          </div>
        )}
      </section>

      <p className="mt-2 flex items-center gap-1.5 text-xs text-gray-500 dark:text-slate-400">
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="currentColor" aria-hidden="true">
          <path d="M10 10a3.25 3.25 0 1 0 0-6.5A3.25 3.25 0 0 0 10 10Zm-6 6.25a6 6 0 0 1 12 0v.5H4v-.5Z" />
        </svg>
        <span>Trail added by <span className="font-medium text-gray-700 dark:text-slate-300">{trailContributorName}</span></span>
      </p>

      {loadSecondaryDetails && (
        <TrailWeatherForecast latitude={trail.latitude} longitude={trail.longitude} />
      )}

      {trail.description?.trim() && (
        <section
          id="route-guide"
          className="mt-4 scroll-mt-28 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
            Route guide
          </p>
          <p className="mt-2 text-sm leading-7 text-gray-700 dark:text-slate-200">
            {trail.description.trim()}
          </p>
        </section>
      )}

      {trailFieldNotes.length > 0 && (
        <section className="mt-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold text-gray-900 dark:text-slate-100">Trail information</h2>
          <dl className="mt-3 grid gap-4 sm:grid-cols-2">
            {trailFieldNotes.map((item) => (
              <div key={item.label}>
                <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
                  {item.label}
                </dt>
                <dd className="mt-1 whitespace-pre-line text-sm leading-6 text-gray-700 dark:text-slate-200">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {!!trail.safety_labels?.length && (
        <section className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/25">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
            Safety Recommendations
          </p>
          <p className="mt-1 text-sm text-emerald-950 dark:text-emerald-100">
            Review these before starting the route.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {trail.safety_labels.map((label) => (
              <div
                key={`${trail.id}-safe-${label}`}
                className="flex items-start gap-2 text-sm font-medium text-emerald-950 dark:text-emerald-100"
              >
                <span
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-300"
                  aria-hidden="true"
                />
                {getSafetyLabelText(label)}
              </div>
            ))}
          </div>
        </section>
      )}

      {rideNotes.length > 0 && (
        <section className="mt-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
                Ride Notes
              </p>
              <h2 className="mt-2 text-lg font-semibold text-gray-900 dark:text-white">
                Local notes for this trail
              </h2>
              <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">
                Trail guides, local notes, and updates connected to this route.
              </p>
            </div>
            <Link
              href="/ride-notes"
              className="text-xs font-bold text-emerald-800 underline underline-offset-4 hover:text-emerald-600 dark:text-lime-200 dark:hover:text-lime-100"
            >
              View all notes
            </Link>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {rideNotes.map((note) => (
              <a
                key={note.id}
                href={`/ride-notes/${note.slug}`}
                className="group rounded-xl border border-gray-200 bg-gray-50 p-4 transition hover:border-emerald-300 hover:bg-emerald-50/70 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/30"
              >
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-300">
                  {note.category.replace(/_/g, ' ')}
                </span>
                <h3 className="mt-2 line-clamp-2 text-sm font-black text-gray-950 group-hover:text-emerald-800 dark:text-slate-50 dark:group-hover:text-lime-200">
                  {note.title}
                </h3>
                {note.excerpt && (
                  <p className="mt-2 line-clamp-2 text-xs leading-5 text-gray-600 dark:text-slate-300">
                    {note.excerpt}
                  </p>
                )}
                {note.expert_name && (
                  <p className="mt-3 text-xs font-semibold text-gray-500 dark:text-slate-400">
                    By {note.expert_name}
                  </p>
                )}
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="mt-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
              Reviews
            </p>
            <h2 className="mt-2 text-lg font-semibold text-gray-900 dark:text-white">
              Trail ratings & feedback
            </h2>
            {reviewSummary.count > 0 ? (
              <div className="mt-2 flex items-center gap-3 text-sm text-gray-600 dark:text-slate-300">
                <span className="text-xl font-semibold text-gray-900 dark:text-white">
                  {reviewSummary.averageRating.toFixed(1)}
                </span>
                {renderStars(reviewSummary.averageRating)}
                <span>({reviewSummary.count} reviews)</span>
              </div>
            ) : !loadingReviews ? (
              <p className="mt-2 text-sm text-gray-600 dark:text-slate-300">No rider reviews yet.</p>
            ) : null}
          </div>
          <div className="mt-4 space-y-3">
            {loadingReviews ? (
              <p className="text-sm text-gray-500 dark:text-slate-300">Loading reviews...</p>
            ) : (
              reviewData?.reviews?.map((review) => (
                <div
                  key={review.id}
                  className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="h-9 w-9 overflow-hidden rounded-full border border-gray-200 bg-gray-100 text-xs font-semibold text-gray-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {review.reviewer_photo_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={review.reviewer_photo_url}
                            alt={review.reviewer_name || 'Reviewer'}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            {(review.reviewer_name || 'R').slice(0, 1).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900 dark:text-white">
                          {review.reviewer_name || 'Anonymous'}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-slate-400">
                          <DateText value={review.created_at} pattern="PPP" />
                        </p>
                      </div>
                    </div>
                    {renderStars(review.rating)}
                  </div>
                  {review.comment && (
                    <p className="mt-3 text-sm text-gray-700 dark:text-slate-200">{review.comment}</p>
                  )}
                </div>
              ))
            )}
          </div>
          {recentTrailFeedback.length > 0 && (
            <div className="mt-6 border-t border-gray-200 pt-4 dark:border-slate-800">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">Recent trail reports</h3>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {recentTrailFeedback.map((report) => (
                  <article key={report.id} className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-slate-700 dark:bg-slate-950/50">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-lime-200">
                        {report.report_type.replace('_', ' ')}
                      </span>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${report.status === 'verified' ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200' : 'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'}`}>
                        {report.status === 'verified' ? 'Verified' : 'Rider reported · unverified'}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700 dark:text-slate-200">{report.details}</p>
                    <p className="mt-2 text-xs text-gray-500 dark:text-slate-400">
                      {report.observed_at ? <>Observed <DateText value={report.observed_at} pattern="PPP" /> · </> : null}
                      Reported <DateText value={report.created_at} pattern="PPP" />
                    </p>
                  </article>
                ))}
              </div>
            </div>
          )}
        </section>



      <Dialog.Root
        open={requestModalOpen}
        onOpenChange={(open) => {
          setRequestModalOpen(open);
          if (!open) {
            setPreferredTime('');
            setOfferedPriceNpr('');
            setNearestPoint('');
            setNeedsPaidShuttle(false);
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/40" />
          <Dialog.Content className="fixed left-1/2 top-1/2 w-[90vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white p-6 shadow-xl">
            <Dialog.Title className="text-lg font-semibold text-gray-900">
              Request Trail Activity
            </Dialog.Title>
            <p className="mt-1 text-sm text-gray-600">
              {EXPERTS_BETA_ENABLED
                ? 'This sends your request to the team for planning. Add details to help coordination.'
                : 'This sends your request to a local guide and the platform team. Add details to help planning.'}
            </p>
            {requestMessage && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {requestMessage}
              </div>
            )}
            {!EXPERTS_BETA_ENABLED && (
              <div className="mt-4">
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Select local guide
                </label>
                <select
                  value={selectedExpertId}
                  onChange={(e) => setSelectedExpertId(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                >
                  <option value="">Choose a guide</option>
                  {requestExpertOptions.map((expert) => (
                    <option key={expert.id} value={expert.id}>
                      {expert.name || expert.email}
                      {associatedExpertIds.has(expert.id) ? ' — knows this trail' : ''}
                    </option>
                  ))}
                </select>
                {associatedExperts.length > 0 && (
                  <p className="mt-1 text-xs text-cyan-700">
                    Guides familiar with this trail are shown first.
                  </p>
                )}
              </div>
            )}
            <div className="mt-3">
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Preferred Date
              </label>
              <input
                type="date"
                value={preferredDate}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Preferred Time
                </label>
                <input
                  type="time"
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Offered Price (NPR)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={offeredPriceNpr}
                  onChange={(e) => setOfferedPriceNpr(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  placeholder="Optional"
                />
              </div>
            </div>
            <div className="mt-3">
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Nearest Point
              </label>
              <input
                type="text"
                value={nearestPoint}
                onChange={(e) => setNearestPoint(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                placeholder="e.g., Chobhar gate, near bus stop"
              />
            </div>
            <textarea
              value={requestDescription}
              onChange={(e) => setRequestDescription(e.target.value)}
              rows={4}
              className="mt-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              placeholder="Share key expectations: fitness level, pace, route preferences, safety needs, and any special requests."
            />
            {shuttleEligible && (
              <label className="mt-3 flex items-start gap-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                <input
                  type="checkbox"
                  checked={needsPaidShuttle}
                  onChange={(event) => setNeedsPaidShuttle(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-sky-300 text-sky-700 focus:ring-sky-500"
                />
                <span>I want to request a paid shuttle facility for this ride.</span>
              </label>
            )}
            <label className="mt-3 flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              <input
                type="checkbox"
                checked={requestAcceptTerms}
                onChange={(event) => setRequestAcceptTerms(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-emerald-300 text-emerald-700 focus:ring-emerald-500"
              />
              <span>
                I acknowledge outdoor activities involve risk and I agree to follow the
                guide’s safety instructions.
              </span>
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRequestModalOpen(false)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!EXPERTS_BETA_ENABLED && !selectedExpertId) {
                    setRequestMessage('Please select a local guide.');
                    return;
                  }
                  if (!preferredDate) {
                    setRequestMessage('Please select a preferred date.');
                    return;
                  }
                  if (!requestAcceptTerms) {
                    setRequestMessage('Please accept the risk acknowledgment.');
                    return;
                  }
                  try {
                    await requestTrailMutation.mutateAsync();
                  } catch (err) {
                    setRequestMessage(
                      err instanceof Error ? err.message : 'Failed to send request'
                    );
                  }
                }}
                disabled={requestTrailMutation.isPending || !requestAcceptTerms}
                className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-60"
              >
                {requestTrailMutation.isPending ? 'Sending...' : 'Send ride request'}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {canManageTrail && (
        <Dialog.Root open={coverModalOpen} onOpenChange={setCoverModalOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
            <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
              <Dialog.Title className="text-lg font-semibold text-gray-900 dark:text-slate-100">
                Change Cover Image
              </Dialog.Title>
              <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">
                Upload your own cover image for this trail.
              </p>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-slate-200">
                    Upload cover image
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleCoverUpload}
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:ring-2 focus:ring-green-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  {coverUploadBusy && (
                    <p className="mt-1 text-xs text-green-700 dark:text-green-300">Processing image...</p>
                  )}
                </div>
                {trail?.image_url && (
                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-2 dark:border-slate-700 dark:bg-slate-950/50">
                    <div className="relative h-36 overflow-hidden rounded-md">
                      <Image
                        src={trail.image_url}
                        alt={`${trail.name} cover preview`}
                        fill
                        unoptimized
                        sizes="(max-width: 768px) 92vw, 460px"
                        className="object-cover"
                      />
                    </div>
                  </div>
                )}
                {coverMessage && (
                  <p className="text-sm text-gray-700 dark:text-slate-200">{coverMessage}</p>
                )}
              </div>
              <div className="mt-5 flex justify-end">
                <Dialog.Close className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                  Close
                </Dialog.Close>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}

      <AppDialog
        open={reviewModalOpen}
        onOpenChange={(open) => {
          setReviewModalOpen(open);
          if (!open) {
            setFeedbackMessage(null);
            setReviewMessage(null);
          }
        }}
        title="Ridden this trail recently?"
        description="Help other riders with a review, a current condition report, or a suggested correction."
      >
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            setReviewMessage(null);
            setFeedbackMessage(null);
            if (feedbackType === 'review') {
              if (!canReviewTrail) {
                setReviewMessage('To leave a rating, join a ride on this trail first. You can still send a condition or route report.');
                return;
              }
              if (!reviewAcceptTerms) {
                setReviewMessage('Please accept the terms before submitting.');
                return;
              }
              await reviewMutation.mutateAsync({ rating: reviewRating, comment: reviewComment });
              setReviewMessage(existingReview ? 'Your review has been updated.' : 'Thanks. Your review has been shared.');
              return;
            }
            if (!currentUser) {
              setFeedbackMessage('Please sign in to send trail feedback.');
              return;
            }
            if (!reviewAcceptTerms) {
              setFeedbackMessage('Please accept the terms before submitting.');
              return;
            }
            if (['condition', 'hazard'].includes(feedbackType) && !feedbackObservedAt) {
              setFeedbackMessage('Add the date you observed this condition.');
              return;
            }
            if (feedbackType === 'route_correction' && !feedbackGpxFile) {
              setFeedbackMessage('Choose the corrected GPX file to continue.');
              return;
            }
            await feedbackReportMutation.mutateAsync();
          }}
          className="mt-4 grid gap-4"
        >
          <div>
            <label htmlFor="trail-feedback-type" className="mb-1 block text-sm font-semibold text-gray-800 dark:text-slate-100">What would you like to share?</label>
            <select
              id="trail-feedback-type"
              value={feedbackType}
              onChange={(event) => {
                setFeedbackType(event.target.value as typeof feedbackType);
                setFeedbackMessage(null);
                setReviewMessage(null);
              }}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="review">Review my ride</option>
              <option value="condition">Trail condition</option>
              <option value="hazard">Safety hazard</option>
              <option value="route_correction">Incorrect route / GPX</option>
              <option value="trail_details">Incorrect trail details</option>
            </select>
          </div>

          {feedbackType === 'review' ? (
            <>
              {!canReviewTrail && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
                  To leave a rating, join a ride on this trail first. Condition and route reports are open to any signed-in rider.
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor="trail-feedback-rating" className="text-sm font-semibold text-gray-800 dark:text-slate-100">Rating</label>
                <select
                  id="trail-feedback-rating"
                  value={reviewRating}
                  onChange={(event) => setReviewRating(Number(event.target.value))}
                  disabled={!canReviewTrail}
                  className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {[5, 4, 3, 2, 1].map((value) => <option key={`trail-rating-${value}`} value={value}>{value} star{value > 1 ? 's' : ''}</option>)}
                </select>
                {renderStars(reviewRating)}
              </div>
              <textarea
                value={reviewComment}
                onChange={(event) => setReviewComment(event.target.value)}
                rows={4}
                disabled={!canReviewTrail}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                placeholder="Share what riders should expect on this trail."
              />
            </>
          ) : (
            <>
              {['condition', 'hazard'].includes(feedbackType) && (
                <div>
                  <label htmlFor="trail-feedback-observed-at" className="mb-1 block text-sm font-semibold text-gray-800 dark:text-slate-100">When did you see it?</label>
                  <input id="trail-feedback-observed-at" type="date" value={feedbackObservedAt} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setFeedbackObservedAt(event.target.value)} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
                </div>
              )}
              {feedbackType === 'route_correction' && (
                <div>
                  <label htmlFor="trail-feedback-gpx" className="mb-1 block text-sm font-semibold text-gray-800 dark:text-slate-100">Corrected GPX route</label>
                  <input id="trail-feedback-gpx" type="file" accept=".gpx,application/gpx+xml" onChange={(event) => setFeedbackGpxFile(event.target.files?.[0] || null)} className="block w-full text-sm text-gray-700 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-100 file:px-3 file:py-2 file:font-semibold file:text-emerald-900 dark:text-slate-200 dark:file:bg-emerald-950/50 dark:file:text-emerald-100" />
                  <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">GPX up to 2 MB. It will be reviewed before it can replace the published route.</p>
                </div>
              )}
              <textarea
                value={feedbackDetails}
                onChange={(event) => setFeedbackDetails(event.target.value)}
                rows={4}
                minLength={10}
                maxLength={2000}
                required
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                placeholder={feedbackType === 'condition' ? 'Describe the current surface or trail access.' : feedbackType === 'hazard' ? 'Describe the hazard and where riders will encounter it.' : feedbackType === 'route_correction' ? 'What is wrong with the current route? Where should the corrected line go?' : 'Which trail detail is incorrect, and what should it say?'}
              />
            </>
          )}

          <label className="flex items-start gap-2 text-xs text-gray-700 dark:text-slate-300">
            <input type="checkbox" checked={reviewAcceptTerms} onChange={(event) => setReviewAcceptTerms(event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500" />
            <span>I agree to the <a href="/terms" className="font-semibold text-emerald-700 hover:underline">Terms &amp; Conditions</a> and <a href="/privacy" className="font-semibold text-emerald-700 hover:underline">Privacy Policy</a>.</span>
          </label>
          {(reviewMessage || feedbackMessage) && (
            <p role="status" className="text-sm text-emerald-800 dark:text-emerald-200">{reviewMessage || feedbackMessage}</p>
          )}
          <button
            type="submit"
            disabled={reviewMutation.isPending || feedbackReportMutation.isPending || !reviewAcceptTerms || (feedbackType === 'review' && !canReviewTrail)}
            className="w-full rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {reviewMutation.isPending || feedbackReportMutation.isPending ? 'Sending...' : feedbackType === 'review' ? existingReview ? 'Update Review' : 'Submit Review' : 'Send for Review'}
          </button>
        </form>
      </AppDialog>

      <Dialog.Root open={createEventOpen} onOpenChange={setCreateEventOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 h-[88vh] w-[96vw] max-w-6xl -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
              <Dialog.Title className="truncate pr-2 text-sm font-semibold text-gray-900">
                Create Event For This Trail
              </Dialog.Title>
              <Dialog.Close className="rounded border border-gray-300 px-3 py-1 text-xs text-gray-700 hover:bg-gray-50">
                Close
              </Dialog.Close>
            </div>
            <div className="h-[calc(88vh-52px)] overflow-y-auto p-4">
              <EventForm
                mode="create"
                lockTrailAndSport
                embedded
                initialUser={currentUser ?? null}
                prefillTrailId={trail.id}
                prefillTrail={trail}
                prefillSport={(trail.sport_type || 'mtb') as SportType}
                onCompleted={() => {
                  setCreateEventOpen(false);
                  showToast('Event Created', 'Your ride event has been published successfully.', 'success');
                }}
                onCancel={() => setCreateEventOpen(false)}
              />
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {isAdmin && (
        <Dialog.Root open={sportSafetyModalOpen} onOpenChange={setSportSafetyModalOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
            <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-xl -translate-x-1/2 -translate-y-1/2 rounded-xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
              <Dialog.Title className="text-lg font-semibold text-gray-900 dark:text-slate-100">
                Manage Sport & Safety
              </Dialog.Title>
              <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">
                Update trail sport type and safety labels.
              </p>
              <div className="mt-4">
                <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-slate-300">
                  Sport Type
                </label>
                <select
                  value={(sportTypeDraft || 'mtb') as string}
                  onChange={(e) => setSportTypeDraft(e.target.value as Trail['sport_type'])}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {TRAIL_SPORTS.map((sport) => (
                    <option key={sport.value} value={sport.value}>
                      {sport.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mt-4">
                <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-slate-300">
                  Safety Labels
                </label>
                <div className="flex flex-wrap gap-2">
                  {TRAIL_SAFETY_OPTIONS.map((option) => {
                    const selected = safetyDraft.includes(option.value);
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => toggleSafetyLabel(option.value)}
                        className={`rounded-full border px-3 py-1 text-sm ${
                          selected
                            ? 'border-amber-600 bg-amber-500 text-white'
                            : 'border-gray-300 bg-white text-gray-700 hover:border-amber-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <Dialog.Close className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                  Cancel
                </Dialog.Close>
                <button
                  type="button"
                  disabled={updateTrailMutation.isPending}
                  onClick={async () => {
                    try {
                      await updateTrailMutation.mutateAsync({
                        sport_type: sportTypeDraft || 'mtb',
                        safety_labels: safetyDraft,
                      });
                      setAdminMessage('Sport type and safety labels updated.');
                      setSportSafetyModalOpen(false);
                    } catch (err) {
                      setAdminMessage(
                        err instanceof Error ? err.message : 'Failed to update sport and safety.'
                      );
                    }
                  }}
                  className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-60"
                >
                  {updateTrailMutation.isPending ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}

      {isAdmin && (
        <AppDialog
          open={hazardModalOpen}
          onOpenChange={setHazardModalOpen}
          title="Manage Hazard Status"
          description="Mark this trail hazardous when conditions are unsafe."
          maxWidthClassName="max-w-xl"
        >
          <div className="mt-4">
            <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={hazardousDraft}
                onChange={(event) => setHazardousDraft(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-rose-600 focus:ring-rose-500"
              />
              <span>Flag this trail as hazardous</span>
            </label>
            <textarea
              value={hazardNoteDraft}
              onChange={(event) => setHazardNoteDraft(event.target.value)}
              rows={3}
              className="mt-3 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 focus:border-rose-400 focus:ring-2 focus:ring-rose-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              placeholder="Optional: brief hazard details (landslide, damaged bridge, heavy traffic)."
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setHazardousDraft(Boolean(trail.is_hazardous));
                  setHazardNoteDraft(trail.hazard_note || '');
                  setAdminMessage('Hazard status reset.');
                }}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Reset
              </button>
              <button
                type="button"
                disabled={updateTrailMutation.isPending}
                onClick={async () => {
                  try {
                    await updateTrailMutation.mutateAsync({
                      is_hazardous: hazardousDraft,
                      hazard_note: hazardNoteDraft.trim() || null,
                    });
                    setAdminMessage('Hazard status updated.');
                    setHazardModalOpen(false);
                  } catch (err) {
                    setAdminMessage(
                      err instanceof Error ? err.message : 'Failed to update hazard status.'
                    );
                  }
                }}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {updateTrailMutation.isPending ? 'Saving...' : 'Save Hazard Status'}
              </button>
            </div>
          </div>
        </AppDialog>
      )}

      <Dialog.Root
        open={replaceConfirmOpen}
        onOpenChange={(open) => {
          setReplaceConfirmOpen(open);
          if (!open) {
            setPendingGpxFile(null);
            if (fileInputRef.current) {
              fileInputRef.current.value = '';
            }
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/40" />
          <Dialog.Content className="fixed left-1/2 top-1/2 w-[90vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white p-6 shadow-xl">
            <Dialog.Title className="text-lg font-semibold text-gray-900">
              Replace Existing GPX?
            </Dialog.Title>
            <p className="mt-2 text-sm text-gray-600">
              A GPX route already exists. Uploading this file will replace the current route.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplaceConfirmOpen(false)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!pendingGpxFile) return;
                  setReplaceConfirmOpen(false);
                  await performRouteUpload(pendingGpxFile);
                  setPendingGpxFile(null);
                }}
                className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800"
              >
                Confirm Replace
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <TrailImageCarouselModal
        open={galleryModalOpen}
        onOpenChange={setGalleryModalOpen}
        trailName={trail.name}
        images={trailImages}
        initialIndex={galleryInitialIndex}
      />

      <AppDialog
        open={allAssociatedExpertsOpen}
        onOpenChange={setAllAssociatedExpertsOpen}
        title="Local guides for this trail"
        description="Compare guide profiles and choose who you’d like to ride with. Guides are listed alphabetically unless each has at least three reviews, when higher-rated guides appear first."
        maxWidthClassName="max-w-3xl"
      >
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {associatedExperts.map((expert) => {
            const initials =
              (expert.name || expert.email || 'Guide')
                .split(' ')
                .filter(Boolean)
                .slice(0, 2)
                .map((part) => part[0])
                .join('')
                .toUpperCase() || 'EX';
            return (
              <article key={`all-associated-${expert.id}`} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
                <a href={`/experts/${expert.id}`} className="block rounded-lg transition hover:bg-cyan-50/50 dark:hover:bg-cyan-950/20">
                  <div className="flex items-start gap-3">
                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-cyan-100 bg-cyan-50 text-sm font-semibold text-cyan-800 dark:border-cyan-900/60 dark:bg-cyan-950/50 dark:text-cyan-100">
                    {expert.profile_photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={expert.profile_photo_url}
                        alt={expert.name || 'Guide'}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        {initials}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="line-clamp-1 text-sm font-semibold text-gray-900 dark:text-white">
                      {expert.name || expert.email || 'Local guide'}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                      {expert.city || 'Kathmandu, Nepal'}
                      {expert.is_verified_expert ? '' : ' · Not verified for booking'}
                    </p>
                    {expert.is_verified_expert && (
                      <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">Verified guide</p>
                    )}
                    {(expert.review_count || 0) > 0 && (
                      <p className="mt-2 text-xs text-cyan-800 dark:text-cyan-200">
                        {Number(expert.average_rating || 0).toFixed(1)} rating · {expert.review_count} review
                        {expert.review_count === 1 ? '' : 's'}
                      </p>
                    )}
                    {(expert.review_count || 0) === 0 && (
                      <p className="mt-2 text-xs text-gray-500 dark:text-slate-400">No reviews yet</p>
                    )}
                  </div>
                  </div>
                </a>
                {expert.is_verified_expert && (
                  <button type="button" onClick={() => handleRequestGuidedRide(expert)} className="mt-3 w-full rounded-lg bg-cyan-700 px-3 py-2 text-xs font-bold text-white hover:bg-cyan-800">
                    Request guided ride
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </AppDialog>

      {trail && (
        <GuidedRideRequestDialog
          open={Boolean(guidedRideExpert)}
          onOpenChange={(open) => {
            if (!open) setGuidedRideExpert(null);
          }}
          trailId={trail.id}
          trailName={trail.name}
          expert={guidedRideExpert}
          onSubmitted={() => showToast('Request sent', 'The guide will reply with availability and a per-rider price.', 'success')}
        />
      )}

      <Toast.Provider swipeDirection="right">
        <Toast.Root
          open={toastOpen}
          onOpenChange={setToastOpen}
          className={`flex items-start gap-3 rounded-2xl border p-4 shadow-xl backdrop-blur-md transition-all ${
            toastType === 'error'
              ? 'border-rose-200 bg-rose-50/95 text-rose-950 dark:border-rose-900/60 dark:bg-slate-950 dark:text-rose-100'
              : toastType === 'success'
                ? 'border-emerald-200 bg-emerald-50/95 text-emerald-950 dark:border-emerald-900/60 dark:bg-slate-950 dark:text-emerald-100'
                : 'border-slate-200 bg-white/95 text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100'
          }`}
        >
          <div className="mt-0.5 shrink-0">
            {toastType === 'error' ? (
              <svg className="h-5 w-5 text-rose-600 dark:text-rose-400" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM8.28 7.22a.75.75 0 0 0-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 1 0 1.06 1.06L10 11.06l1.72 1.72a.75.75 0 1 0 1.06-1.06L11.06 10l1.72-1.72a.75.75 0 0 0-1.06-1.06L10 8.94 8.28 7.22Z" clipRule="evenodd" />
              </svg>
            ) : toastType === 'success' ? (
              <svg className="h-5 w-5 text-emerald-600 dark:text-emerald-400" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clipRule="evenodd" />
              </svg>
            ) : (
              <svg className="h-5 w-5 text-sky-600 dark:text-sky-400" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .247.25v3.25a.75.75 0 0 0 1.5 0v-3.5A1.75 1.75 0 0 0 9.25 9H9Z" clipRule="evenodd" />
              </svg>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <Toast.Title className="text-sm font-bold">
              {toastTitle}
            </Toast.Title>
            {toastDescription && (
              <Toast.Description className="mt-0.5 text-xs opacity-90">
                {toastDescription}
              </Toast.Description>
            )}
            {toastAction && (
              <Toast.Action asChild altText={toastAction.label}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    toastAction.onClick();
                  }}
                  className="mt-2 inline-flex items-center rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-95 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-400"
                >
                  {toastAction.label}
                </button>
              </Toast.Action>
            )}
          </div>
          <Toast.Close className="ml-2 -mr-1 -mt-1 rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200">
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 1.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </Toast.Close>
        </Toast.Root>
        <Toast.Viewport className="fixed bottom-4 right-4 z-50 flex max-w-[420px] flex-col gap-2 p-2" />
      </Toast.Provider>

    </div>
  );
};

export default TrailPageClient;
