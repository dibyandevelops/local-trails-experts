'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAppFeedback } from '@/components/app-feedback-provider';

type RoutePreview = { coordinates: Array<{ latitude?: number; longitude?: number }> } | null;
type TrailFeedback = {
  id: string;
  trail_id: string;
  trail_name: string;
  trail_slug: string | null;
  report_type: 'condition' | 'hazard' | 'route_correction' | 'trail_details';
  details: string;
  observed_at: string | null;
  proposed_distance_km: number | null;
  proposed_elevation_gain_m: number | null;
  proposed_route_data: RoutePreview;
  current_route_data: RoutePreview;
  submitted_by_name: string | null;
  submitted_by_email: string;
  status: 'pending' | 'verified';
  created_at: string;
};

function routePoints(reports: TrailFeedback) {
  const coordinates = [
    ...(reports.current_route_data?.coordinates || []),
    ...(reports.proposed_route_data?.coordinates || []),
  ].filter((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude));
  if (coordinates.length < 2) return null;
  const minLat = Math.min(...coordinates.map((point) => point.latitude as number));
  const maxLat = Math.max(...coordinates.map((point) => point.latitude as number));
  const minLon = Math.min(...coordinates.map((point) => point.longitude as number));
  const maxLon = Math.max(...coordinates.map((point) => point.longitude as number));
  const latSpan = Math.max(maxLat - minLat, 0.00001);
  const lonSpan = Math.max(maxLon - minLon, 0.00001);
  const project = (route: RoutePreview) => (route?.coordinates || [])
    .filter((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude))
    .map((point) => `${(((point.longitude as number) - minLon) / lonSpan) * 300},${100 - (((point.latitude as number) - minLat) / latSpan) * 100}`)
    .join(' ');
  return { current: project(reports.current_route_data), proposed: project(reports.proposed_route_data) };
}

export default function TrailFeedbackPanel() {
  const { confirm } = useAppFeedback();
  const queryClient = useQueryClient();
  const { data: reports = [], isLoading, error } = useQuery<TrailFeedback[]>({
    queryKey: ['admin-trail-feedback'],
    queryFn: async () => {
      const response = await fetch('/api/admin/trail-feedback', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || 'Failed to load trail feedback.');
      return Array.isArray(data?.reports) ? data.reports : [];
    },
  });
  const moderateMutation = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: 'approve' | 'verify' | 'reject' | 'resolve' }) => {
      const response = await fetch('/api/admin/trail-feedback', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || 'Failed to update feedback.');
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-trail-feedback'] }),
  });

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Trail feedback review</h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">Verify condition reports or apply corrected GPX routes after review.</p>
        </div>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900 dark:bg-amber-950/50 dark:text-amber-100">{reports.filter((report) => report.status === 'pending').length} awaiting review · {reports.filter((report) => report.status === 'verified').length} active</span>
      </div>
      {isLoading ? <p className="mt-4 text-sm text-gray-500">Loading feedback...</p> : null}
      {error ? <p role="alert" className="mt-4 text-sm text-red-700">{error instanceof Error ? error.message : 'Unable to load feedback.'}</p> : null}
      {!isLoading && !error && reports.length === 0 ? <p className="mt-4 text-sm text-gray-600 dark:text-slate-300">No pending trail feedback.</p> : null}
      <div className="mt-4 space-y-3">
        {reports.map((report) => {
          const preview = report.report_type === 'route_correction' ? routePoints(report) : null;
          const busy = moderateMutation.isPending && moderateMutation.variables?.id === report.id;
          return (
            <article key={report.id} className="rounded-xl border border-gray-200 p-4 dark:border-slate-800">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">{report.report_type.replace('_', ' ')}</p>
                  <h3 className="mt-1 font-semibold text-gray-900 dark:text-white">
                    <a className="underline decoration-dotted underline-offset-2" href={`/trails/${report.trail_slug || report.trail_id}`} target="_blank" rel="noreferrer">{report.trail_name}</a>
                  </h3>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${report.status === 'verified' ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100' : 'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-100'}`}>{report.status}</span>
                <p className="text-xs text-gray-500 dark:text-slate-400">{report.submitted_by_name || report.submitted_by_email} · {new Date(report.created_at).toLocaleDateString()}</p>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm text-gray-700 dark:text-slate-200">{report.details}</p>
              {report.observed_at ? <p className="mt-2 text-xs text-gray-500 dark:text-slate-400">Observed {new Date(`${report.observed_at}T00:00:00`).toLocaleDateString()}</p> : null}
              {report.report_type === 'route_correction' ? (
                <div className="mt-3 rounded-lg bg-gray-50 p-3 dark:bg-slate-900">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 dark:text-slate-300">
                    <span>Suggested route: {Number(report.proposed_distance_km || 0).toFixed(2)} km</span>
                    <span>Elevation gain: {report.proposed_elevation_gain_m ?? '—'} m</span>
                    <span>Published route: {report.current_route_data ? 'gray' : 'none'}</span>
                    <span>Suggestion: green</span>
                  </div>
                  {preview ? (
                    <svg viewBox="-5 -5 310 110" role="img" aria-label="Published route in gray and suggested GPX route in green" className="mt-2 h-32 w-full rounded border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-950">
                      {preview.current ? <polyline points={preview.current} fill="none" stroke="#64748b" strokeWidth="2.5" strokeDasharray="5 3" /> : null}
                      {preview.proposed ? <polyline points={preview.proposed} fill="none" stroke="#059669" strokeWidth="3" /> : null}
                    </svg>
                  ) : <p className="mt-2 text-xs text-amber-700">Could not preview route geometry.</p>}
                </div>
              ) : null}
              {moderateMutation.isError ? <p role="alert" className="mt-2 text-sm text-red-700">{moderateMutation.error instanceof Error ? moderateMutation.error.message : 'Moderation failed.'}</p> : null}
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                {report.status === 'pending' ? <button type="button" disabled={busy} onClick={() => moderateMutation.mutate({ id: report.id, action: 'reject' })} className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200">Reject</button> : null}
                {report.report_type === 'route_correction' ? (
                  report.status === 'pending' ? <button type="button" disabled={busy} onClick={async () => {
                    if (await confirm({ title: 'Apply this GPX route?', description: 'This will replace the trail’s currently published route.', confirmLabel: 'Apply route', destructive: true })) moderateMutation.mutate({ id: report.id, action: 'approve' });
                  }} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy ? 'Applying…' : 'Apply GPX route'}</button> : null
                ) : (
                  report.status === 'pending' ? <button type="button" disabled={busy} onClick={() => moderateMutation.mutate({ id: report.id, action: 'verify' })} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Verify report'}</button> : <button type="button" disabled={busy} onClick={() => moderateMutation.mutate({ id: report.id, action: 'resolve' })} className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Mark resolved'}</button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
