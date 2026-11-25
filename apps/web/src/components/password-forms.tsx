'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { api } from '@/lib/client-api';

const input =
  'h-12 w-full rounded-lg border border-border-strong bg-card px-3 outline-none transition-colors focus:border-accent';
const button =
  'h-12 w-full rounded-lg bg-accent font-bold text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-60';

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-[0_10px_30px_-18px_rgb(0_0_0/0.35)] sm:p-8">
      <h1 className="mb-5 text-[1.75rem] font-bold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

function Message({
  kind,
  children,
}: {
  kind: 'ok' | 'error';
  children: ReactNode;
}) {
  return (
    <p
      role={kind === 'error' ? 'alert' : 'status'}
      className={`rounded-lg px-3 py-2 text-sm ${kind === 'ok' ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'}`}
    >
      {children}
    </p>
  );
}

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await api('POST', '/auth/forgot-password', {
        email: new FormData(event.currentTarget).get('email'),
      });
      setSent(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Panel title="Відновлення пароля">
      {sent ? (
        <Message kind="ok">
          Якщо такий email зареєстровано, ми надіслали лист із посиланням. Воно
          дійсне 1 годину.
        </Message>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-sm">
            <span className="mb-1.5 block font-bold">Email акаунта</span>
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              className={input}
            />
          </label>
          {error && <Message kind="error">{error}</Message>}
          <button type="submit" disabled={pending} className={button}>
            Надіслати посилання
          </button>
        </form>
      )}
    </Panel>
  );
}

export function ResetPasswordForm() {
  const token = useSearchParams().get('token') ?? '';
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get('password') !== form.get('confirm')) {
      setError('Паролі не збігаються');
      return;
    }
    setPending(true);
    setError(null);
    try {
      await api('POST', '/auth/reset-password', {
        token,
        password: form.get('password'),
      });
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }

  if (!token) {
    return (
      <Panel title="Новий пароль">
        <Message kind="error">
          У посиланні немає токена. Запросіть нове.
        </Message>
      </Panel>
    );
  }
  return (
    <Panel title="Новий пароль">
      {done ? (
        <Message kind="ok">
          Пароль змінено, інші сесії завершено.{' '}
          <Link href="/login" className="underline">
            Увійти
          </Link>
        </Message>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-sm">
            <span className="mb-1.5 block font-bold">Новий пароль</span>
            <input
              name="password"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              className={input}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-bold">Ще раз</span>
            <input
              name="confirm"
              type="password"
              required
              autoComplete="new-password"
              className={input}
            />
          </label>
          {error && <Message kind="error">{error}</Message>}
          <button type="submit" disabled={pending} className={button}>
            Зберегти пароль
          </button>
        </form>
      )}
    </Panel>
  );
}

export function ChangePasswordForm() {
  const [status, setStatus] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setStatus(null);
    try {
      await api('POST', '/me/password', {
        currentPassword: form.get('currentPassword'),
        newPassword: form.get('newPassword'),
      });
      formElement.reset();
      setStatus({ kind: 'ok', text: 'Пароль змінено, інші сесії завершено' });
    } catch (e) {
      setStatus({ kind: 'error', text: (e as Error).message });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm">
        <span className="mb-1.5 block font-bold">Поточний пароль</span>
        <input
          name="currentPassword"
          type="password"
          required
          autoComplete="current-password"
          className={input}
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1.5 block font-bold">Новий пароль</span>
        <input
          name="newPassword"
          type="password"
          required
          minLength={8}
          maxLength={72}
          autoComplete="new-password"
          className={input}
        />
      </label>
      {status && <Message kind={status.kind}>{status.text}</Message>}
      <button
        type="submit"
        disabled={pending}
        className={`${button} sm:w-auto sm:px-5`}
      >
        Змінити пароль
      </button>
    </form>
  );
}
