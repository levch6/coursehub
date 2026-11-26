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
    <div className="note-frame mx-auto w-full max-w-md bg-card p-6 shadow-[0_10px_30px_-18px_rgb(0_0_0/0.35)] sm:p-8">
      <h1 className="text-[1.75rem] font-bold tracking-tight">
        {mode === 'login' ? t.login : t.register}
      </h1>
      <p className="mt-1 mb-6 text-muted">{t.lead}</p>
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
