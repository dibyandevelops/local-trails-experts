'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import {
  dismissPlatformSurveyPrompt,
  PLATFORM_SURVEY_STATE_EVENT,
  shouldShowPlatformSurveyPrompt,
} from '@/lib/platform-survey-preferences';

const PlatformSurveyModal = dynamic(() => import('@/components/navigation/footer/platform-survey-modal'), {
  ssr: false,
});

export default function PlatformSurveyPrompt() {
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const syncVisibility = () => setVisible(shouldShowPlatformSurveyPrompt());
    syncVisibility();
    window.addEventListener(PLATFORM_SURVEY_STATE_EVENT, syncVisibility);
    window.addEventListener('storage', syncVisibility);
    return () => {
      window.removeEventListener(PLATFORM_SURVEY_STATE_EVENT, syncVisibility);
      window.removeEventListener('storage', syncVisibility);
    };
  }, []);

  if (!visible) return <PlatformSurveyModal open={open} onOpenChange={setOpen} />;

  return (
    <>
      <aside className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-3 z-40 flex w-[min(19rem,calc(100vw-1.5rem))] items-center gap-2 rounded-2xl border border-emerald-300 bg-white p-2.5 shadow-xl shadow-emerald-950/15 dark:border-emerald-800 dark:bg-slate-950 sm:bottom-5 sm:right-24">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-2 text-left transition hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:hover:bg-emerald-950/40"
          aria-label="Take the one-minute anonymous LocoXperts survey"
        >
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-lime-200 dark:bg-lime-300 dark:text-emerald-950" aria-hidden="true">
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none">
              <path d="M6 3.5h8A1.5 1.5 0 0 1 15.5 5v11A1.5 1.5 0 0 1 14 17.5H6A1.5 1.5 0 0 1 4.5 16V5A1.5 1.5 0 0 1 6 3.5Z" stroke="currentColor" strokeWidth="1.5" />
              <path d="M7.5 7h5M7.5 10h5M7.5 13h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold text-gray-950 dark:text-white">Help shape LocoXperts</span>
            <span className="mt-0.5 block text-xs text-gray-600 dark:text-slate-300">Take the 1-minute survey</span>
          </span>
        </button>
        <button
          type="button"
          onClick={dismissPlatformSurveyPrompt}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg leading-none text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          aria-label="Dismiss survey invitation for this session"
          title="Dismiss for this session"
        >
          ×
        </button>
      </aside>
      <PlatformSurveyModal open={open} onOpenChange={setOpen} />
    </>
  );
}
