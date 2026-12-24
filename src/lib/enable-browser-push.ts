'use client';

export async function enableBrowserPush() {
  if (!window.isSecureContext || !('Notification' in window) || !('serviceWorker' in navigator)) {
    throw new Error('Push notifications require a supported browser and a secure connection.');
  }
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
  if (!vapidKey) throw new Error('Push notifications are unavailable on this deployment.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Allow notifications in your browser settings to receive push alerts.');
  }
  const messagingModule = await import('firebase/messaging');
  if (!(await messagingModule.isSupported())) throw new Error('Push is unsupported in this browser.');
  const registration = (await navigator.serviceWorker.getRegistration('/')) ||
    (await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }));
  const { getFirebaseApp } = await import('@/lib/firebase');
  const messaging = messagingModule.getMessaging(getFirebaseApp());
  const token = await messagingModule.getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
  if (!token) throw new Error('Could not register this device for push notifications.');
  const ua = navigator.userAgent.toLowerCase();
  const platform = /iphone|ipad|ipod/.test(ua) ? 'ios' : /android/.test(ua) ? 'android' : 'web';
  const response = await fetch('/api/notifications/subscriptions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, platform, userAgent: navigator.userAgent }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Could not save this device.');
  window.dispatchEvent(new Event('push-subscription-changed'));
  return messaging;
}
