'use client';

import type { AdminPlatform } from '@coursehub/contracts';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { adminPath } from '@/i18n/locales';
import { api } from '@/lib/client-api';

const input =
  'h-10 w-full rounded-lg border border-border bg-card px-3 text-sm focus:border-accent';

/** Create a data source or edit one: URL, parsing type, cron schedule, cap, active. */
export function PlatformForm({ platform }: { platform?: AdminPlatform }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      ...(platform ? {} : { code: form.get('code') }),
      name: form.get('name'),
      baseUrl: form.get('baseUrl'),
      parseType: form.get('parseType'),
      cronExpr: String(form.get('cronExpr') ?? ''),
      maxCourses: Number(form.get('maxCourses')),
      isActive: form.get('isActive') === 'on',
    };
    setPending(true);
    setError(null);
    try {
      await (platform
        ? api('PATCH', `/admin/platforms/${platform.id}`, body)
        : api('POST', '/admin/platforms', body));
      router.push(adminPath('/admin'));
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
          <span className="mb-1 block text-muted">
            Код (латиницею, назавжди)
          </span>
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
        <span className="mb-1 block text-muted">Назва</span>
        <input
          name="name"
          required
          defaultValue={platform?.name}
          className={input}
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">Адреса сайту</span>
        <input
          name="baseUrl"
          type="url"
          required
          defaultValue={platform?.baseUrl}
          className={input}
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">Тип отримання даних</span>
        <select
          name="parseType"
          defaultValue={platform?.parseType ?? 'scraping'}
          className={input}
        >
          <option value="api">API</option>
          <option value="scraping">Скрапінг</option>
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">
          Розклад (cron, київський час; порожньо — лише вручну)
        </span>
        <input
          name="cronExpr"
          defaultValue={platform?.cronExpr ?? ''}
          placeholder="0 3 * * *"
          className={`${input} font-mono`}
        />
        <span className="mt-1 block text-sm text-muted">
          «0 3 * * *» — щодня о 3:00; «30 2 * * 1-5» — у будні о 2:30
        </span>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">Ліміт курсів за запуск</span>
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
        Активне (синхронізується за розкладом, показується в каталозі)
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
        className="h-10 rounded-lg bg-accent px-5 font-bold text-accent-foreground hover:opacity-90 disabled:opacity-60"
      >
        {platform ? 'Зберегти' : 'Додати джерело'}
      </button>
    </form>
  );
}
