import type { UnmappedCategory } from '@coursehub/contracts';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CategoryMapper } from '@/components/admin/category-mapper';
import { requireAdmin } from '@/lib/admin';
import { getCategories } from '@/lib/api';
import { getAsViewer } from '@/lib/session';

export const metadata: Metadata = { title: 'Незіставлені категорії' };

export default function UnmappedPage() {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-[4px] bg-card" />}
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
  return (
    <div>
      <h2 className="text-2xl font-bold">Незіставлені категорії</h2>
      <p className="mt-1 mb-4 text-sm text-muted">
        Назви категорій платформ, яких немає в таблиці відповідностей. Курси
        лише з такими категоріями потрапляють в «Інше». Після зіставлення курси
        платформи перерозподіляються одразу, а пошук оновлюється у фоні.
      </p>
      {!items || items.length === 0 ? (
        <p className="rounded-[4px] border border-dashed border-border p-8 text-center text-sm text-muted">
          Усі категорії зіставлено.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={`${item.platform}/${item.name}`}
              className="flex flex-col gap-2 rounded-[4px] border border-border-strong bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="font-bold">{item.name}</div>
                <div className="text-sm text-muted">
                  {item.platform}, курсів: {item.courses}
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
