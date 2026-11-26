import type { UnmappedCategory } from '@coursehub/contracts';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CategoryMapper } from '@/components/admin/category-mapper';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { requireAdmin } from '@/lib/admin';
import { getCategories } from '@/lib/api';
import { getAsViewer } from '@/lib/session';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages[await getLocale()].admin.unmapped.title };
}

export default function UnmappedPage() {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-[4px] bg-surface" />}
    >
      <Unmapped />
    </Suspense>
  );
}

async function Unmapped() {
  await requireAdmin('/admin/categories');
  const [items, categories] = await Promise.all([
    getAsViewer<UnmappedCategory[]>('/admin/categories/unmapped'),
    getCategories(),
  ]);
  const t = messages[await getLocale()].admin.unmapped;
  return (
    <div>
      <h2 className="text-2xl font-semibold">{t.title}</h2>
      <p className="mt-1 mb-4 text-sm text-muted">{t.intro}</p>
      {!items || items.length === 0 ? (
        <p className="rounded-[4px] border border-dashed border-line p-8 text-center text-sm text-muted">
          {t.allMapped}
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={`${item.platform}/${item.name}`}
              className="flex flex-col gap-2 rounded-[4px] border border-line-2 bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="font-semibold">{item.name}</div>
                <div className="text-sm text-muted">
                  {t.courses(item.platform, item.courses)}
                </div>
              </div>
              <CategoryMapper
                item={item}
                categories={categories.filter((c) => c.slug !== 'other')}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
