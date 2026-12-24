'use client';

import dynamic from 'next/dynamic';
import type { User } from '@/types';

const PushNotificationPrompt = dynamic(() => import('@/components/push-notification-prompt'), {
  ssr: false,
});
const ParticipantBookingsFab = dynamic(() => import('@/components/navigation/participant-bookings-fab'), {
  ssr: false,
});
const LocaleFloatingSwitcher = dynamic(() => import('@/components/i18n/locale-floating-switcher'), {
  ssr: false,
});
const AccountGettingStarted = dynamic(() => import('@/components/auth/account-getting-started'), {
  ssr: false,
});
const PlatformSurveyPrompt = dynamic(() => import('@/components/platform-survey-prompt'), {
  ssr: false,
});
const ForegroundPushListener = dynamic(() => import('@/components/foreground-push-listener'), {
  ssr: false,
});

export default function AppShellExtras({ initialUser = null }: { initialUser?: User | null }) {
  return (
    <>
      <PushNotificationPrompt initialUser={initialUser} />
      <ForegroundPushListener />
      <ParticipantBookingsFab />
      <LocaleFloatingSwitcher />
      <AccountGettingStarted initialUser={initialUser} />
      <PlatformSurveyPrompt />
    </>
  );
}
