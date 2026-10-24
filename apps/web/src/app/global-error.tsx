'use client';

import { useEffect } from 'react';

/**
 * An error in the root layout itself: this page replaces the whole document,
 * without the app's styles, so it carries its own.
 */
export default function GlobalError({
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
    <html lang="uk">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          fontFamily: 'system-ui, sans-serif',
          background: '#f6f6f8',
          color: '#18181b',
        }}
      >
        <title>Помилка | CourseHub</title>
        <main style={{ maxWidth: 480, padding: 16, textAlign: 'center' }}>
          <h1 style={{ fontSize: 24 }}>Щось пішло не так</h1>
          <p style={{ color: '#6b6b76' }}>
            Сторінку не вдалося відкрити. Спробуйте ще раз за хвилину.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              marginTop: 16,
              height: 40,
              padding: '0 20px',
              border: 0,
              borderRadius: 8,
              background: '#4f46e5',
              color: '#fff',
              fontSize: 16,
              cursor: 'pointer',
            }}
          >
            Спробувати ще раз
          </button>
          {digest && (
            <p style={{ marginTop: 16, fontSize: 12, color: '#6b6b76' }}>
              Код помилки: {digest}
            </p>
          )}
        </main>
      </body>
    </html>
  );
}
