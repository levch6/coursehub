'use client';

import type { UserProfile } from '@coursehub/contracts';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { api } from '@/lib/client-api';

export type AuthMode = 'login' | 'register';

const input =
  'h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none focus:border-accent';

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
          <span className="mb-1 block text-muted">
            Ім&apos;я (необов&apos;язково)
          </span>
          <input
            name="fullName"
            autoComplete="name"
            maxLength={100}
            className={input}
          />
        </label>
      )}
      <label className="block text-sm">
        <span className="mb-1 block text-muted">Email</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className={input}
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">Пароль</span>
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
          <span className="mt-1 block text-xs text-muted">
            Щонайменше 8 символів, літери й цифри
          </span>
        )}
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          name="remember"
          type="checkbox"
          className="size-4 accent-accent"
        />
        Запам&apos;ятати мене
      </label>

      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-600"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="h-10 w-full rounded-lg bg-accent font-medium text-accent-foreground hover:opacity-90 disabled:opacity-60"
      >
        {pending ? 'Зачекайте…' : register ? 'Зареєструватися' : 'Увійти'}
      </button>

      <div className="flex justify-between text-sm">
        {register ? (
          <button
            type="button"
            onClick={() => onModeChange?.('login')}
            className="text-accent hover:underline"
          >
            Вже є акаунт? Увійти
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onModeChange?.('register')}
              className="text-accent hover:underline"
            >
              Зареєструватися
            </button>
            <Link
              href="/forgot-password"
              className="text-muted hover:text-foreground"
            >
              Забули пароль?
            </Link>
          </>
        )}
      </div>
    </form>
  );
}
