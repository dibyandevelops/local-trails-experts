'use client';

import { useCallback, useEffect, useState } from 'react';

type SurveyResponse = {
  id: string;
  audience_roles: string[];
  satisfaction_rating: number;
  desired_features: string[];
  ride_intent: string | null;
  ride_types: string[];
  guide_listing_intent: string | null;
  organization_listing_intent: string | null;
  other_feedback: string | null;
  created_at: string;
};

type SurveyData = {
  summary: {
    response_count: number;
    average_satisfaction: number | null;
    rider_count: number;
    guide_count: number;
    organization_count: number;
  };
  responses: SurveyResponse[];
};

const labels: Record<string, string> = {
  rider: 'Rider', guide: 'Guide', organization: 'Local Partner', exploring: 'Exploring',
  better_trail_details: 'More trail routes, GPX, and practical details', group_rides: 'Community rides and events',
  guided_rides: 'Bookable guided rides', local_services: 'Local bike shops and services',
  organization_pages: 'Clubs and Local Partner pages', trail_conditions: 'Trail conditions and safety updates',
  more_nepali_content: 'More Nepali content', easy_social_ride: 'Easy social rides', beginner_skills: 'Beginner or skills rides',
  guided_trail_ride: 'Guided trail rides', multi_day_tour: 'Long or multi-day tours', women_only_ride: 'Women-only rides',
  training_ride: 'Training rides', yes: 'Yes', maybe: 'Maybe', not_now: 'Not right now',
};

function list(values: string[]) {
  return values.map((value) => labels[value] ?? value).join(', ') || 'No answer';
}

export default function PlatformSurveyPanel() {
  const [data, setData] = useState<SurveyData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/platform-survey', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load survey responses.');
      setData(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load survey responses.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Platform survey</h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">Anonymous feedback from riders, guides, Local Partners, and visitors.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="min-h-10 rounded-lg border border-gray-300 px-3 text-sm font-semibold text-gray-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200">Refresh</button>
      </div>
      {loading && <p className="mt-4 text-sm text-gray-500 dark:text-slate-400">Loading responses…</p>}
      {error && <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">{error}</p>}
      {data && !loading && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[
              ['Responses', data.summary.response_count],
              ['Average rating', data.summary.average_satisfaction ?? '—'],
              ['Riders', data.summary.rider_count],
              ['Guides', data.summary.guide_count],
              ['Local Partners', data.summary.organization_count],
            ].map(([label, value]) => <div key={label} className="rounded-lg bg-gray-50 p-3 dark:bg-slate-900"><p className="text-xs text-gray-500 dark:text-slate-400">{label}</p><p className="mt-1 text-lg font-bold text-gray-900 dark:text-white">{value}</p></div>)}
          </div>
          {data.responses.length === 0 ? <p className="mt-4 rounded-lg bg-gray-50 p-4 text-sm text-gray-600 dark:bg-slate-900 dark:text-slate-300">No survey responses yet. The anonymous survey is available from the site footer.</p> : (
            <div className="mt-4 space-y-3">
              {data.responses.map((item) => (
                <article key={item.id} className="rounded-lg border border-gray-200 p-4 dark:border-slate-800">
                  <div className="flex flex-wrap justify-between gap-2 text-sm"><p className="font-semibold text-gray-900 dark:text-white">{list(item.audience_roles)} · {item.satisfaction_rating}/5</p><time className="text-xs text-gray-500 dark:text-slate-400">{new Date(item.created_at).toLocaleString()}</time></div>
                  {item.desired_features.length > 0 && <p className="mt-2 text-sm text-gray-700 dark:text-slate-200"><span className="font-medium">Wants more:</span> {list(item.desired_features)}</p>}
                  {item.ride_intent && <p className="mt-1 text-sm text-gray-700 dark:text-slate-200"><span className="font-medium">Join a ride:</span> {labels[item.ride_intent] ?? item.ride_intent}{item.ride_types.length ? ` · ${list(item.ride_types)}` : ''}</p>}
                  {item.guide_listing_intent && <p className="mt-1 text-sm text-gray-700 dark:text-slate-200"><span className="font-medium">Guide listing:</span> {labels[item.guide_listing_intent] ?? item.guide_listing_intent}</p>}
                  {item.organization_listing_intent && <p className="mt-1 text-sm text-gray-700 dark:text-slate-200"><span className="font-medium">Local Partner listing:</span> {labels[item.organization_listing_intent] ?? item.organization_listing_intent}</p>}
                  {item.other_feedback && <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700 dark:text-slate-200">{item.other_feedback}</p>}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
