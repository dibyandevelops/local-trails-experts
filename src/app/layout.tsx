
import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import { Space_Grotesk } from 'next/font/google';
import { Analytics } from "@vercel/analytics/next"
import { SpeedInsights } from "@vercel/speed-insights/next"

import Navbar from '@/components/navigation/navbar';
import Footer from '@/components/navigation/footer';
import PWARegister from '@/components/pwa-register';
import AppShellExtras from '@/components/app-shell-extras';
import { getServerAuthPayload } from '@/lib/auth-server';
import type { AuthTokenPayload } from '@/lib/auth';
import {
  absoluteUrl,
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_TITLE,
  SITE_NAME,
  getPublicAppUrl,
} from '@/lib/seo';
import type { User } from '@/types';

import './globals.css';
import MainContent from '@/components/main-content';
import AccountSwitchBanner from '@/components/admin/account-switch-banner';

const ICON_VERSION = '20260604-pwa-safe-area';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-app',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(getPublicAppUrl()),
  title: {
    default: DEFAULT_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: DEFAULT_DESCRIPTION,
  keywords: [
    'best MTB trails in Nepal',
    'mountain bike trails Nepal',
    'Nepal trail map',
    'trail discovery Nepal',
    'local cycling guides Nepal',
    'local bike guides Nepal',
    'trail riding Nepal',
    'LocoXperts',
  ],
  applicationName: SITE_NAME,
  alternates: {
    canonical: '/',
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: SITE_NAME,
  },
  icons: {
    icon: [
      { url: `/icons/icon-32x32.png?v=${ICON_VERSION}`, sizes: '32x32', type: 'image/png' },
      { url: `/icons/icon-64x64.png?v=${ICON_VERSION}`, sizes: '64x64', type: 'image/png' },
      { url: `/icons/icon-192x192.png?v=${ICON_VERSION}`, sizes: '192x192', type: 'image/png' },
    ],
    shortcut: [`/icons/icon-32x32.png?v=${ICON_VERSION}`],
    apple: `/apple-touch-icon.png?v=${ICON_VERSION}`,
  },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    url: '/',
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [{ url: absoluteUrl(DEFAULT_OG_IMAGE_PATH), width: 1200, height: 630, alt: SITE_NAME }],
  },
  twitter: {
    card: 'summary_large_image',
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [absoluteUrl(DEFAULT_OG_IMAGE_PATH)],
  },
  verification: {
    google:
      (process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ||
        process.env.GOOGLE_SITE_VERIFICATION ||
        '').trim() || undefined,
  },
};

export const viewport: Viewport = {
  themeColor: '#ffffff',
};

function getInitialUserFromAuth(auth: AuthTokenPayload | null): User | null {
  if (!auth) return null;

  return {
    id: auth.sub,
    name: null,
    email: auth.email,
    role: auth.role,
    bio: null,
    city: null,
    sports: null,
    is_verified_expert: false,
    created_at: '',
    updated_at: '',
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const authPayload = await getServerAuthPayload();
  const initialUser = getInitialUserFromAuth(authPayload);
  const accountSwitch = authPayload?.accountSwitch
    ? {
        mode: authPayload.accountSwitch.mode,
        targetName: authPayload.accountSwitch.targetName,
        expiresAt: authPayload.exp,
      }
    : null;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <Script id="theme-init" strategy="beforeInteractive">
          {`
              (function() {
                try {
                  var stored = localStorage.getItem('mtb_theme');
                  // Default to light unless user explicitly chose dark.
                  var theme = (stored === 'dark' || stored === 'light') ? stored : 'light';
                  if (theme === 'dark') document.documentElement.classList.add('dark');
                  document.documentElement.style.colorScheme = theme;
                } catch (e) {}
              })();
          `}
        </Script>
      </head>
      <body className={spaceGrotesk.variable}>
        <a
          href="#main-content"
          className="fixed left-4 top-4 z-[100] -translate-y-24 rounded-lg bg-white px-4 py-2 font-semibold text-emerald-950 shadow-lg transition-transform focus:translate-y-0 dark:bg-slate-950 dark:text-white"
        >
          Skip to main content
        </a>
        <SpeedInsights />
        <Analytics />
        <PWARegister />
        <AccountSwitchBanner session={accountSwitch} />
        <MainContent>
          <Navbar initialUser={initialUser} />
          <AppShellExtras initialUser={initialUser} />
          <main id="main-content" tabIndex={-1} className="container mx-auto flex-grow px-4 py-8">
            {children}
          </main>
          <Footer initialUser={initialUser} />
        </MainContent>
      </body>
    </html>
  );
}
