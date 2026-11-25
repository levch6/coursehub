'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/client-api';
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

  const label = saved
    ? 'В обраному: прибрати'
    : 'Додати в обране й стежити за ціною';
  return (
    <>
      <button
        type="button"
        disabled={pending}
        aria-pressed={saved}
        aria-label={variant === 'icon' ? label : undefined}
        title={variant === 'icon' ? label : undefined}
        onClick={() => (loggedIn ? toggle(!saved) : setAsking(true))}
        className={
          variant === 'icon'
            ? `relative z-10 grid size-11 place-items-center rounded-lg border bg-card transition-colors duration-150 hover:border-foreground disabled:opacity-60 ${saved ? 'border-serial/40 text-serial' : 'border-border text-muted hover:text-foreground'}`
            : `flex h-12 w-full items-center justify-center gap-2 rounded-lg border font-bold transition-colors duration-150 disabled:opacity-60 ${saved ? 'border-serial/40 text-serial' : 'border-border-strong hover:border-foreground'}`
        }
      >
        <HeartIcon filled={saved} size={20} />
        {variant === 'full' && (saved ? 'В обраному' : 'Додати в обране')}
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
