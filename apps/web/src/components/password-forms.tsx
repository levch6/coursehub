'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type SubmitEvent, type ReactNode } from 'react';
import { useLocalePath, useMessages } from '@/i18n/client';
import { api } from '@/lib/client-api';

const input =
  'h-11 w-full rounded-xl border border-line-2 bg-background px-3.5 transition-[border-color,box-shadow] focus:border-line-3 focus:shadow-[0_0_0_4px_var(--glow)]';
const button =
  'h-11 w-full rounded-xl bg-foreground font-medium text-background transition-colors hover:bg-primary-hover disabled:opacity-60';

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-line-2 bg-surface p-6 shadow-[0_30px_60px_-30px_var(--shadow-deep)] sm:p-8">
      <h1 className="mb-5 text-[1.75rem] leading-tight font-semibold tracking-[-0.035em]">
        {title}
      </h1>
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
      className={`rounded-xl border px-3.5 py-2.5 text-sm ${kind === 'ok' ? 'border-line-2 text-foreground' : 'border-danger/40 text-danger'}`}
    >
      {children}
    </p>
  );
}

export function ForgotPasswordForm() {
  const t = useMessages().password;
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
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
    <Panel title={t.forgotTitle}>
      {sent ? (
        <Message kind="ok">{t.sent}</Message>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">{t.accountEmail}</span>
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
            {t.sendLink}
          </button>
        </form>
      )}
    </Panel>
  );
}

export function ResetPasswordForm() {
  const t = useMessages().password;
  const link = useLocalePath();
  const token = useSearchParams().get('token') ?? '';
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get('password') !== form.get('confirm')) {
      setError(t.mismatch);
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
      <Panel title={t.resetTitle}>
        <Message kind="error">{t.noToken}</Message>
      </Panel>
    );
  }
  return (
    <Panel title={t.resetTitle}>
      {done ? (
        <Message kind="ok">
          {t.changed}{' '}
          <Link href={link('/login')} className="underline">
            {t.login}
          </Link>
        </Message>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">{t.newPassword}</span>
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
            <span className="mb-1.5 block font-medium">{t.again}</span>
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
            {t.savePassword}
          </button>
        </form>
      )}
    </Panel>
  );
}

export function ChangePasswordForm() {
  const t = useMessages().password;
  const [status, setStatus] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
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
      setStatus({ kind: 'ok', text: t.changedShort });
    } catch (e) {
      setStatus({ kind: 'error', text: (e as Error).message });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm">
        <span className="mb-1.5 block font-medium">{t.current}</span>
        <input
          name="currentPassword"
          type="password"
          required
          autoComplete="current-password"
          className={input}
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1.5 block font-medium">{t.newPassword}</span>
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
        {t.change}
      </button>
    </form>
  );
}

/**
 * Deletes the account after the password is typed again. Folded away by
 * default: nobody should reach the button by accident.
 */
export function DeleteAccountForm() {
  const t = useMessages().profile;
  const router = useRouter();
  const link = useLocalePath();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await api('DELETE', '/me', { password: form.get('password') });
      router.push(link('/'));
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setPending(false);
    }
  }

  return (
    <details className="group">
      <summary className="cursor-pointer text-lg font-semibold tracking-[-0.015em] text-danger">
        {t.deleteTitle}
      </summary>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <p className="text-sm leading-relaxed text-muted">{t.deleteLead}</p>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">{t.deletePassword}</span>
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className={input}
          />
        </label>
        {error && <Message kind="error">{error}</Message>}
        <button
          type="submit"
          disabled={pending}
          className="h-11 w-full rounded-xl border border-danger px-5 font-medium text-danger transition-colors hover:bg-danger hover:text-background disabled:opacity-60 sm:w-auto"
        >
          {t.deleteSubmit}
        </button>
      </form>
    </details>
  );
}
