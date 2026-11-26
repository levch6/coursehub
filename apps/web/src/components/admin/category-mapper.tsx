'use client';

import type { CategoryNode, UnmappedCategory } from '@coursehub/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useLocale, useMessages } from '@/i18n/client';
import { categoryName } from '@/i18n/locales';
import { api } from '@/lib/client-api';

export function CategoryMapper({
  item,
  categories,
}: {
  item: UnmappedCategory;
  categories: CategoryNode[];
}) {
  const router = useRouter();
  const locale = useLocale();
  const t = useMessages().admin.unmapped;
  const name = (c: { name: string; nameEn: string }) => categoryName(c, locale);
  const [slug, setSlug] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={slug}
        onChange={(e) => setSlug(e.target.value)}
        aria-label={t.categoryFor(item.name)}
        className="h-9 rounded-lg border border-line bg-surface px-2 text-sm"
      >
        <option value="">{t.choose}</option>
        {categories.map((root) => (
          <optgroup key={root.slug} label={name(root)}>
            <option value={root.slug}>{name(root)}</option>
            {root.children.map((child) => (
              <option key={child.slug} value={child.slug}>
                {name(root)} › {name(child)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <button
        type="button"
        disabled={!slug}
        onClick={async () => {
          try {
            await api('PUT', '/admin/category-map', {
              platform: item.platform,
              externalName: item.name,
              categorySlug: slug,
            });
            router.refresh();
          } catch (e) {
            setStatus((e as Error).message);
          }
        }}
        className="h-9 rounded-lg bg-foreground px-3 text-sm font-semibold text-background disabled:opacity-50"
      >
        {t.map}
      </button>
      {status && (
        <span role="alert" className="text-sm text-danger">
          {status}
        </span>
      )}
    </div>
  );
}
