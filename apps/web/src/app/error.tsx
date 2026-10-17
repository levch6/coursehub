'use client';

import { useEffect } from 'react';

export default function Error({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  // the server logs the error under this id
  const digest =
    error instanceof Error && 'digest' in error ? String(error.digest) : null;

  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">Не вдалося завантажити дані</h1>
      <p className="mt-2 text-muted">
        Сервіс тимчасово недоступний. Спробуйте ще раз за хвилину.
      </p>
      <button
        type="button"
        // retry() fetches the page again; reset() would only re-render the failed result
        onClick={() => retry()}
        className="mt-6 h-10 rounded-lg bg-accent px-5 font-medium text-accent-foreground hover:opacity-90"
      >
        Спробувати ще раз
      </button>
      {digest && (
        <p className="mt-4 text-xs text-muted">Код помилки: {digest}</p>
      )}
    </main>
  );
}
