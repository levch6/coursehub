'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/client-api';

export function RunNowButton({
  code,
  disabled,
}: {
  code: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState<{ pending: boolean; error?: string }>({
    pending: false,
  });
  return (
    <span className="inline-flex flex-col items-start">
      <button
        type="button"
        disabled={disabled || state.pending}
        onClick={async () => {
          setState({ pending: true });
          try {
            await api('POST', `/admin/platforms/${code}/sync`);
            setState({ pending: false });
            router.refresh();
          } catch (e) {
            setState({ pending: false, error: (e as Error).message });
          }
        }}
        className="rounded-lg bg-accent px-3 py-1 text-xs font-medium text-accent-foreground hover:opacity-90 disabled:opacity-50"
      >
        {state.pending ? 'Запуск…' : 'Запустити зараз'}
      </button>
      {state.error && (
        <span role="alert" className="mt-1 text-xs text-danger">
          {state.error}
        </span>
      )}
    </span>
  );
}
