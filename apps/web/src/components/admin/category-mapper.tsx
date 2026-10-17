'use client';

import type { CategoryNode, UnmappedCategory } from '@coursehub/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/client-api';

export function CategoryMapper({
  item,
  categories,
}: {
  item: UnmappedCategory;
  categories: CategoryNode[];
}) {
  const router = useRouter();
  const [slug, setSlug] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={slug}
        onChange={(e) => setSlug(e.target.value)}
        aria-label={`Категорія для «${item.name}»`}
        className="h-9 rounded-lg border border-border bg-card px-2 text-sm"
      >
        <option value="">Оберіть категорію…</option>
        {categories.map((root) => (
          <optgroup key={root.slug} label={root.name}>
            <option value={root.slug}>{root.name}</option>
            {root.children.map((child) => (
              <option key={child.slug} value={child.slug}>
                {root.name} › {child.name}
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
        className="h-9 rounded-lg bg-accent px-3 text-sm font-medium text-accent-foreground disabled:opacity-50"
      >
        Зіставити
      </button>
      {status && (
        <span role="alert" className="text-sm text-red-600">
          {status}
        </span>
      )}
    </div>
  );
}
