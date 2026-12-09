'use client';

import { ChangeEventHandler, useMemo, useState } from 'react';
import { SubmitHandler, useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import type { Difficulty, SportType, TrailSuitability, UserRole } from '@/types';
import { TRAIL_SAFETY_OPTIONS, TrailSafetyLabel } from '@/lib/trail-safety';
import { DEFAULT_TRAIL_SPORT, TRAIL_SPORTS } from '@/services/constants/sports';
import { TRAIL_DIFFICULTY_OPTIONS } from '@/services/constants/difficulty';
import { normalizeTrailSuitability, TRAIL_SUITABILITY_OPTIONS } from '@/lib/trail-suitability';
import { apiClient } from '@/services/api/client';
import { ApiPath } from '@/services/api/paths';
import { isYouTubeVideoUrlValid, normalizeYouTubeVideoUrl } from '@/lib/youtube-video';
import TrailContentFields, { type TrailContentValues } from './trail-content-fields';

type TrailCreateForm = {
  name: string;
  description: string;
  difficulty: Difficulty;
  sport_type: SportType;
  suitable_activities: TrailSuitability[];
  location: string;
  distance_km: string;
  elevation_gain_m: string;
  estimated_time_hours: string;
  image_url: string;
  komoot_embed_url: string;
  youtube_video_url: string;
  safety_labels: TrailSafetyLabel[];
  how_to_get_there: string;
  water_stops: string;
  repair_stops: string;
  best_season: string;
  last_verified_at: string;
  acceptTerms: boolean;
};

const INITIAL_FORM: TrailCreateForm = {
  name: '',
  description: '',
  difficulty: 'easy',
  sport_type: DEFAULT_TRAIL_SPORT,
  suitable_activities: [],
  location: '',
  distance_km: '',
  elevation_gain_m: '',
  estimated_time_hours: '',
  image_url: '',
  komoot_embed_url: '',
  youtube_video_url: '',
  safety_labels: [],
  how_to_get_there: '',
  water_stops: '',
  repair_stops: '',
  best_season: '',
  last_verified_at: '',
  acceptTerms: false,
};

type Props = {
  userRole: UserRole;
  onSuccess?: (data: { trail: { id: string }; requiresApproval?: boolean }) => void;
  submitLabel?: string;
  compact?: boolean;
};

function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

function normalizeKomootEmbedInput(input: string) {
  const raw = input.trim();
  if (!raw) return '';
  if (raw.includes('<iframe')) {
    const match = raw.match(/src=["']([^"']+)["']/i);
    return match?.[1]?.trim() || '';
  }
  return raw;
}

function isKomootEmbedUrl(url: string) {
  return /komoot\.com/i.test(url) && /embed/i.test(url);
}

export default function TrailSubmissionForm({
  userRole,
  onSuccess,
  submitLabel = 'Upload Trails',
  compact = false,
}: Props) {
  const [submitting, setSubmitting] = useState(false);
  const [parsingGpx, setParsingGpx] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [gpxFile, setGpxFile] = useState<File | null>(null);
  const [trailImages, setTrailImages] = useState<string[]>([]);
  const [isDraggingGpx, setIsDraggingGpx] = useState(false);
  const [isDraggingImages, setIsDraggingImages] = useState(false);

  const isAdmin = userRole === 'admin';

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<TrailCreateForm>({
    defaultValues: INITIAL_FORM,
  });

  const values = watch();

  const parsedPayload = useMemo(
    () => ({
      name: values.name.trim(),
      description: values.description.trim(),
      difficulty: values.difficulty,
      sport_type: values.sport_type,
      suitable_activities: normalizeTrailSuitability(values.suitable_activities).filter(
        (activity) => activity !== values.sport_type
      ),
      location: values.location.trim(),
      distance_km: values.distance_km.trim(),
      elevation_gain_m: values.elevation_gain_m.trim(),
      estimated_time_hours: values.estimated_time_hours.trim(),
      image_url: values.image_url.trim(),
      komoot_embed_url: normalizeKomootEmbedInput(values.komoot_embed_url),
      youtube_video_url: normalizeYouTubeVideoUrl(values.youtube_video_url) || '',
      safety_labels: isAdmin ? values.safety_labels : undefined,
    }),
    [values, isAdmin]
  );

  const canGenerateDescription =
    Boolean(parsedPayload.name) &&
    Boolean(parsedPayload.location) &&
    Boolean(parsedPayload.sport_type) &&
    Boolean(parsedPayload.difficulty);

  const komootPreviewUrl = normalizeKomootEmbedInput(values.komoot_embed_url || '');
  const komootLooksValid = komootPreviewUrl
    ? isKomootEmbedUrl(komootPreviewUrl)
    : true;
  const youtubeLooksValid = isYouTubeVideoUrlValid(values.youtube_video_url || '');

  const parseGpxMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('gpx_file', file);
      const { data } = await apiClient.post('/api/trails/parse-gpx', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return data as {
        distance_km?: number;
        elevation_gain_m?: number;
        estimated_time_hours?: number;
      };
    },
  });

  const submitTrailMutation = useMutation({
    mutationFn: async (payload: FormData) => {
      const { data } = await apiClient.post(ApiPath.Trails, payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return data as { trail: { id: string }; requiresApproval?: boolean };
    },
  });

  const generateDescriptionMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: values.name,
        location: values.location,
        sport_type: values.sport_type,
        difficulty: values.difficulty,
        distance_km: values.distance_km,
        elevation_gain_m: values.elevation_gain_m,
        estimated_time_hours: values.estimated_time_hours,
      };
      const delays = [700, 1400, 2200];
      for (let attempt = 0; attempt <= delays.length; attempt += 1) {
        try {
          const { data } = await apiClient.post('/api/ai/trail-description', payload);
          return data as { description?: string; source?: string };
        } catch (err) {
          const status = (err as any)?.response?.status;
          if (status === 429 && attempt < delays.length) {
            await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
            continue;
          }
          throw err;
        }
      }
      return { description: '' };
    },
    onSuccess: (data) => {
      if (data?.description) {
        setValue('description', data.description, { shouldDirty: true });
      } else {
        setError('AI did not return a description.');
      }
    },
    onError: (err: any) => {
      if (err?.response?.status === 429) {
        setError('AI rate limit hit. Please wait a moment and try again.');
        return;
      }
      const serverMessage = err?.response?.data?.error;
      setError(
        typeof serverMessage === 'string' && serverMessage.trim()
          ? serverMessage
          : 'Failed to generate description. Please check the server AI configuration.'
      );
    },
  });

  const toggleSafetyLabel = (value: TrailSafetyLabel) => {
    const selected = values.safety_labels || [];
    setValue(
      'safety_labels',
      selected.includes(value)
        ? selected.filter((label) => label !== value)
        : [...selected, value],
      { shouldDirty: true }
    );
  };

  const processGpxFile = async (file: File | null) => {
    setGpxFile(file);
    setError(null);
    setNotice(null);
    setValue('distance_km', '');
    setValue('elevation_gain_m', '');
    setValue('estimated_time_hours', '');

    if (!file) return;

    const fileBaseName = file.name.replace(/\.gpx$/i, '').trim();
    if (fileBaseName) {
      setValue('name', fileBaseName, { shouldDirty: true });
    }

    setParsingGpx(true);
    try {
      const data = await parseGpxMutation.mutateAsync(file);

      setValue('distance_km', String(data.distance_km ?? ''));
      setValue('elevation_gain_m', String(data.elevation_gain_m ?? ''));
      setValue('estimated_time_hours', String(data.estimated_time_hours ?? ''));
    } catch {
      setError('Failed to parse GPX file');
    } finally {
      setParsingGpx(false);
    }
  };

  const handleGpxChange: ChangeEventHandler<HTMLInputElement> = async (event) => {
    const file = event.target.files?.[0] || null;
    await processGpxFile(file);
  };

  const getGpxFileFromDrop = (items: FileList | null) => {
    if (!items || items.length === 0) return null;
    const file = items[0];
    if (!file) return null;
    const isGpx = file.name.toLowerCase().endsWith('.gpx');
    return isGpx ? file : null;
  };

  const handleTrailImagesChange: ChangeEventHandler<HTMLInputElement> = async (
    event
  ) => {
    const files = Array.from(event.target.files || []);
    await processTrailImages(files);
  };

  const processTrailImages = async (files: File[]) => {
    if (files.length === 0) {
      setTrailImages([]);
      return;
    }

    try {
      const images = await Promise.all(files.map((file) => fileToDataUrl(file)));
      setTrailImages(images);
      if (!values.image_url && images[0]) {
        setValue('image_url', images[0]);
      }
    } catch {
      setError('Failed to process trail images');
    }
  };

  const getImageFilesFromDrop = (items: FileList | null) => {
    if (!items || items.length === 0) return [];
    return Array.from(items).filter((file) => file.type.startsWith('image/'));
  };

  const onSubmit: SubmitHandler<TrailCreateForm> = async () => {
    if (!gpxFile) {
      setError('GPX file is required.');
      return;
    }
    if (parsingGpx) {
      setError('Please wait until GPX parsing is complete.');
      return;
    }
    if (!youtubeLooksValid) {
      setError('Enter a valid YouTube video URL or embed link.');
      return;
    }

    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('name', parsedPayload.name);
      formData.append('description', parsedPayload.description);
      formData.append('difficulty', parsedPayload.difficulty);
      formData.append('sport_type', parsedPayload.sport_type);
      formData.append('suitable_activities', JSON.stringify(parsedPayload.suitable_activities));
      formData.append('location', parsedPayload.location);
      formData.append('distance_km', parsedPayload.distance_km);
      formData.append('elevation_gain_m', parsedPayload.elevation_gain_m);
      formData.append('estimated_time_hours', parsedPayload.estimated_time_hours);
      formData.append('image_url', parsedPayload.image_url);
      formData.append('komoot_embed_url', parsedPayload.komoot_embed_url);
      formData.append('youtube_video_url', parsedPayload.youtube_video_url);
      formData.append('how_to_get_there', values.how_to_get_there.trim());
      formData.append('water_stops', values.water_stops.trim());
      formData.append('repair_stops', values.repair_stops.trim());
      formData.append('best_season', values.best_season.trim());
      formData.append('last_verified_at', values.last_verified_at || '');
      formData.append('trail_images', JSON.stringify(trailImages));
      formData.append('gpx_file', gpxFile);

      if (isAdmin) {
        formData.append(
          'safety_labels',
          JSON.stringify(parsedPayload.safety_labels || [])
        );
      }

      const data = await submitTrailMutation.mutateAsync(formData);

      setNotice(
        data.requiresApproval
          ? 'Trail submitted. Waiting for admin approval.'
          : 'Trail created successfully.'
      );
      reset(INITIAL_FORM);
      setGpxFile(null);
      setTrailImages([]);
      onSuccess?.(data);
    } catch {
      setError('Failed to submit trail');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = compact
    ? 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-green-500'
    : 'w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-green-500';

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {error && (
        <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
          {notice}
        </div>
      )}

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setIsDraggingGpx(true);
        }}
        onDragLeave={() => setIsDraggingGpx(false)}
        onDrop={async (event) => {
          event.preventDefault();
          setIsDraggingGpx(false);
          const file = getGpxFileFromDrop(event.dataTransfer.files);
          if (!file) {
            setError('Please drop a valid .gpx file.');
            return;
          }
          await processGpxFile(file);
        }}
        className={`rounded-lg border-2 border-dashed px-3 py-3 ${
          isDraggingGpx ? 'border-green-500 bg-green-50' : 'border-gray-200'
        }`}
      >
        <label htmlFor="trail-gpx" className="mb-1 block text-sm font-medium text-gray-700">
          GPX File
        </label>
        <input
          id="trail-gpx"
          type="file"
          accept=".gpx"
          required
          onChange={handleGpxChange}
          className={inputClass}
        />
        <p className="mt-1 text-xs text-gray-500">
          Drag & drop a GPX file here or click to upload.
        </p>
        {parsingGpx && <p className="text-xs text-green-700 mt-1">Parsing GPX...</p>}
      </div>

      <div>
        <label htmlFor="trail-name" className="mb-1 block text-sm font-medium text-gray-700">
          Trail Name
        </label>
        <input
          id="trail-name"
          {...register('name', { required: true })}
          className={inputClass}
          placeholder="Trail name"
        />
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <label htmlFor="trail-description" className="block text-sm font-medium text-gray-700">
            Description
          </label>
          <button
            type="button"
            onClick={() => generateDescriptionMutation.mutate()}
            disabled={!canGenerateDescription || generateDescriptionMutation.isPending}
            className="text-xs font-semibold text-green-700 hover:text-green-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {generateDescriptionMutation.isPending ? 'Generating...' : 'Generate with AI'}
          </button>
        </div>
        <textarea
          id="trail-description"
          rows={3}
          {...register('description')}
          className={inputClass}
          placeholder="Trail description"
        />
        {!canGenerateDescription && (
          <p className="mt-1 text-xs text-gray-500">
            Fill in trail name, location, sport type, and difficulty to enable AI.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label htmlFor="trail-difficulty" className="mb-1 block text-sm font-medium text-gray-700">
            Difficulty
          </label>
          <select id="trail-difficulty" {...register('difficulty')} className={inputClass}>
            {TRAIL_DIFFICULTY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="trail-sport" className="mb-1 block text-sm font-medium text-gray-700">
            Sport Type
          </label>
          <select id="trail-sport" {...register('sport_type')} className={inputClass}>
            {TRAIL_SPORTS.map((sport) => (
              <option key={sport.value} value={sport.value}>
                {sport.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <fieldset className="rounded-xl border border-gray-200 p-3 dark:border-slate-700">
        <legend className="px-1 text-sm font-medium text-gray-700 dark:text-slate-200">
          Also suitable for
        </legend>
        <p className="mb-3 text-xs text-gray-500 dark:text-slate-400">
          Select activities confirmed suitable and allowed on this trail. Dirt bike riding requires confirmed motorized access.
        </p>
        <div className="flex flex-wrap gap-2">
          {TRAIL_SUITABILITY_OPTIONS.filter((option) => option.value !== values.sport_type).map((option) => {
            const selected = values.suitable_activities || [];
            const checked = selected.includes(option.value);
            return (
              <label
                key={option.value}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-sm ${checked ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-lime-500 dark:bg-emerald-950/40 dark:text-lime-100' : 'border-gray-300 text-gray-700 dark:border-slate-700 dark:text-slate-200'}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(event) => {
                    const next = event.target.checked
                      ? [...selected, option.value]
                      : selected.filter((activity) => activity !== option.value);
                    setValue('suitable_activities', normalizeTrailSuitability(next), { shouldDirty: true });
                  }}
                  className="h-4 w-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-500"
                />
                {option.label}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <label htmlFor="trail-location" className="mb-1 block text-sm font-medium text-gray-700">
          Location
        </label>
        <input
          id="trail-location"
          {...register('location', { required: true })}
          className={inputClass}
          placeholder="City / region"
        />
      </div>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setIsDraggingImages(true);
        }}
        onDragLeave={() => setIsDraggingImages(false)}
        onDrop={async (event) => {
          event.preventDefault();
          setIsDraggingImages(false);
          const files = getImageFilesFromDrop(event.dataTransfer.files);
          if (files.length === 0) {
            setError('Please drop image files only.');
            return;
          }
          await processTrailImages(files);
        }}
        className={`rounded-lg border-2 border-dashed px-3 py-3 ${
          isDraggingImages ? 'border-green-500 bg-green-50' : 'border-gray-200'
        }`}
      >
        <label htmlFor="trail-pictures" className="mb-1 block text-sm font-medium text-gray-700">
          Trail Pictures
        </label>
        <input
          id="trail-pictures"
          type="file"
          accept="image/*"
          multiple
          onChange={handleTrailImagesChange}
          className={inputClass}
        />
        <p className="mt-1 text-xs text-gray-500">
          Drag & drop images here or click to upload.
        </p>
        {trailImages.length > 0 && (
          <p className="text-xs text-gray-600 mt-1">{trailImages.length} image(s) selected</p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label htmlFor="trail-distance" className="mb-1 block text-sm font-medium text-gray-700">
            Distance (km)
          </label>
          <input id="trail-distance" type="number" {...register('distance_km')} readOnly className={inputClass} />
        </div>
        <div>
          <label htmlFor="trail-elevation" className="mb-1 block text-sm font-medium text-gray-700">
            Elevation Gain (m)
          </label>
          <input id="trail-elevation" type="number" {...register('elevation_gain_m')} className={inputClass} />
        </div>
        <div>
          <label htmlFor="trail-estimated-time" className="mb-1 block text-sm font-medium text-gray-700">
            Estimated Time (hours)
          </label>
          <input id="trail-estimated-time" type="number" {...register('estimated_time_hours')} className={inputClass} />
        </div>
      </div>

      <TrailContentFields
        idPrefix="embedded-trail-content"
        values={{
          how_to_get_there: values.how_to_get_there || '',
          water_stops: values.water_stops || '',
          repair_stops: values.repair_stops || '',
          best_season: values.best_season || '',
          last_verified_at: values.last_verified_at || '',
        }}
        onChange={(field: keyof TrailContentValues, value) => {
          setValue(field, value, { shouldDirty: true });
        }}
      />

      <div>
        <div className="mb-1 flex items-center gap-2">
          <label htmlFor="trail-komoot-embed" className="text-sm font-medium text-gray-700">
            Komoot embed URL (optional)
          </label>
          <span className="group relative inline-flex">
            <button
              type="button"
              aria-label="Where to find Komoot embed code"
              className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-gray-300 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-50"
            >
              i
            </button>
            <span className="pointer-events-none absolute left-1/2 top-full z-10 mt-2 w-56 -translate-x-1/2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-[11px] text-emerald-900 opacity-0 shadow-lg transition group-hover:opacity-100 group-focus-within:opacity-100 dark:border-emerald-900/60 dark:bg-slate-950 dark:text-emerald-100">
              Open the route in Komoot → Share → Embed → copy the embed URL or iframe.
            </span>
          </span>
        </div>
        <input
          id="trail-komoot-embed"
          type="url"
          {...register('komoot_embed_url')}
          className={inputClass}
          placeholder="Paste Komoot embed URL or iframe code"
        />
        <p className="mt-1 text-xs text-gray-500">
          Use Share → Embed in Komoot to get the embed code or URL.
        </p>
        {komootPreviewUrl && (
          <p
            className={`mt-2 text-xs ${
              komootLooksValid ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {komootLooksValid
              ? 'Komoot embed link detected.'
              : 'This doesn’t look like a Komoot embed link. Use Share → Embed.'}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="trail-youtube-video" className="mb-1 block text-sm font-medium text-gray-700 dark:text-slate-200">
          YouTube trail video (optional)
        </label>
        <input
          id="trail-youtube-video"
          type="text"
          {...register('youtube_video_url')}
          className={inputClass}
          placeholder="Paste YouTube video URL or embed link"
          maxLength={2000}
        />
        <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
          Add a public YouTube video URL. The video will appear on this trail’s page.
        </p>
        {!youtubeLooksValid && <p className="mt-2 text-xs text-rose-700 dark:text-rose-300">Enter a valid YouTube video URL or embed link.</p>}
      </div>

      {/* <div>
        <label htmlFor="trail-image-url" className="mb-1 block text-sm font-medium text-gray-700">
          Cover Image URL (optional)
        </label>
        <input
          id="trail-image-url"
          type="url"
          {...register('image_url')}
          className={inputClass}
          placeholder="https://..."
        />
      </div> */}

      {isAdmin && (
        <div>
          <p className="mb-2 text-sm font-medium">Safety Labels (Admin)</p>
          <div className="flex flex-wrap gap-2">
            {TRAIL_SAFETY_OPTIONS.map((option) => {
              const selected = (values.safety_labels || []).includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => toggleSafetyLabel(option.value)}
                  className={`rounded-full border px-3 py-1 text-sm ${
                    selected
                      ? 'border-green-600 bg-green-600 text-white'
                      : 'border-gray-300 bg-white text-gray-700'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex items-start gap-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
        <input
          id="trail-accept-terms"
          type="checkbox"
          className="mt-0.5 h-4 w-4 rounded border-gray-300 text-green-600 focus:ring-green-500"
          {...register('acceptTerms', {
            required: 'Please accept the terms and privacy policy.',
          })}
        />
        <label htmlFor="trail-accept-terms" className="text-xs leading-5">
          I agree to the{' '}
          <a href="/terms" className="font-semibold text-green-700 hover:underline">
            Terms &amp; Conditions
          </a>{' '}
          and{' '}
          <a href="/privacy" className="font-semibold text-green-700 hover:underline">
            Privacy Policy
          </a>
          .
        </label>
      </div>
      {errors.acceptTerms?.message && (
        <p className="text-xs text-red-600">{errors.acceptTerms.message}</p>
      )}

      <button
        type="submit"
        disabled={submitting || parsingGpx}
        className="rounded-lg bg-green-600 px-5 py-2 font-medium text-white hover:bg-green-700 disabled:opacity-70"
      >
        {submitting ? 'Submitting...' : submitLabel}
      </button>
    </form>
  );
}
