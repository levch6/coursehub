'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useLocalePath, useMessages } from '@/i18n/client';
import { safeNext } from '@/lib/safe-next';
import { AuthForm, type AuthMode } from './auth-form';

export function AuthPanel({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const t = useMessages().auth;
  const link = useLocalePath();
  const params = useSearchParams();
  // without a page to return to: the home page in this language
  const next = params.get('next') ? safeNext(params.get('next')) : link('/');
  const query = params.toString() ? `?${params}` : '';

  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-line-2 bg-surface p-6 shadow-[0_30px_60px_-30px_var(--shadow-deep)] sm:p-8">
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.035em]">
        {mode === 'login' ? t.login : t.register}
      </h1>
      <p className="mt-2 mb-6 text-muted">{t.lead}</p>
      <AuthForm
        mode={mode}
        onModeChange={(m) =>
          router.replace(
            `${link(m === 'login' ? '/login' : '/register')}${query}`,
          )
        }
        onSuccess={() => {
          router.push(next);
          router.refresh();
        }}
      />
    </div>
  );
}
