'use client';

import {
  NOTIFICATION_FREQUENCIES,
  type NotificationFrequency,
  type UserProfile,
} from '@coursehub/contracts';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api } from '@/lib/client-api';
import { FREQUENCY_LABELS } from '@/lib/format';

const input =
  'h-12 w-full rounded-lg border border-border-strong bg-card px-3 outline-none transition-colors focus:border-accent';

export function ProfileForm({ user }: { user: UserProfile }) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setStatus(null);
    try {
      await api('PATCH', '/me', {
        fullName: String(form.get('fullName') ?? ''),
        notifFrequency: form.get('notifFrequency') as NotificationFrequency,
      });
      setStatus('Збережено');
      router.refresh();
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm">
        <span className="mb-1.5 block font-bold">Email</span>
        <input value={user.email} disabled className={`${input} opacity-70`} />
      </label>
      <label className="block text-sm">
        <span className="mb-1.5 block font-bold">Імʼя</span>
        <input
          name="fullName"
          defaultValue={user.fullName ?? ''}
          maxLength={100}
          autoComplete="name"
          className={input}
        />
      </label>
      <fieldset className="text-sm">
        <legend className="mb-2 text-muted">Листи про зниження цін</legend>
        <div className="space-y-1.5">
          {NOTIFICATION_FREQUENCIES.map((frequency) => (
            <label key={frequency} className="flex items-center gap-2">
              <input
                type="radio"
                name="notifFrequency"
                value={frequency}
                defaultChecked={user.notifFrequency === frequency}
                className="size-[1.125rem]"
              />
              {FREQUENCY_LABELS[frequency]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="h-12 rounded-lg bg-accent px-6 font-bold text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          Зберегти
        </button>
        {status && (
          <span role="status" className="text-sm text-muted">
            {status}
          </span>
        )}
      </div>
    </form>
  );
}
