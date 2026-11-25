import type { WishlistEntry, WishlistResponse } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { AlertToggle } from '@/components/alert-toggle';
import { CourseCover } from '@/components/course-cover';
import { AlertIcon, HeartIcon } from '@/components/icons';
import { PlatformBadge } from '@/components/platform-badge';
import { PriceChart } from '@/components/price-chart';
import { PriceDenomination } from '@/components/price-denomination';
import { WishlistButton } from '@/components/wishlist-button';
import { formatDate, formatUah, platformInk } from '@/lib/format';
import { getAsViewer, getViewer } from '@/lib/session';

export const metadata: Metadata = { title: 'Обране' };

export default function WishlistPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-4">
      <h1 className="text-[2rem] font-bold tracking-tight">Обране</h1>
      <p className="mt-1 max-w-prose text-muted">
        Ми стежимо за цінами цих курсів і напишемо, коли вони знизяться відносно
        ціни на момент додавання. Як часто писати, можна обрати в{' '}
        <Link href="/profile" className="text-accent underline">
          профілі
        </Link>
        .
      </p>
      <Suspense
        fallback={
          <div className="mt-6 h-64 animate-pulse rounded-xl bg-border/30" />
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
    <span className="font-bold text-success">
      Дешевше на {formatUah(-diff)}, ніж коли ви додали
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
      <div className="mt-6 rounded-xl border border-dashed border-border-strong bg-card px-6 py-12 text-center">
        <HeartIcon size={28} className="mx-auto text-muted" />
        <p className="mt-3 text-lg font-bold">Поки що порожньо</p>
        <p className="mx-auto mt-1 max-w-md text-muted">
          Натисніть серце на курсі в{' '}
          <Link href="/courses" className="text-accent underline">
            каталозі
          </Link>
          : курс зʼявиться тут, а ми напишемо, коли він подешевшає.
        </p>
      </div>
    );
  }

  return (
    <ul className="mt-6 divide-y divide-border rounded-xl border border-border bg-card">
      {items.map((entry) => (
        <li
          key={entry.course.id}
          className="grid grid-cols-[88px_1fr] gap-x-4 gap-y-3 p-4 sm:grid-cols-[120px_1fr_auto] sm:gap-x-5 sm:p-5"
        >
          <CourseCover
            src={entry.course.imageUrl}
            platform={entry.course.platform}
            sizes="120px"
            className="self-start rounded-md"
          />
          <div className="min-w-0">
            <PlatformBadge platform={entry.course.platform} />
            <h2 className="mt-1 text-[1.0625rem] leading-snug font-bold">
              <Link
                href={`/courses/${entry.course.id}`}
                className="hover:underline"
              >
                {entry.course.title}
              </Link>
            </h2>
            <p className="mt-1 text-sm text-muted">
              Додано {formatDate(entry.addedAt)}
              {entry.basePriceUah !== null &&
                `, ціна тоді ${formatUah(entry.basePriceUah)}`}
            </p>
            <p className="mt-1">
              <PriceChange entry={entry} />
            </p>
            {entry.stale && (
              <p className="mt-2 flex gap-2 text-sm text-warning">
                <AlertIcon size={18} className="shrink-0" />
                Курс зараз не відстежується (синхронізація востаннє бачила його{' '}
                {formatDate(entry.lastSeenAt)}): ціна може бути неактуальною,
                сповіщень про неї не буде.
              </p>
            )}
            {entry.history.length > 1 && (
              <div className="mt-2 max-w-md">
                <PriceChart
                  points={entry.history}
                  height={64}
                  compact
                  ink={platformInk(entry.course.platform.code)}
                />
              </div>
            )}
            <div className="mt-1">
              <AlertToggle
                courseId={entry.course.id}
                enabled={entry.alertEnabled}
              />
            </div>
          </div>
          <div className="col-start-2 flex items-start justify-between gap-4 sm:col-start-3 sm:flex-col sm:items-end">
            <PriceDenomination
              course={entry.course}
              platform={entry.course.platform}
              size="row"
              align="adaptive"
            />
            <WishlistButton courseId={entry.course.id} saved loggedIn />
          </div>
        </li>
      ))}
    </ul>
  );
}
