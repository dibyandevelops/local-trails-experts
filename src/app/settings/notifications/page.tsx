import type { Metadata } from 'next';
import NotificationSettings from './notification-settings';

export const metadata: Metadata = {
  title: 'Notification settings',
  robots: { index: false, follow: false },
};

export default function NotificationSettingsPage() {
  return <NotificationSettings />;
}
