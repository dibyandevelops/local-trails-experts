'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import type { User } from '@/types';
import FooterInfoColumn from '@/components/navigation/footer/footer-info-column';
import FooterLinksColumn from '@/components/navigation/footer/footer-links-column';
import FooterSupportColumn from '@/components/navigation/footer/footer-support-column';

const FeedbackModal = dynamic(() => import('@/components/navigation/footer/feedback-modal'), {
  ssr: false,
});
const CollaborationRequestModal = dynamic(
  () => import('@/components/navigation/footer/collaboration-request-modal'),
  { ssr: false }
);
const PlatformSurveyModal = dynamic(() => import('@/components/navigation/footer/platform-survey-modal'), {
  ssr: false,
});

function buildMailto(params: { to?: string; subject: string; body: string }) {
  const subject = encodeURIComponent(params.subject);
  const body = encodeURIComponent(params.body);
  return `mailto:${params.to}?subject=${subject}&body=${body}`;
}

const FEATURE_LINKS = [
  { label: 'Trail map', href: '/trails' },
  { label: 'Ride with guides', href: '/ride-with-experts' },
  { label: 'Local services', href: '/services' },
  { label: 'Ride notes', href: '/ride-notes' },
  { label: 'Events', href: '/events' },
  { label: 'Guide directory', href: '/experts' },
  { label: 'Organizations', href: '/organizations' },
  { label: 'Partner plan', href: '/organizations/subscription' },
  { label: 'Campaigns', href: '/campaigns' },
  { label: 'Cycle hubs', href: '/store-locator' },
  { label: 'Rider Toolkit', href: '/toolkit' },
  { label: 'Marketplace', href: '/marketplace' },
];

const EXPERT_LINKS_BASE = [
  { label: 'Create event', href: '/events/create' },
  { label: 'Upload trails', href: '/upload' },
];

const SOCIAL_LINKS = [
  { label: 'Facebook', href: 'https://facebook.com/locoxperts' },
  { label: 'Instagram', href: 'https://instagram.com/locoxperts' },
  { label: 'YouTube', href: 'https://youtube.com/@locoxperts' },
];

export default function Footer({ initialUser = null }: { initialUser?: User | null }) {
  const year = new Date().getFullYear();
  const brand = 'LocoXperts';
  const contactEmail = process.env.NEXT_PUBLIC_ADMIN_EMAIL || 'locoxperts@gmail.com';
  const individualWhatsappNumber = '9841338488';
  const individualWhatsappLink = `https://wa.me/977${individualWhatsappNumber}`;
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [collaborationRequestOpen, setCollaborationRequestOpen] = useState(false);
  const [platformSurveyOpen, setPlatformSurveyOpen] = useState(false);

  const contactHref = buildMailto({
    to: contactEmail,
    subject: 'LocoXperts — Contact',
    body: `Hi LocoXperts team,\n\n`,
  });

  const featureHref = buildMailto({
    to: contactEmail,
    subject: 'LocoXperts — Feature request',
    body: `Hi LocoXperts team,\n\nFeature request:\n- \n\nWhy it helps:\n- \n\n`,
  });

  const expertLinks = [
    {
      label: 'For guides',
      href: '/experts/join',
    },
    ...EXPERT_LINKS_BASE,
  ];

  return (
    <footer className="border-t border-gray-200 bg-white/80 py-5 text-gray-700 backdrop-blur dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-200">
      <div className="container mx-auto grid gap-4 px-4 lg:grid-cols-[1.1fr_1.4fr] lg:items-start">
        <FooterInfoColumn year={year} brand={brand} />
        <div className="grid gap-4 sm:grid-cols-3">
          <FooterLinksColumn title="Explore" items={FEATURE_LINKS} />
          <FooterLinksColumn title="For guides" items={expertLinks} />
          <FooterSupportColumn
            contactHref={contactHref}
            featureHref={featureHref}
            collaborateHref={individualWhatsappLink}
            socialLinks={SOCIAL_LINKS}
            onOpenFeedback={() => setFeedbackOpen(true)}
          />
        </div>
      </div>
      <div className="container mx-auto px-4 pt-4">
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-gray-950 dark:text-white">Help shape LocoXperts</p>
            <p className="mt-1 text-xs text-gray-600 dark:text-slate-300">Share what riders, guides, and local organizations need in a one-minute anonymous survey.</p>
          </div>
          <button type="button" onClick={() => setPlatformSurveyOpen(true)} className="min-h-10 shrink-0 rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800 dark:bg-lime-300 dark:text-emerald-950 dark:hover:bg-lime-200">
            Take the survey
          </button>
        </div>
      </div>
      <div className="container mx-auto mt-4 flex flex-col gap-2 border-t border-gray-200 px-4 pt-3 text-xs text-gray-500 dark:border-slate-800 dark:text-slate-400 md:flex-row md:items-center md:justify-between">
        <p>Reach out for collaboration, trail mapping, and weekend ride planning.</p>
        <div className="flex flex-wrap gap-2">
          <a
            href={individualWhatsappLink}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center rounded-full bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800"
          >
            WhatsApp
          </a>
          <button
            type="button"
            onClick={() => setCollaborationRequestOpen(true)}
            className="inline-flex items-center rounded-full border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-950 dark:text-emerald-200 dark:hover:bg-emerald-950/30"
          >
            Contribute skills
          </button>
        </div>
      </div>

      <FeedbackModal
        open={feedbackOpen}
        onOpenChange={setFeedbackOpen}
        initialUser={initialUser}
      />
      <CollaborationRequestModal
        open={collaborationRequestOpen}
        onOpenChange={setCollaborationRequestOpen}
        initialUser={initialUser}
      />
      <PlatformSurveyModal open={platformSurveyOpen} onOpenChange={setPlatformSurveyOpen} />
    </footer>
  );
}
