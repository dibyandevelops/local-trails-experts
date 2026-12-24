'use client';

import { useEffect } from 'react';
import { useAppFeedback } from '@/components/app-feedback-provider';

export default function ForegroundPushListener() {
  const { notify } = useAppFeedback();
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    async function subscribe() {
      if (!('Notification' in window) || Notification.permission !== 'granted' ||
        !process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY || unsubscribe) return;
      try {
        const messaging = await import('firebase/messaging');
        if (!(await messaging.isSupported())) return;
        const { getFirebaseApp } = await import('@/lib/firebase');
        if (!active || unsubscribe) return;
        unsubscribe = messaging.onMessage(messaging.getMessaging(getFirebaseApp()), (payload) => {
          notify({
            title: payload.notification?.title || 'LocoXperts',
            description: payload.notification?.body || 'You have a new notification.',
          });
        });
      } catch (error) {
        console.error('Could not listen for foreground push notifications:', error);
      }
    }
    void subscribe();
    window.addEventListener('push-subscription-changed', subscribe);
    return () => {
      active = false;
      unsubscribe?.();
      window.removeEventListener('push-subscription-changed', subscribe);
    };
  }, [notify]);
  return null;
}
