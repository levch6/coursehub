'use client';

import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/client-api';

/** How long the reason of a failed click stays on screen. */
const SHOWN_MS = 6000;

/**
 * A click that failed says why (a refused request, a lost connection) instead
 * of only undoing itself, which reads as "the button does not work". The API's
 * own message when it gave one, the fallback otherwise.
 */
export function useActionError(fallback: string) {
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [error]);
  return {
    error,
    fail: (reason: unknown) =>
      setError(reason instanceof ApiError ? reason.message : fallback),
    clear: () => setError(null),
  };
}

/**
 * Under the control, inside a `relative` parent. The live region is always
 * there, so a screen reader announces the message when it appears.
 */
export function ActionError({
  message,
  align = 'end',
}: {
  message: string | null;
  align?: 'start' | 'end';
}) {
  return (
    <span
      role="status"
      className={
        message
          ? `absolute top-full z-30 mt-2 w-max max-w-64 rounded-lg border border-line-2 bg-surface px-3 py-2 text-left text-[0.8125rem] leading-snug text-danger shadow-[0_20px_50px_-20px_var(--shadow-deep)] ${align === 'end' ? 'right-0' : 'left-0'}`
          : 'sr-only'
      }
    >
      {message}
    </span>
  );
}
