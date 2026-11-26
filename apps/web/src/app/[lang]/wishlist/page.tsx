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
import { courseTitle, localePath, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { formatter, platformInk } from '@/lib/format';
import { getAsViewer, getViewer } from '@/lib/session';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages[await getLocale()].wishlist.title };
}

export default async function WishlistPage() {
  const locale = await getLocale();
  const t = messages[locale].wishlist;
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-4">
      <h1 className="text-[2rem] font-bold tracking-tight">{t.title}</h1>
      <p className="mt-1 max-w-prose text-muted">
        {t.lead.before}
        <Link
          href={localePath(locale, '/profile')}
          className="text-accent underline"
        >
          {t.lead.link}
        </Link>
        {t.lead.after}
      </p>
      <Suspense
        fallback={
          <div className="mt-6 h-64 animate-pulse rounded-[4px] bg-border/30" />
        }
      >
        <Wishlist locale={locale} />
      </Suspense>
    </main>
  );
}

function PriceChange({
  entry,
  locale,
}: {
  entry: WishlistEntry;
  locale: Locale;
}) {
  const t = messages[locale].wishlist;
  const f = formatter(locale);
  const now = entry.course.priceUah;
  const then = entry.basePriceUah;
  if (now === null || then === null || now === then) {
    return <span className="text-muted">{t.unchanged}</span>;
  }
  const diff = now - then;
  return diff < 0 ? (
    <span className="font-bold text-success">{t.cheaper(f.uah(-diff))}</span>
  ) : (
    <span className="text-muted">{t.dearer(f.uah(diff))}</span>
  );
}

async function Wishlist({ locale }: { locale: Locale }) {
  const t = messages[locale].wishlist;
  const f = formatter(locale);
  const link = (path: string) => localePath(locale, path);
  const { user } = await getViewer();
  if (!user) redirect(`${link('/login')}?next=${link('/wishlist')}`);
  const { items } = (await getAsViewer<WishlistResponse>('/wishlist')) ?? {
    items: [],
  };

  if (items.length === 0) {
    return (
      <div className="mt-6 rounded-[4px] border border-dashed border-border-strong bg-card px-6 py-12 text-center">
        <HeartIcon size={28} className="mx-auto text-muted" />
        <p className="mt-3 text-lg font-bold">{t.empty}</p>
        <p className="mx-auto mt-1 max-w-md text-muted">
          {t.emptyLead.before}
          <Link href={link('/courses')} className="text-accent underline">
            {t.emptyLead.link}
          </Link>
          {t.emptyLead.after}
        </p>
      </div>
    );
  }

  return (
    <ul className="note-frame mt-6 divide-y divide-border bg-card">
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
            <h2 className="text-[1.0625rem] leading-snug font-bold">
              <Link
                href={link(`/courses/${entry.course.id}`)}
                className="hover:underline"
              >
                {courseTitle(entry.course, locale)}
              </Link>
            </h2>
            <PlatformBadge platform={entry.course.platform} className="mt-1" />
            <p className="mt-1 text-sm text-muted">
              {t.added(f.date(entry.addedAt))}
              {entry.basePriceUah !== null &&
                t.basePrice(f.uah(entry.basePriceUah))}
            </p>
            <p className="mt-1">
              <PriceChange entry={entry} locale={locale} />
            </p>
            {entry.stale && (
              <p className="mt-2 flex gap-2 text-sm text-warning">
                <AlertIcon size={18} className="shrink-0" />
                {t.stale(f.date(entry.lastSeenAt))}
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
              locale={locale}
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
