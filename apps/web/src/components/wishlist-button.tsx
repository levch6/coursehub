'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMessages } from '@/i18n/client';
import { api } from '@/lib/client-api';
import { ActionError, useActionError } from './action-error';
import { AuthDialog } from './auth-dialog';
import { HeartIcon } from './icons';

/** Save a course and follow its price; asks to sign in only when clicked by a guest. */
export function WishlistButton({
  courseId,
  saved: initiallySaved,
  loggedIn,
  variant = 'icon',
}: {
  courseId: number;
  saved: boolean;
  loggedIn: boolean;
  variant?: 'icon' | 'full';
}) {
  const router = useRouter();
  const t = useMessages().wishlistButton;
  const [saved, setSaved] = useState(initiallySaved);
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  const failure = useActionError(t.failed);

  async function toggle(save: boolean) {
    setPending(true);
    setSaved(save);
    failure.clear();
    try {
      await api(save ? 'PUT' : 'DELETE', `/wishlist/${courseId}`);
      router.refresh();
    } catch (error) {
      setSaved(!save);
      failure.fail(error);
    } finally {
      setPending(false);
    }
  }

  const label = saved ? t.remove : t.add;
  return (
    <span
      className={`relative z-10 ${variant === 'icon' ? 'inline-flex' : 'block'}`}
    >
      <button
        type="button"
        disabled={pending}
        aria-pressed={saved}
        aria-label={variant === 'icon' ? label : undefined}
        title={variant === 'icon' ? label : undefined}
        onClick={() => (loggedIn ? toggle(!saved) : setAsking(true))}
        className={
          variant === 'icon'
            ? `grid size-10 place-items-center rounded-lg border transition-colors disabled:opacity-60 ${saved ? 'border-foreground bg-foreground text-background' : 'border-line-2 text-muted hover:border-line-3 hover:text-foreground'}`
            : `flex h-11 w-full items-center justify-center gap-2 rounded-xl border px-3 font-medium transition-colors disabled:opacity-60 ${saved ? 'border-foreground bg-foreground text-background' : 'border-line-2 hover:border-line-3 hover:bg-surface-2'}`
        }
      >
        <HeartIcon filled={saved} size={17} />
        {variant === 'full' && (saved ? t.saved : t.save)}
      </button>
      <ActionError message={failure.error} />
      {asking && (
        <AuthDialog
          open
          reason={t.reason}
          onClose={() => setAsking(false)}
          onSuccess={() => {
            setAsking(false);
            void toggle(true);
          }}
        />
      )}
    </span>
  );
}
