'use client';

import {
  NOTIFICATION_FREQUENCIES,
  type NotificationFrequency,
  type UserProfile,
} from '@coursehub/contracts';
import { useRouter } from 'next/navigation';
import { useState, type SubmitEvent } from 'react';
import { api } from '@/lib/client-api';
import { formText } from '@/lib/form';
import { useMessages } from '@/i18n/client';

/** Each language named in itself. */
const LETTER_LANGUAGES = [
  { value: 'uk', label: 'Українська' },
  { value: 'en', label: 'English' },
] as const;

const input =
  'h-11 w-full rounded-xl border border-line-2 bg-background px-3.5 transition-[border-color,box-shadow] focus:border-line-3 focus:shadow-[0_0_0_4px_var(--glow)]';

export function ProfileForm({ user }: { user: UserProfile }) {
  const router = useRouter();
  const messages = useMessages();
  const t = messages.profile;
  const [status, setStatus] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setStatus(null);
    try {
      await api('PATCH', '/me', {
        fullName: formText(form, 'fullName'),
        notifFrequency: form.get('notifFrequency') as NotificationFrequency,
        locale: form.get('locale') as UserProfile['locale'],
      });
      setStatus(t.saved);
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
        <span className="mb-1.5 block font-medium">{t.email}</span>
        <input value={user.email} disabled className={`${input} text-muted`} />
      </label>
      <label className="block text-sm">
        <span className="mb-1.5 block font-medium">{t.name}</span>
        <input
          name="fullName"
          defaultValue={user.fullName ?? ''}
          maxLength={100}
          autoComplete="name"
          className={input}
        />
      </label>
      <fieldset className="text-sm">
        <legend className="mb-2.5 font-medium">{t.letters}</legend>
        <div className="space-y-1.5">
          {NOTIFICATION_FREQUENCIES.map((frequency) => (
            <label key={frequency} className="flex items-center gap-2">
              <input
                type="radio"
                name="notifFrequency"
                value={frequency}
                defaultChecked={user.notifFrequency === frequency}
                className="box"
              />
              {messages.frequencies[frequency]}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="text-sm">
        <legend className="mb-2.5 font-medium">{t.letterLanguage}</legend>
        <div className="flex gap-5">
          {LETTER_LANGUAGES.map(({ value, label }) => (
            <label key={value} lang={value} className="flex items-center gap-2">
              <input
                type="radio"
                name="locale"
                value={value}
                defaultChecked={user.locale === value}
                className="box"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="h-11 rounded-xl bg-foreground px-5 font-medium text-background transition-colors hover:bg-primary-hover disabled:opacity-60"
        >
          {t.save}
        </button>
        {status && (
          <span role="status" className="text-sm text-dim">
            {status}
          </span>
        )}
      </div>
    </form>
  );
}
