import { getAuth } from 'firebase-admin/auth';
import { hasFirebaseAdminApp } from '@/lib/firebase-admin-app';

export const firebaseAdminAuth = hasFirebaseAdminApp()
  ? getAuth()
  : ({
      verifyIdToken: async () => {
        throw new Error('Firebase Admin is not configured');
      },
    } as unknown as ReturnType<typeof getAuth>);
