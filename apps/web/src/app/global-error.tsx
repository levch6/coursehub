'use client';

import { useEffect } from 'react';

/**
 * An error in the root layout itself: this page replaces the whole document,
 * without the app's styles, so it carries its own.
 */
const TEXT = {
  uk: {
    title: 'Помилка | CourseHub',
    heading: 'Щось пішло не так',
    lead: 'Сторінку не вдалося відкрити. Спробуйте ще раз за хвилину.',
    retry: 'Спробувати ще раз',
    code: 'Код помилки:',
  },
  en: {
    title: 'Error | CourseHub',
    heading: 'Something went wrong',
    lead: 'The page could not be opened. Try again in a minute.',
    retry: 'Try again',
    code: 'Error code:',
  },
};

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

  // the root layout (and its dictionaries) failed: the language comes from the address
  const en =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/en');
  const t = en ? TEXT.en : TEXT.uk;
  return (
    <html lang={en ? 'en' : 'uk'}>
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          fontFamily: 'system-ui, sans-serif',
          background: '#fff',
          color: '#0a0a0a',
        }}
      >
        <title>{t.title}</title>
        <main style={{ maxWidth: 480, padding: 16, textAlign: 'center' }}>
          <h1 style={{ fontSize: 28, letterSpacing: '-0.03em' }}>
            {t.heading}
          </h1>
          <p style={{ color: '#545454' }}>{t.lead}</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              marginTop: 16,
              height: 40,
              padding: '0 20px',
              border: 0,
              borderRadius: 10,
              background: '#0a0a0a',
              color: '#fff',
              fontSize: 16,
              cursor: 'pointer',
            }}
          >
            {t.retry}
          </button>
          {digest && (
            <p
              style={{
                marginTop: 16,
                fontSize: 12,
                color: '#666',
                fontFamily: 'ui-monospace, monospace',
              }}
            >
              {t.code} {digest}
            </p>
          )}
        </main>
      </body>
    </html>
  );
}
