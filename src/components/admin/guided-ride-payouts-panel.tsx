'use client';

import { useCallback, useEffect, useState } from 'react';
import DateText from '@/components/ui/date-text';

type GuidedRidePayout = {
  id: string;
  status: string;
  group_size: number;
  event_id: string;
  event_title: string;
  event_date: string;
  trail_name: string;
  guide_name: string | null;
  rider_name: string | null;
  rider_email: string;
  total_price_npr: number;
  platform_fee_npr: number;
  guide_payout_npr: number;
  guide_payout_paid_at: string | null;
  guide_payout_reference: string | null;
  participant_rating: number | null;
  participant_review: string | null;
  participant_private_feedback: string | null;
};

export default function GuidedRidePayoutsPanel() {
  const [payouts, setPayouts] = useState<GuidedRidePayout[]>([]);
  const [references, setReferences] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/admin/guided-ride-payouts');
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || 'Failed to load payouts.');
      setPayouts(data.payouts || []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Failed to load payouts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const recordPayout = async (payout: GuidedRidePayout) => {
    setMessage('');
    const reference = (references[payout.id] || '').trim();
    if (!reference) {
      setMessage('Enter the bank or wallet transfer reference after sending the payout.');
      return;
    }
    try {
      setSavingId(payout.id);
      const response = await fetch('/api/admin/guided-ride-payouts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request_id: payout.id, payout_reference: reference }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || 'Failed to record payout.');
      setMessage(`Recorded guide payout of NPR ${Number(data.payout_npr).toLocaleString()}.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Failed to record payout.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Guided ride payouts</h2>
          <p className="mt-1 max-w-3xl text-sm text-gray-600 dark:text-slate-300">LocoXperts collects rider payments. Transfer the guide payout using your usual bank or wallet process, then record the reference here. This panel records payouts; it does not send money.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900">Refresh</button>
      </div>
      {message && <p role="status" className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700 dark:bg-slate-900 dark:text-slate-200">{message}</p>}
      {loading ? <p className="mt-4 text-sm text-gray-500">Loading paid guided rides…</p> : payouts.length === 0 ? (
        <p className="mt-4 rounded-xl bg-gray-50 p-4 text-sm text-gray-600 dark:bg-slate-900 dark:text-slate-300">No guided ride payments yet.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {payouts.map((payout) => {
            const rideHasPassed = new Date(payout.event_date).getTime() <= Date.now();
            return (
              <article key={payout.id} className="rounded-xl border border-gray-200 p-4 dark:border-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <a href={`/events/${payout.event_id}`} className="font-semibold text-gray-900 hover:text-emerald-700 dark:text-white dark:hover:text-emerald-300">{payout.trail_name} · {payout.guide_name || 'Guide'}</a>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">{payout.rider_name || payout.rider_email} · <DateText value={payout.event_date} pattern="PPP p" /> · {payout.group_size} rider{payout.group_size === 1 ? '' : 's'}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${payout.guide_payout_paid_at ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200' : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'}`}>{payout.guide_payout_paid_at ? 'Payout recorded' : 'Guide payout due'}</span>
                </div>
                <div className="mt-3 grid gap-2 rounded-lg bg-gray-50 p-3 text-xs text-gray-700 dark:bg-slate-900 dark:text-slate-300 sm:grid-cols-3">
                  <p>Collected: <strong>NPR {Number(payout.total_price_npr).toLocaleString()}</strong></p>
                  <p>LocoXperts fee: <strong>NPR {Number(payout.platform_fee_npr).toLocaleString()}</strong></p>
                  <p>Guide net: <strong>NPR {Number(payout.guide_payout_npr).toLocaleString()}</strong></p>
                </div>
                {(payout.participant_rating || payout.participant_review || payout.participant_private_feedback) && (
                  <div className="mt-3 space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
                    <p className="font-semibold">Participant feedback{payout.participant_rating ? ` · ${payout.participant_rating}/5` : ''}</p>
                    {payout.participant_review && <p>Public review: {payout.participant_review}</p>}
                    {payout.participant_private_feedback && <p>Private note to LocoXperts: {payout.participant_private_feedback}</p>}
                  </div>
                )}
                {payout.guide_payout_paid_at ? (
                  <p className="mt-2 text-xs text-gray-500 dark:text-slate-400">Paid <DateText value={payout.guide_payout_paid_at} pattern="PPP p" /> · Reference: {payout.guide_payout_reference}</p>
                ) : (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input value={references[payout.id] || ''} onChange={(event) => setReferences((items) => ({ ...items, [payout.id]: event.target.value }))} maxLength={120} placeholder="Bank / wallet transfer reference" aria-label={`Payout reference for ${payout.guide_name || 'guide'}`} className="min-h-10 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
                    <button type="button" onClick={() => void recordPayout(payout)} disabled={!rideHasPassed || savingId === payout.id} className="min-h-10 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">{savingId === payout.id ? 'Recording…' : rideHasPassed ? 'Record payout' : 'Available after ride'}</button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
