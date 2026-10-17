'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/client-api';
import { AuthDialog } from './auth-dialog';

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
  const [saved, setSaved] = useState(initiallySaved);
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);

  async function toggle(save: boolean) {
    setPending(true);
    setSaved(save);
    try {
      await api(save ? 'PUT' : 'DELETE', `/wishlist/${courseId}`);
      router.refresh();
    } catch {
      setSaved(!save);
    } finally {
      setPending(false);
    }
  }

  const label = saved ? 'В обраному, стежимо за ціною' : 'Стежити за ціною';
  return (
    <>
      <button
        type="button"
        disabled={pending}
        aria-pressed={saved}
        aria-label={label}
        title={label}
        onClick={() => (loggedIn ? toggle(!saved) : setAsking(true))}
        className={
          variant === 'icon'
            ? `relative z-10 flex size-8 items-center justify-center rounded-full border border-border bg-card text-base hover:border-accent ${saved ? 'text-red-500' : 'text-muted'}`
            : `flex h-11 w-full items-center justify-center gap-2 rounded-lg border font-medium ${saved ? 'border-red-500/40 text-red-600' : 'border-border hover:border-accent'}`
        }
      >
        <span aria-hidden>{saved ? '♥' : '♡'}</span>
        {variant === 'full' && (saved ? 'В обраному' : 'Стежити за ціною')}
      </button>
      {asking && (
        <AuthDialog
          open
          reason="Увійдіть, щоб зберегти курс і отримати лист, коли ціна знизиться."
          onClose={() => setAsking(false)}
          onSuccess={() => {
            setAsking(false);
            void toggle(true);
          }}
        />
      )}
    </>
  );
}
