'use client';

import type { UserProfile } from '@coursehub/contracts';
import Link from 'next/link';
import { useState, type SubmitEvent } from 'react';
import { useLocalePath, useMessages } from '@/i18n/client';
import { api } from '@/lib/client-api';

export type AuthMode = 'login' | 'register';

const input =
  'h-11 w-full rounded-xl border border-line-2 bg-background px-3.5 transition-[border-color,box-shadow] focus:border-line-3 focus:shadow-[0_0_0_4px_var(--glow)]';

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

  async function submit(event: SubmitEvent<HTMLFormElement>) {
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
          <span className="mb-1.5 block font-medium">{t.name}</span>
          <input
            name="fullName"
            autoComplete="name"
            maxLength={100}
            className={input}
          />
        </label>
      )}
      <label className="block text-sm">
        <span className="mb-1.5 block font-medium">{t.email}</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className={input}
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1.5 block font-medium">{t.password}</span>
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
        <input name="remember" type="checkbox" className="box" />
        {t.remember}
      </label>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-danger/40 px-3.5 py-2.5 text-danger"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="h-11 w-full rounded-xl bg-foreground font-medium text-background transition-colors hover:bg-primary-hover disabled:opacity-60"
      >
        {pending ? t.wait : register ? t.submitRegister : t.submitLogin}
      </button>

      {register && (
        <p className="text-sm text-muted">
          {t.termsBefore}
          <Link
            href={link('/terms')}
            className="text-foreground underline underline-offset-4"
          >
            {t.termsLink}
          </Link>
          {t.privacyBefore}
          <Link
            href={link('/privacy')}
            className="text-foreground underline underline-offset-4"
          >
            {t.privacyLink}
          </Link>
          .
        </p>
      )}

      <div className="flex justify-between text-sm">
        {register ? (
          <button
            type="button"
            onClick={() => onModeChange?.('login')}
            className="text-foreground underline underline-offset-4"
          >
            {t.haveAccount}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onModeChange?.('register')}
              className="text-foreground underline underline-offset-4"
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
