'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import * as Dialog from '@radix-ui/react-dialog';

type NoticeTone = 'success' | 'error' | 'info';
type NoticeInput = { title: string; description?: string; tone?: NoticeTone };
type ConfirmInput = {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
};
type ConfirmState = Required<ConfirmInput>;

type AppFeedbackContextValue = {
  confirm: (input: ConfirmInput) => Promise<boolean>;
  notify: (input: NoticeInput) => void;
};

const AppFeedbackContext = createContext<AppFeedbackContextValue | null>(null);

export function useAppFeedback() {
  const value = useContext(AppFeedbackContext);
  if (!value) throw new Error('useAppFeedback must be used inside AppFeedbackProvider');
  return value;
}

export default function AppFeedbackProvider({ children }: { children: ReactNode }) {
  const [confirmation, setConfirmation] = useState<ConfirmState | null>(null);
  const [notice, setNotice] = useState<(NoticeInput & { id: number }) | null>(null);
  const resolveConfirmation = useRef<((confirmed: boolean) => void) | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeId = useRef(0);

  const notify = useCallback((input: NoticeInput) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    const id = ++noticeId.current;
    setNotice({ ...input, tone: input.tone ?? 'info', id });
    noticeTimer.current = setTimeout(() => setNotice((current) => current?.id === id ? null : current), 5000);
  }, []);

  const confirm = useCallback((input: ConfirmInput) => new Promise<boolean>((resolve) => {
    resolveConfirmation.current?.(false);
    resolveConfirmation.current = resolve;
    setConfirmation({
      title: input.title,
      description: input.description,
      confirmLabel: input.confirmLabel ?? 'Continue',
      cancelLabel: input.cancelLabel ?? 'Cancel',
      destructive: input.destructive ?? false,
    });
  }), []);

  const finishConfirmation = useCallback((confirmed: boolean) => {
    resolveConfirmation.current?.(confirmed);
    resolveConfirmation.current = null;
    setConfirmation(null);
  }, []);

  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    resolveConfirmation.current?.(false);
  }, []);

  return (
    <AppFeedbackContext.Provider value={{ confirm, notify }}>
      {children}
      <Dialog.Root open={Boolean(confirmation)} onOpenChange={(open) => { if (!open) finishConfirmation(false); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[110] bg-slate-950/55 backdrop-blur-sm" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-[110] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-950 sm:p-6">
            {confirmation && (
              <>
                <Dialog.Title className="text-lg font-bold text-gray-950 dark:text-white">{confirmation.title}</Dialog.Title>
                <Dialog.Description className="mt-2 whitespace-pre-line text-sm leading-6 text-gray-600 dark:text-slate-300">{confirmation.description}</Dialog.Description>
                <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button type="button" onClick={() => finishConfirmation(false)} className="min-h-11 rounded-lg border border-gray-300 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900">{confirmation.cancelLabel}</button>
                  <button type="button" autoFocus onClick={() => finishConfirmation(true)} className={`min-h-11 rounded-lg px-4 text-sm font-bold text-white ${confirmation.destructive ? 'bg-rose-700 hover:bg-rose-800 dark:bg-rose-600' : 'bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-500 dark:text-emerald-950'}`}>{confirmation.confirmLabel}</button>
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {notice && (
        <div className={`fixed inset-x-3 bottom-3 z-[120] mx-auto flex max-w-md items-start gap-3 rounded-xl border p-4 shadow-xl sm:inset-x-auto sm:bottom-5 sm:right-5 ${notice.tone === 'error' ? 'border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-100' : notice.tone === 'success' ? 'border-emerald-300 bg-white text-emerald-950 dark:border-emerald-800 dark:bg-slate-950 dark:text-emerald-100' : 'border-slate-300 bg-white text-slate-950 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100'}`} role={notice.tone === 'error' ? 'alert' : 'status'} aria-live={notice.tone === 'error' ? 'assertive' : 'polite'}>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{notice.title}</p>
            {notice.description && <p className="mt-1 text-sm leading-5 opacity-80">{notice.description}</p>}
          </div>
          <button type="button" aria-label="Dismiss notification" onClick={() => setNotice(null)} className="rounded-md px-2 py-1 text-sm font-semibold opacity-70 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10">×</button>
        </div>
      )}
    </AppFeedbackContext.Provider>
  );
}
