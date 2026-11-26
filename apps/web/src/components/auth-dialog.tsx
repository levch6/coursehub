'use client';

import type { UserProfile } from '@coursehub/contracts';
import { useEffect, useRef, useState } from 'react';
import { useMessages } from '@/i18n/client';
import { AuthForm, type AuthMode } from './auth-form';
import { CloseIcon } from './icons';

/**
 * "Lazy registration": the sign-in dialog appears only at the moment of an action
 * that needs an account (save a course, follow its price), then the action continues.
 */
export function AuthDialog({
  open,
  reason,
  onClose,
  onSuccess,
}: {
  open: boolean;
  reason: string;
  onClose: () => void;
  onSuccess: (user: UserProfile) => void;
}) {
  const t = useMessages().auth;
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<AuthMode>('login');

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
    // a modal left open on a route hidden by navigation would block the next page
    return () => {
      if (element.open) element.close();
    };
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && onClose()}
      className="m-auto w-full max-w-md rounded-xl border border-border bg-card p-6 text-foreground shadow-[0_24px_60px_-20px_rgb(0_0_0/0.5)] backdrop:bg-black/45 sm:p-8"
    >
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            {mode === 'login' ? t.login : t.register}
          </h2>
          <p className="mt-1 text-muted">{reason}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:text-foreground"
        >
          <CloseIcon size={22} />
        </button>
      </div>
      <AuthForm mode={mode} onModeChange={setMode} onSuccess={onSuccess} />
    </dialog>
  );
}
