'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMessages } from '@/i18n/client';
import { api } from '@/lib/client-api';

export function RunNowButton({
  code,
  disabled,
}: {
  code: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const t = useMessages().admin;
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
        className="h-9 rounded-lg border border-border-strong bg-card px-3 text-sm font-bold whitespace-nowrap transition-colors hover:border-foreground disabled:opacity-50"
      >
        {state.pending ? t.starting : t.runNow}
      </button>
      {state.error && (
        <span role="alert" className="mt-1 text-sm text-danger">
          {state.error}
        </span>
      )}
    </span>
  );
}
