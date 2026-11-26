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
      className="m-auto w-full max-w-md rounded-2xl border border-line-2 bg-surface p-6 text-foreground shadow-[0_40px_80px_-30px_var(--shadow-deep)] backdrop:bg-black/55 backdrop:backdrop-blur-sm sm:p-8"
    >
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl leading-tight font-semibold tracking-[-0.03em]">
            {mode === 'login' ? t.login : t.register}
          </h2>
          <p className="mt-1 text-muted">{reason}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          className="-mt-1 -mr-2 grid size-10 shrink-0 place-items-center rounded-lg text-dim transition-colors hover:bg-surface-2 hover:text-foreground"
        >
          <CloseIcon size={22} />
        </button>
      </div>
      <AuthForm mode={mode} onModeChange={setMode} onSuccess={onSuccess} />
    </dialog>
  );
}
