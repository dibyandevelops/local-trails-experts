'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Bike,
  ArrowUpRight,
  Check,
  CircleAlert,
  CircleDollarSign,
  CircleDot,
  Footprints,
  Hammer,
  Heart,
  MapPinned,
  Mountain,
  PersonStanding,
  Route,
  Shield,
  Share2,
  Star,
} from 'lucide-react';
import { Trail } from '@/types';
import { getSportLabel } from '@/services/constants/sports';
import { getDifficultyLabel, normalizeDifficulty } from '@/services/constants/difficulty';
import TrailImagePlaceholder from '@/components/ui/trail-image-placeholder';
import { getTrailAttributionChipClass, getTrailAttributionLabel } from '@/lib/trail-attribution';

export type TrailCardProps = Trail & {
  detailsHref?: string;
  showViewTrailOption?: boolean;
  onBeforeNavigate?: () => void;
  onOpenImageGallery?: () => void;
  hideLoading?: boolean;
  unhideLoading?: boolean;
  deleteLoading?: boolean;
  editLoading?: boolean;
  onEdit?: () => void;
  isRequested?: boolean;
  onRequestTrail?: () => void;
  onCancelRequest?: () => void;
  isAssociatedToExpert?: boolean;
  associationLoading?: boolean;
  onAssociateTrail?: () => void;
  onRemoveAssociation?: () => void;
  isSaved?: boolean;
  saveLoading?: boolean;
  onToggleSaved?: () => void;
};

const toFiniteNumber = (value: unknown) => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const dataLabelClass =
  'text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400';
const dataValueClass = 'mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100';

const getSportIconNode = (sportType: string | null | undefined) => {
  const commonProps = { className: 'h-3 w-3', strokeWidth: 2.2, 'aria-hidden': true as const };
  switch (sportType) {
    case 'hiking':
      return <PersonStanding {...commonProps} />;
    case 'trail_running':
      return <Footprints {...commonProps} />;
    case 'local_tour':
      return <MapPinned {...commonProps} />;
    case 'road_cycling':
    case 'gravel_rides':
      return <Route {...commonProps} />;
    case 'xc_trails':
      return <CircleDot {...commonProps} />;
    case 'devotion_trail_rides':
      return <Mountain {...commonProps} />;
    case 'downhill_mtb':
    case 'enduro_mtb':
    case 'mtb':
      return <Bike {...commonProps} />;
    default:
      return <Shield {...commonProps} />;
  }
};

