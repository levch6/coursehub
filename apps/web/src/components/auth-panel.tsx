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
    <div className="mx-auto w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-[0_10px_30px_-18px_rgb(0_0_0/0.35)] sm:p-8">
      <h1 className="text-[1.75rem] font-bold tracking-tight">
        {mode === 'login' ? 'Вхід' : 'Реєстрація'}
      </h1>
      <p className="mt-1 mb-6 text-muted">
        Акаунт потрібен лише для обраного й листів, коли курс подешевшає. Шукати
        й порівнювати можна без нього.
      </p>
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
