'use client';

import * as Dialog from '@radix-ui/react-dialog';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { User } from '@/types';
import { useCurrentUser } from '@/hooks/use-current-user';

const checklist = {
  participant: {
    title: 'Make the most of LocoXperts',
    description: 'A few easy ways to get started as a rider.',
    items: [
      { label: 'Explore trails and save routes you like', href: '/trails' },
      { label: 'Find a community ride or upcoming event', href: '/community-rides' },
      { label: 'Ask a local guide about a trail', href: '/ride-with-experts' },
      { label: 'Update your riding preferences', href: '/participants/me' },
    ],
  },
  expert: {
    title: 'Your guide starting points',
    description: 'Set up the essentials first. You can explore the rest later.',
    items: [
      { label: 'Add your photo, location, and guide bio', href: '/experts/me' },
      { label: 'Select trails you know well', href: '/experts/me#associated-trails' },
      { label: 'Submit your details for guide verification', href: '/experts/me' },
      { label: 'After verification, publish a ride offer', href: '/experts/me#ride-programs' },
    ],
  },
} as const;

export default function AccountGettingStarted({ initialUser = null }: { initialUser?: User | null }) {
  const { data: user = initialUser } = useCurrentUser(initialUser);
  const [open, setOpen] = useState(false);
  const content = user?.role === 'expert' ? checklist.expert : user?.role === 'participant' ? checklist.participant : null;

  useEffect(() => {
    if (!content || !user) return;
    const key = user.role === 'expert' ? 'guide-onboarding-pending' : 'participant-onboarding-pending';
    const checkPending = () => {
      try {
        if (localStorage.getItem(key) === '1') setOpen(true);
      } catch {
        // Onboarding guidance should never block normal account use.
      }
    };
    checkPending();
    window.addEventListener('account-onboarding-ready', checkPending);
    return () => window.removeEventListener('account-onboarding-ready', checkPending);
  }, [content, user]);

  const close = () => {
    if (user?.role === 'expert' || user?.role === 'participant') {
      const key = user.role === 'expert' ? 'guide-onboarding-pending' : 'participant-onboarding-pending';
      try {
        localStorage.removeItem(key);
      } catch {
        // Dismiss the dialog for this session even if storage is unavailable.
      }
    }
    setOpen(false);
  };

  if (!content) return null;

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => nextOpen ? setOpen(true) : close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-slate-950/55 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[70] max-h-[90vh] w-[min(92vw,34rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-emerald-100 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-950 sm:p-8">
          <Dialog.Title className="text-2xl font-black text-slate-950 dark:text-white">{content.title}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{content.description}</Dialog.Description>
          <ol className="mt-5 space-y-3">
            {content.items.map((item, index) => (
              <li key={item.href + item.label}>
                <Link
                  href={item.href}
                  onClick={close}
                  className="flex items-start gap-3 rounded-2xl border border-slate-200 p-4 transition hover:border-emerald-300 hover:bg-emerald-50/60 dark:border-slate-800 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/30"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-black text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100">{index + 1}</span>
                  <span className="pt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{item.label}</span>
                </Link>
              </li>
            ))}
          </ol>
          <button type="button" onClick={close} className="mt-5 min-h-11 w-full rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-900 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400">
            Got it, let me explore
          </button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