export const TrailCard: React.FunctionComponent<TrailCardProps> = (trail) => {
  const detailsHref = trail.detailsHref || `/trails/${trail.slug || trail.id}`;
  const difficulty = normalizeDifficulty(trail.difficulty);
  const [shareState, setShareState] = React.useState<'idle' | 'copied' | 'error'>('idle');

  const images = React.useMemo(() => {
    const list = [
      ...(Array.isArray(trail.trail_images) ? trail.trail_images : []),
      trail.image_url,
    ].filter((value): value is string => Boolean(value));
    return Array.from(new Set(list));
  }, [trail.trail_images, trail.image_url]);

  const primaryImage = images[0] || null;
  const imageCount = Math.max(0, Number(trail.trail_image_count ?? images.length));
  const distanceKmRaw = toFiniteNumber(trail.distance_km);
  const distanceKm = distanceKmRaw != null && distanceKmRaw > 0 ? distanceKmRaw : null;

  const estimatedHoursRaw = toFiniteNumber(trail.estimated_time_hours);
  const estimatedHours =
    estimatedHoursRaw != null && estimatedHoursRaw > 0 ? estimatedHoursRaw : null;

  const elevationGainMRaw = toFiniteNumber(trail.elevation_gain_m);
  const elevationGainM =
    elevationGainMRaw != null && elevationGainMRaw > 0 ? elevationGainMRaw : null;

  const ratingRaw = toFiniteNumber(trail.average_rating);
  const ratingValue = ratingRaw != null && (trail.review_count || 0) > 0 ? ratingRaw : null;
  const ratingDisplay = ratingValue ?? 5;
  const ratingCount = trail.review_count || 0;
  const hasTrailBuilder =
    Boolean(trail.built_by_org_name || trail.maintained_by_org_name || trail.verified_by_org_name) ||
    (trail.trail_builder_count || 0) > 0;
  const primaryTrailBuilder = trail.built_by_org_name
    ? { relation: 'built_by' as const, name: trail.built_by_org_name }
    : trail.maintained_by_org_name
      ? { relation: 'maintained_by' as const, name: trail.maintained_by_org_name }
      : trail.verified_by_org_name
        ? { relation: 'verified_by' as const, name: trail.verified_by_org_name }
        : null;

  const copyToClipboard = React.useCallback(async (value: string) => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
    const textArea = document.createElement('textarea');
    textArea.value = value;
    textArea.setAttribute('readonly', '');
    textArea.style.position = 'absolute';
    textArea.style.left = '-9999px';
    document.body.appendChild(textArea);
    textArea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textArea);
    return copied;
  }, []);

  const handleShare = React.useCallback(async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (typeof window === 'undefined') return;
    const shareUrl = detailsHref.startsWith('http')
      ? detailsHref
      : `${window.location.origin}${detailsHref}`;
    const shareData = {
      title: trail.name,
      text: `Check out this trail: ${trail.name}`,
      url: shareUrl,
    };

    try {
      const copied = await copyToClipboard(shareUrl);
      if (copied) {
        setShareState('copied');
        window.setTimeout(() => setShareState('idle'), 1500);
        return;
      }
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
      setShareState('error');
      window.setTimeout(() => setShareState('idle'), 1500);
    } catch {
      setShareState('error');
      window.setTimeout(() => setShareState('idle'), 1500);
    }
  }, [copyToClipboard, detailsHref, trail.name]);

  const difficultyClass = difficulty === 'novice'
    ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-200'
    : difficulty === 'easy'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200'
      : difficulty === 'moderate'
        ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
        : difficulty === 'expert'
          ? 'bg-fuchsia-50 text-fuchsia-700 dark:bg-fuchsia-950/40 dark:text-fuchsia-200'
          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-200';

  return (
    <article
      className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-[transform,border-color,box-shadow] duration-300 hover:border-emerald-300 hover:shadow-lg motion-safe:md:hover:-translate-y-1 motion-reduce:transition-none focus-within:ring-2 focus-within:ring-green-500 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-emerald-700"
      aria-label={trail.name}
    >
      <Link
        href={detailsHref}
        onClick={() => trail.onBeforeNavigate?.()}
        aria-label={`View details for ${trail.name}`}
        className="absolute inset-0 z-10 rounded-2xl focus:outline-none"
      >
        <span className="sr-only">View details</span>
      </Link>

      <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-950">
        {primaryImage ? (
          <Image
            src={primaryImage}
            alt=""
            fill
            className="object-cover object-center motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.025]"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            quality={85}
            loading="lazy"
          />
        ) : (
          <TrailImagePlaceholder className="h-full w-full" />
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={'rounded px-2 py-1 text-[11px] font-semibold ' + difficultyClass}>
            {getDifficultyLabel(trail.difficulty)}
          </span>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{trail.location}</span>
          {trail.is_hazardous && (
            <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
              <CircleAlert className="h-3.5 w-3.5" aria-hidden="true" /> Hazard
            </span>
          )}
        </div>

        <div>
          <h3 className="line-clamp-2 text-lg font-bold leading-snug tracking-tight text-slate-900 dark:text-slate-100">
            {trail.name}
          </h3>
          {trail.description && (
            <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {trail.description}
            </p>
          )}
        </div>

        <div className="mt-auto grid grid-cols-3 divide-x divide-slate-200 border-y border-slate-200 py-3 dark:divide-slate-700 dark:border-slate-700">
          <div className="pr-2">
            <p className={dataLabelClass}>Distance</p>
            <p className={dataValueClass}>{distanceKm != null ? `${distanceKm.toFixed(1)} km` : '—'}</p>
          </div>
          <div className="px-2">
            <p className={dataLabelClass}>Elevation</p>
            <p className={dataValueClass}>{elevationGainM != null ? `${Math.round(elevationGainM)} m` : '—'}</p>
          </div>
          <div className="pl-2">
            <p className={dataLabelClass}>Time</p>
            <p className={dataValueClass}>{estimatedHours != null ? `~${estimatedHours} h` : '—'}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          {trail.sport_type && (
            <span className="inline-flex items-center gap-1">
              {getSportIconNode(trail.sport_type)} {getSportLabel(trail.sport_type)}
            </span>
          )}
          {primaryTrailBuilder ? (
            <span className={`inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-1 ${getTrailAttributionChipClass(primaryTrailBuilder.relation)}`}>
              <Hammer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{getTrailAttributionLabel(primaryTrailBuilder.relation)}: {primaryTrailBuilder.name}</span>
            </span>
          ) : hasTrailBuilder ? (
            <span className="inline-flex items-center gap-1"><Hammer className="h-3.5 w-3.5" aria-hidden="true" /> Trail builder</span>
          ) : null}
          {(trail.associated_expert_count || 0) > 0 && <span>Guide</span>}
          {(trail.campaign_count || 0) > 0 && <span className="inline-flex items-center gap-1"><CircleDollarSign className="h-3.5 w-3.5" aria-hidden="true" /> Campaign</span>}
          {imageCount > 1 && <span>{imageCount} photos</span>}
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            View trail <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="relative z-20 flex items-center gap-1">
            {ratingValue != null && (
              <span className="mr-1 inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300" title={`${ratingCount} reviews`}>
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                {ratingDisplay.toFixed(1)}
              </span>
            )}
            {trail.onToggleSaved && (
              <button
                type="button"
                onClick={(event) => { event.preventDefault(); event.stopPropagation(); trail.onToggleSaved?.(); }}
                disabled={trail.saveLoading}
                aria-label={trail.isSaved ? 'Remove from saved trails' : 'Save trail'}
                aria-pressed={Boolean(trail.isSaved)}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-60 ${trail.isSaved
                  ? 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
                  : 'border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-rose-950/40'}`}
              >
                <Heart className="h-4 w-4" fill={trail.isSaved ? 'currentColor' : 'none'} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={handleShare}
              aria-label="Share trail"
              title={shareState === 'copied' ? 'Link copied' : shareState === 'error' ? 'Unable to share' : 'Share'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {shareState === 'copied' ? <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                : shareState === 'error' ? <CircleAlert className="h-4 w-4 text-rose-600" aria-hidden="true" />
                  : <Share2 className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};

export default TrailCard;
