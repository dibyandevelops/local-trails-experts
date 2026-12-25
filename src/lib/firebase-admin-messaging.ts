import { getMessaging } from 'firebase-admin/messaging';
import { hasFirebaseAdminApp } from '@/lib/firebase-admin-app';

export const firebaseAdminMessaging = hasFirebaseAdminApp()
  ? getMessaging()
  : ({
      sendEachForMulticast: async () => ({
        successCount: 0,
        failureCount: 0,
        responses: [],
      }),
      isDisabled: true,
    } as unknown as ReturnType<typeof getMessaging>);
