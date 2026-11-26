'use client';

import type { UserProfile } from '@coursehub/contracts';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useLocalePath, useMessages } from '@/i18n/client';
import { api } from '@/lib/client-api';

export type AuthMode = 'login' | 'register';

const input =
  'h-12 w-full rounded-lg border border-border-strong bg-card px-3 transition-colors focus:border-accent';

/** Login or registration; the session arrives as httpOnly cookies set by the API. */
export function AuthForm({
  mode,
  onModeChange,
  onSuccess,
}: {
  mode: AuthMode;
  onModeChange?: (mode: AuthMode) => void;
  onSuccess: (user: UserProfile) => void;
}) {
  const t = useMessages().auth;
  const link = useLocalePath();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const register = mode === 'register';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const user = await api<UserProfile>('POST', `/auth/${mode}`, {
        email: form.get('email'),
        password: form.get('password'),
        remember: form.get('remember') === 'on',
        ...(register && { fullName: form.get('fullName') || undefined }),
      });
      onSuccess(user);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {register && (
        <label className="block text-sm">
          <span className="mb-1.5 block font-bold">{t.name}</span>
          <input
            name="fullName"
            autoComplete="name"
            maxLength={100}
            className={input}
          />
        </label>
      )}
      <label className="block text-sm">
        <span className="mb-1.5 block font-bold">{t.email}</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className={input}
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1.5 block font-bold">{t.password}</span>
        <input
          name="password"
          type="password"
          required
          minLength={register ? 8 : undefined}
          maxLength={72}
          autoComplete={register ? 'new-password' : 'current-password'}
          className={input}
        />
        {register && (
          <span className="mt-1 block text-sm text-muted">
            {t.passwordHint}
          </span>
        )}
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input name="remember" type="checkbox" className="size-[1.125rem]" />
        {t.remember}
      </label>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-danger"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="h-12 w-full rounded-lg bg-accent font-bold text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending ? t.wait : register ? t.submitRegister : t.submitLogin}
      </button>

      <div className="flex justify-between text-sm">
        {register ? (
          <button
            type="button"
            onClick={() => onModeChange?.('login')}
            className="text-accent underline underline-offset-4"
          >
            {t.haveAccount}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onModeChange?.('register')}
              className="text-accent underline underline-offset-4"
            >
              {t.submitRegister}
            </button>
            <Link
              href={link('/forgot-password')}
              className="text-muted hover:text-foreground"
            >
              {t.forgot}
            </Link>
          </>
        )}
      </div>
    </form>
  );
}
