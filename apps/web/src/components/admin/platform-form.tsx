'use client';

import type { AdminPlatform } from '@coursehub/contracts';
import { useRouter } from 'next/navigation';
import { useState, type SubmitEvent } from 'react';
import { useLocalePath, useMessages } from '@/i18n/client';
import { api } from '@/lib/client-api';
import { formText } from '@/lib/form';

const input =
  'h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm focus:border-line-3';

/** Create a data source or edit one: URL, parsing type, cron schedule, cap, active. */
export function PlatformForm({ platform }: { platform?: AdminPlatform }) {
  const router = useRouter();
  const link = useLocalePath();
  const all = useMessages().admin;
  const t = all.platform;
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      ...(platform ? {} : { code: form.get('code') }),
      name: form.get('name'),
      baseUrl: form.get('baseUrl'),
      parseType: form.get('parseType'),
      cronExpr: formText(form, 'cronExpr'),
      maxCourses: Number(form.get('maxCourses')),
      isActive: form.get('isActive') === 'on',
    };
    setPending(true);
    setError(null);
    try {
      await (platform
        ? api('PATCH', `/admin/platforms/${platform.id}`, body)
        : api('POST', '/admin/platforms', body));
      router.push(link('/admin'));
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {!platform && (
        <label className="block text-sm">
          <span className="mb-1 block text-muted">{t.code}</span>
          <input
            name="code"
            required
            pattern="[a-z0-9-]{2,40}"
            placeholder="futurelearn"
            className={input}
          />
        </label>
      )}
      <label className="block text-sm">
        <span className="mb-1 block text-muted">{t.name}</span>
        <input
          name="name"
          required
          defaultValue={platform?.name}
          className={input}
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">{t.baseUrl}</span>
        <input
          name="baseUrl"
          type="url"
          required
          defaultValue={platform?.baseUrl}
          className={input}
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">{t.parseType}</span>
        <select
          name="parseType"
          defaultValue={platform?.parseType ?? 'scraping'}
          className={input}
        >
          <option value="api">{all.parseTypes.api}</option>
          <option value="scraping">{all.parseTypes.scraping}</option>
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">{t.schedule}</span>
        <input
          name="cronExpr"
          defaultValue={platform?.cronExpr ?? ''}
          placeholder="0 3 * * *"
          className={`${input} font-mono`}
        />
        <span className="mt-1 block text-sm text-muted">{t.scheduleHint}</span>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">{t.maxCourses}</span>
        <input
          name="maxCourses"
          type="number"
          min={1}
          max={100000}
          required
          defaultValue={platform?.maxCourses ?? 2000}
          className={input}
        />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          name="isActive"
          type="checkbox"
          defaultChecked={platform?.isActive ?? true}
          className="size-4 accent-accent"
        />
        {t.active}
      </label>
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger"
        >
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="h-10 rounded-lg bg-foreground px-5 font-semibold text-background hover:bg-primary-hover disabled:opacity-60"
      >
        {platform ? t.save : t.add}
      </button>
    </form>
  );
}
