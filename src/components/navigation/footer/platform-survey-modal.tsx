'use client';

import { FormEvent, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { markPlatformSurveyCompleted } from '@/lib/platform-survey-preferences';

type AudienceRole = 'rider' | 'guide' | 'organization' | 'exploring';
type Intent = 'yes' | 'maybe' | 'not_now';
type SurveyAnswers = {
  audience_roles: AudienceRole[];
  satisfaction_rating: number | null;
  desired_features: string[];
  ride_intent: Intent | null;
  ride_types: string[];
  guide_listing_intent: Intent | null;
  organization_listing_intent: Intent | null;
  other_feedback: string;
};

const initialAnswers: SurveyAnswers = {
  audience_roles: [],
  satisfaction_rating: null,
  desired_features: [],
  ride_intent: null,
  ride_types: [],
  guide_listing_intent: null,
  organization_listing_intent: null,
  other_feedback: '',
};

const roleOptions: Array<{ value: AudienceRole; label: string }> = [
  { value: 'rider', label: 'I ride or want to ride' },
  { value: 'guide', label: 'I guide rides' },
  { value: 'organization', label: 'I represent a shop, club, or Local Partner' },
  { value: 'exploring', label: 'Just exploring' },
];

const featureOptions = [
  { value: 'better_trail_details', label: 'More trail routes, GPX, and practical details' },
  { value: 'group_rides', label: 'More community rides and events' },
  { value: 'guided_rides', label: 'More bookable guided rides' },
  { value: 'local_services', label: 'More local bike shops and services' },
  { value: 'organization_pages', label: 'More clubs and Local Partner pages' },
  { value: 'trail_conditions', label: 'Trail conditions and safety updates' },
  { value: 'more_nepali_content', label: 'More content in Nepali' },
];

const rideTypeOptions = [
  { value: 'easy_social_ride', label: 'Easy social rides' },
  { value: 'beginner_skills', label: 'Beginner or skills rides' },
  { value: 'guided_trail_ride', label: 'Guided trail rides' },
  { value: 'multi_day_tour', label: 'Long or multi-day tours' },
  { value: 'women_only_ride', label: 'Women-only rides' },
  { value: 'training_ride', label: 'Training rides' },
];

const fieldClass = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

function IntentChoices({
  name,
  value,
  onChange,
}: {
  name: string;
  value: Intent | null;
  onChange: (value: Intent) => void;
}) {
  const options: Array<{ value: Intent; label: string }> = [
    { value: 'yes', label: 'Yes' },
    { value: 'maybe', label: 'Maybe' },
    { value: 'not_now', label: 'Not right now' },
  ];
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {options.map((option) => (
        <label key={`${name}-${option.value}`} className={`cursor-pointer rounded-full border px-3 py-2 text-xs font-semibold ${value === option.value ? 'border-emerald-700 bg-emerald-700 text-white dark:border-lime-300 dark:bg-lime-300 dark:text-emerald-950' : 'border-gray-300 bg-white text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'}`}>
          <input className="sr-only" type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />
          {option.label}
        </label>
      ))}
    </div>
  );
}

