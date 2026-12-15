'use client';

import { useEffect, useState } from 'react';
import { ImagePlus, Save } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { resizeImageToDataUrl } from '@/lib/image';

type PaymentSettings = {
  qr_image_url: string | null;
  payment_note: string;
  updated_at: string | null;
  updated_by_name: string | null;
  updated_by_email: string | null;
};

const DEFAULT_NOTE = 'Pay the exact amount to the LocoXperts QR, then submit your transaction reference and payment screenshot. Your guide will verify the payment before the ride is confirmed.';

async function requestSettings(init?: RequestInit) {
  const response = await fetch('/api/admin/guided-ride-payment-settings', { cache: 'no-store', ...init });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || 'Could not load guided ride payment settings.');
  return data as { settings: PaymentSettings };
}

export default function GuidedRidePaymentSettingsPanel() {
  const client = useQueryClient();
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [paymentNote, setPaymentNote] = useState(DEFAULT_NOTE);
  const [imageMessage, setImageMessage] = useState('');
  const query = useQuery({ queryKey: ['guided-ride-payment-settings'], queryFn: () => requestSettings() });
  const save = useMutation({
    mutationFn: () => requestSettings({
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qr_image_url: qrImageUrl || null, payment_note: paymentNote }),
    }),
    onSuccess: async (data) => {
      client.setQueryData(['guided-ride-payment-settings'], data);
      await client.invalidateQueries({ queryKey: ['guided-ride-payment-settings'] });
    },
  });

  useEffect(() => {
    if (!query.data?.settings) return;
    setQrImageUrl(query.data.settings.qr_image_url || '');
    setPaymentNote(query.data.settings.payment_note || DEFAULT_NOTE);
  }, [query.data?.settings]);

  const handleUpload = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setImageMessage('Choose an image file for the LocoXperts payment QR.');
      return;
    }
    try {
      setQrImageUrl(await resizeImageToDataUrl(file, { maxDimension: 900, quality: 0.9 }));
      setImageMessage('QR is ready. Save settings to make it available to riders with a pending quote.');
    } catch {
      setImageMessage('Could not process that QR image.');
    }
  };

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950 sm:p-6">
      <div className="mb-4">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-slate-100">Guided ride payment QR</h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">Riders with an accepted guide quote can see this LocoXperts QR. Guides review the transaction reference and screenshot before confirming the ride.</p>
      </div>
      {query.isLoading && <p className="text-sm text-gray-600 dark:text-slate-300">Loading payment settings…</p>}
      {(query.error || save.error) && <p role="alert" className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{(query.error || save.error) instanceof Error ? (query.error || save.error as Error).message : 'Payment settings failed.'}</p>}
      {save.isSuccess && <p className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">Guided ride payment settings saved.</p>}

      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3 dark:border-slate-800 dark:bg-slate-900">
          {qrImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qrImageUrl} alt="LocoXperts guided ride payment QR preview" className="aspect-square w-full rounded-xl bg-white object-contain p-2" />
          ) : (
            <div className="grid aspect-square place-items-center rounded-xl border border-dashed border-gray-300 bg-white p-4 text-center text-sm text-gray-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400">No LocoXperts QR uploaded</div>
          )}
          <label className="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
            <ImagePlus className="h-4 w-4" /> Upload or replace QR
            <input type="file" accept="image/*" className="hidden" onChange={(event) => { void handleUpload(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} />
          </label>
          {qrImageUrl && <button type="button" onClick={() => setQrImageUrl('')} className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 dark:border-slate-700 dark:text-slate-200">Remove QR</button>}
          {imageMessage && <p className="mt-2 text-xs text-gray-600 dark:text-slate-300">{imageMessage}</p>}
        </div>
        <div className="space-y-4">
          <label className="block text-sm font-medium text-gray-800 dark:text-slate-100">Payment instructions for riders
            <textarea value={paymentNote} onChange={(event) => setPaymentNote(event.target.value.slice(0, 600))} rows={4} maxLength={600} className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </label>
          <p className="text-xs text-gray-500 dark:text-slate-400">Uploaded QR is stored with platform payment settings and returned only to the participant who owns a quote awaiting payment. Payment proof is visible to that rider and the ride’s guide.</p>
          {query.data?.settings.updated_at && <p className="text-xs text-gray-500 dark:text-slate-400">Last updated {new Intl.DateTimeFormat('en-NP', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(query.data.settings.updated_at))} by {query.data.settings.updated_by_name || query.data.settings.updated_by_email || 'admin'}.</p>}
          <button type="button" onClick={() => save.mutate()} disabled={save.isPending || query.isLoading} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60">
            <Save className="h-4 w-4" /> {save.isPending ? 'Saving…' : 'Save payment settings'}
          </button>
        </div>
      </div>
    </section>
  );
}
