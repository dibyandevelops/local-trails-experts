import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getServerEnv } from '@/lib/env.server';

const env = getServerEnv();

if (!getApps().length) {
  if (!env.FIREBASE_PROJECT_ID || !env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('Firebase Admin credentials are not configured; push and phone verification are disabled.');
    }
  } else {
    initializeApp({
      credential: cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      }),
    });
  }
}

export const hasFirebaseAdminApp = () => getApps().length > 0;
