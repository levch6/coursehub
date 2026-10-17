'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { safeNext } from '@/lib/safe-next';
import { AuthForm, type AuthMode } from './auth-form';

export function AuthPanel({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const query = params.toString() ? `?${params}` : '';

  return (
    <div className="mx-auto w-full max-w-sm rounded-xl border border-border bg-card p-6">
      <h1 className="mb-4 text-xl font-semibold">
        {mode === 'login' ? 'Вхід' : 'Реєстрація'}
      </h1>
      <AuthForm
        mode={mode}
        onModeChange={(m) =>
          router.replace(`${m === 'login' ? '/login' : '/register'}${query}`)
        }
        onSuccess={() => {
          router.push(next);
          router.refresh();
        }}
      />
    </div>
  );
}
