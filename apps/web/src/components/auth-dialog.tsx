'use client';

import type { UserProfile } from '@coursehub/contracts';
import { useEffect, useRef, useState } from 'react';
import { AuthForm, type AuthMode } from './auth-form';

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
      className="m-auto w-full max-w-sm rounded-xl border border-border bg-card p-6 text-foreground backdrop:bg-black/40"
    >
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">
            {mode === 'login' ? 'Вхід' : 'Реєстрація'}
          </h2>
          <p className="mt-1 text-sm text-muted">{reason}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрити"
          className="text-muted hover:text-foreground"
        >
          ✕
        </button>
      </div>
      <AuthForm mode={mode} onModeChange={setMode} onSuccess={onSuccess} />
    </dialog>
  );
}
