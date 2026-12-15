'use client';

import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import Link from 'next/link';
import { useCurrentUser } from '@/hooks/use-current-user';
import { getNepalDateString } from '@/lib/nepal-date';

type GuidedRideExpert = { id: string; name: string | null };

export default function GuidedRideRequestDialog({
  open,
  onOpenChange,
  trailId,
  trailName,
  expert,
  onSubmitted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trailId: string;
  trailName: string;
  expert: GuidedRideExpert | null;
  onSubmitted: () => void;
}) {
  const { data: user } = useCurrentUser();
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [groupSize, setGroupSize] = useState('1');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDate('');
    setTime('');
    setGroupSize('1');
    setPhone(user?.phone || '');
    setNotes('');
    setAcceptedTerms(false);
    setMessage('');
  }, [open, user?.phone]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!expert) return;
    setMessage('');
    setSaving(true);
    try {
      const response = await fetch(`/api/trails/${encodeURIComponent(trailId)}/guided-rides`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expert_user_id: expert.id,
          preferred_date: date,
          preferred_time: time,
          group_size: Number(groupSize),
          requester_phone: phone,
          notes,
          accepted_terms: acceptedTerms,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || 'Could not send your request.');
      onOpenChange(false);
      onSubmitted();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not send your request.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass = 'mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white';

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[80] max-h-[90dvh] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl dark:border dark:border-slate-700 dark:bg-slate-950 sm:p-6">
          <Dialog.Title className="text-xl font-bold text-gray-950 dark:text-white">Request a guided ride</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-gray-600 dark:text-slate-300">
            {trailName} with {expert?.name || 'your selected guide'}
          </Dialog.Description>
          <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs leading-5 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-100">
            Send your preferred date and group size. The guide will confirm availability and send a per-rider price. You only pay after accepting the quote.
          </p>
          <form onSubmit={submit} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold text-gray-700 dark:text-slate-200">Preferred date<input required type="date" min={getNepalDateString()} value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} /></label>
              <label className="text-sm font-semibold text-gray-700 dark:text-slate-200">Preferred time<input type="time" value={time} onChange={(event) => setTime(event.target.value)} className={inputClass} /></label>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold text-gray-700 dark:text-slate-200">Riders<input required type="number" min={1} max={10} value={groupSize} onChange={(event) => setGroupSize(event.target.value)} className={inputClass} /></label>
              <label className="text-sm font-semibold text-gray-700 dark:text-slate-200">Contact number<input type="tel" maxLength={50} value={phone} onChange={(event) => setPhone(event.target.value)} className={inputClass} placeholder="Optional" /></label>
            </div>
            <label className="block text-sm font-semibold text-gray-700 dark:text-slate-200">Ride notes <span className="font-normal text-gray-500">(optional)</span><textarea rows={3} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} className={inputClass} placeholder="Experience level, bike or transport needs, or questions" /></label>
            <label className="flex items-start gap-2 rounded-xl border border-gray-200 p-3 text-xs leading-5 text-gray-700 dark:border-slate-700 dark:text-slate-300">
              <input required type="checkbox" checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} className="mt-1 h-4 w-4 accent-emerald-700" />
              <span>I understand the guide’s quote must be accepted before payment, and agree to follow the guide’s safety instructions and the <Link href="/terms" className="font-semibold underline">Terms</Link>.</span>
            </label>
            {message && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{message}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <Dialog.Close type="button" className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700 dark:border-slate-700 dark:text-slate-200">Cancel</Dialog.Close>
              <button type="submit" disabled={saving || !expert || !acceptedTerms} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">{saving ? 'Sending…' : 'Request availability'}</button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
