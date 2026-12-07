'use client';

import { useEffect } from 'react';
import { useMessages } from '@/i18n/client';

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const t = useMessages().errors;
  useEffect(() => {
    console.error(error);
  }, [error]);
  // the server logs the error under this id
  const digest =
    error instanceof Error && 'digest' in error ? String(error.digest) : null;

  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-[2rem] leading-tight font-semibold tracking-[-0.04em] sm:text-[2.75rem]">
        {t.loadFailed}
      </h1>
      <p className="mt-3 text-muted">{t.unavailable}</p>
      <button
        type="button"
        // retry() fetches the page again; reset() would only re-render the failed result
        onClick={() => retry()}
        className="mt-8 h-11 rounded-xl bg-foreground px-5 font-medium text-background transition-colors hover:bg-primary-hover"
      >
        {t.retry}
      </button>
      {digest && (
        <p className="mt-4 font-mono text-xs text-dim">{t.code(digest)}</p>
      )}
    </main>
  );
}
