import type { WishlistEntry, WishlistResponse } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { AlertToggle } from '@/components/alert-toggle';
import { CoursePrice } from '@/components/course-price';
import { PriceChart } from '@/components/price-chart';
import { PlatformBadge } from '@/components/platform-badge';
import { WishlistButton } from '@/components/wishlist-button';
import { formatDate, formatUah } from '@/lib/format';
import { getAsViewer, getViewer } from '@/lib/session';

export const metadata: Metadata = { title: 'Обране' };

export default function WishlistPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Обране</h1>
      <p className="mt-1 text-sm text-muted">
        Ми стежимо за цінами цих курсів і повідомимо, коли вони знизяться.
      </p>
      <Suspense
        fallback={
          <div className="mt-6 h-64 animate-pulse rounded-xl bg-card" />
        }
      >
        <Wishlist />
      </Suspense>
    </main>
  );
}

function PriceChange({ entry }: { entry: WishlistEntry }) {
  const now = entry.course.priceUah;
  const then = entry.basePriceUah;
  if (now === null || then === null || now === then) {
    return <span className="text-muted">Ціна без змін</span>;
  }
  const diff = now - then;
  return diff < 0 ? (
    <span className="font-medium text-success">
      Дешевше на {formatUah(-diff)} з моменту додавання
    </span>
  ) : (
    <span className="text-muted">Дорожче на {formatUah(diff)}</span>
  );
}

async function Wishlist() {
  const { user } = await getViewer();
  if (!user) redirect('/login?next=/wishlist');
  const { items } = (await getAsViewer<WishlistResponse>('/wishlist')) ?? {
    items: [],
  };

  if (items.length === 0) {
    return (
      <div className="mt-6 rounded-xl border border-dashed border-border p-10 text-center">
        <p className="font-medium">Поки що порожньо</p>
        <p className="mt-1 text-sm text-muted">
          Натисніть ♡ на картці курсу в{' '}
          <Link href="/courses" className="text-accent hover:underline">
            каталозі
          </Link>
          , щоб стежити за його ціною.
        </p>
      </div>
    );
  }

  return (
    <ul className="mt-6 space-y-3">
      {items.map((entry) => (
        <li
          key={entry.course.id}
          className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center"
        >
          <div className="min-w-0 flex-1">
            <PlatformBadge platform={entry.course.platform} />
            <Link
              href={`/courses/${entry.course.id}`}
              className="mt-1 block font-semibold hover:text-accent"
            >
              {entry.course.title}
            </Link>
            <p className="mt-1 text-xs text-muted">
              Додано {formatDate(entry.addedAt)}
              {entry.basePriceUah !== null &&
                `, ціна тоді ${formatUah(entry.basePriceUah)}`}
            </p>
            {entry.stale && (
              <p className="mt-1 text-xs text-warning">
                Курс зараз не відстежується (синхронізація востаннє бачила його{' '}
                {formatDate(entry.lastSeenAt)}): ціна може бути неактуальною,
                сповіщень про неї не буде.
              </p>
            )}
            <p className="mt-1 text-sm">
              <PriceChange entry={entry} />
            </p>
            <div className="mt-2">
              <AlertToggle
                courseId={entry.course.id}
                enabled={entry.alertEnabled}
              />
            </div>
            {entry.history.length > 1 && (
              <div className="mt-2 max-w-sm">
                <PriceChart points={entry.history} height={70} compact />
              </div>
            )}
          </div>
          <div className="flex items-center gap-4 sm:flex-col sm:items-end">
            <CoursePrice course={entry.course} />
            <WishlistButton courseId={entry.course.id} saved loggedIn />
          </div>
        </li>
      ))}
    </ul>
  );
}