export default function PlatformSurveyModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [answers, setAnswers] = useState<SurveyAnswers>(initialAnswers);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const updateRole = (role: AudienceRole, checked: boolean) => {
    setAnswers((current) => {
      if (role === 'exploring') return { ...current, audience_roles: checked ? ['exploring'] : [] };
      const roles = current.audience_roles.filter((item) => item !== 'exploring');
      const audience_roles = checked ? Array.from(new Set([...roles, role])) : roles.filter((item) => item !== role);
      return { ...current, audience_roles };
    });
  };

  const toggleListValue = (key: 'desired_features' | 'ride_types', value: string, checked: boolean) => {
    setAnswers((current) => ({
      ...current,
      [key]: checked ? [...current[key], value] : current[key].filter((item) => item !== value),
    }));
  };

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!answers.audience_roles.length) {
      setError('Choose the option that best describes you.');
      return;
    }
    if (answers.satisfaction_rating == null) {
      setError('Please rate how well LocoXperts meets your needs.');
      return;
    }
    setSending(true);
    try {
      const response = await fetch('/api/platform-survey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(answers),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || 'Could not send your survey response.');
      setSent(true);
      markPlatformSurveyCompleted();
      setAnswers(initialAnswers);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send your survey response.');
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[92vh] w-[calc(100vw-1.5rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-950 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-xl font-bold text-gray-950 dark:text-white">Help shape LocoXperts</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-gray-600 dark:text-slate-300">A quick survey about what you need from a local riding platform.</Dialog.Description>
            </div>
            <Dialog.Close aria-label="Close survey" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-300 text-lg text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900">×</Dialog.Close>
          </div>

          {sent ? (
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100">
              Thanks for helping us understand what riders, guides, and Local Partners need.
              <button type="button" onClick={() => onOpenChange(false)} className="mt-3 block font-bold underline underline-offset-2">Close</button>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="mt-5 space-y-5">
              <fieldset>
                <legend className="text-sm font-semibold text-gray-900 dark:text-white">Which describe you? <span className="font-normal text-gray-500">(choose all that apply)</span></legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {roleOptions.map((option) => (
                    <label key={option.value} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${answers.audience_roles.includes(option.value) ? 'border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-100' : 'border-gray-200 bg-white text-gray-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'}`}>
                      <input type="checkbox" checked={answers.audience_roles.includes(option.value)} onChange={(event) => updateRole(option.value, event.target.checked)} />
                      {option.label}
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend className="text-sm font-semibold text-gray-900 dark:text-white">How well does LocoXperts meet your needs today?</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <label key={rating} className={`flex h-10 min-w-10 cursor-pointer items-center justify-center rounded-full border px-3 text-sm font-bold ${answers.satisfaction_rating === rating ? 'border-emerald-700 bg-emerald-700 text-white dark:border-lime-300 dark:bg-lime-300 dark:text-emerald-950' : 'border-gray-300 text-gray-700 dark:border-slate-700 dark:text-slate-200'}`}>
                      <input className="sr-only" type="radio" name="satisfaction_rating" value={rating} checked={answers.satisfaction_rating === rating} onChange={() => setAnswers((current) => ({ ...current, satisfaction_rating: rating }))} />
                      {rating}
                    </label>
                  ))}
                  <span className="flex items-center text-xs text-gray-500 dark:text-slate-400">1 = not yet · 5 = very well</span>
                </div>
              </fieldset>

              <fieldset>
                <legend className="text-sm font-semibold text-gray-900 dark:text-white">What would you most like to see more of?</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {featureOptions.map((option) => (
                    <label key={option.value} className="flex cursor-pointer items-start gap-2 text-xs leading-5 text-gray-700 dark:text-slate-200">
                      <input className="mt-1" type="checkbox" checked={answers.desired_features.includes(option.value)} onChange={(event) => toggleListValue('desired_features', option.value, event.target.checked)} />
                      {option.label}
                    </label>
                  ))}
                </div>
              </fieldset>

              {answers.audience_roles.includes('rider') && (
                <section className="space-y-4 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                  <fieldset>
                    <legend className="text-sm font-semibold text-gray-900 dark:text-white">Would you join a ride through LocoXperts?</legend>
                    <IntentChoices name="ride_intent" value={answers.ride_intent} onChange={(ride_intent) => setAnswers((current) => ({ ...current, ride_intent }))} />
                  </fieldset>
                  <fieldset>
                    <legend className="text-sm font-semibold text-gray-900 dark:text-white">What kind of ride interests you? <span className="font-normal text-gray-500">(optional)</span></legend>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {rideTypeOptions.map((option) => (
                        <label key={option.value} className="flex cursor-pointer items-start gap-2 text-xs leading-5 text-gray-700 dark:text-slate-200">
                          <input className="mt-1" type="checkbox" checked={answers.ride_types.includes(option.value)} onChange={(event) => toggleListValue('ride_types', option.value, event.target.checked)} />
                          {option.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </section>
              )}

              {answers.audience_roles.includes('guide') && (
                <fieldset>
                  <legend className="text-sm font-semibold text-gray-900 dark:text-white">Would you list yourself as a guide on LocoXperts?</legend>
                  <IntentChoices name="guide_listing_intent" value={answers.guide_listing_intent} onChange={(guide_listing_intent) => setAnswers((current) => ({ ...current, guide_listing_intent }))} />
                </fieldset>
              )}

              {answers.audience_roles.includes('organization') && (
                <fieldset>
                  <legend className="text-sm font-semibold text-gray-900 dark:text-white">Would your shop, club, or Local Partner register on LocoXperts?</legend>
                  <IntentChoices name="organization_listing_intent" value={answers.organization_listing_intent} onChange={(organization_listing_intent) => setAnswers((current) => ({ ...current, organization_listing_intent }))} />
                </fieldset>
              )}

              <label className="block text-sm font-semibold text-gray-900 dark:text-white">Anything else you would like us to know? <span className="font-normal text-gray-500">(optional)</span>
                <textarea maxLength={1200} rows={3} value={answers.other_feedback} onChange={(event) => setAnswers((current) => ({ ...current, other_feedback: event.target.value }))} className={`${fieldClass} mt-2 block w-full`} />
              </label>

              <p className="text-xs leading-5 text-gray-500 dark:text-slate-400">Your answers are anonymous. We do not collect your name, email, or account ID in this survey.</p>
              {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Dialog.Close type="button" className="min-h-11 rounded-lg border border-gray-300 px-4 text-sm font-semibold text-gray-700 dark:border-slate-700 dark:text-slate-200">Maybe later</Dialog.Close>
                <button type="submit" disabled={sending} className="min-h-11 rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-500 dark:text-emerald-950">{sending ? 'Sending…' : 'Send anonymous survey'}</button>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
