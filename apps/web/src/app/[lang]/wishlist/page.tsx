import type { WishlistEntry, WishlistResponse } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from '@/components/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { AlertToggle } from '@/components/alert-toggle';
import { CourseCover } from '@/components/course-cover';
import { AlertIcon, HeartIcon } from '@/components/icons';
import { PlatformBadge } from '@/components/platform-badge';
import { PriceChart } from '@/components/price-chart';
import { Price } from '@/components/price';
import { WishlistButton } from '@/components/wishlist-button';
import { courseTitle, localePath, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { formatter } from '@/lib/format';
import { getAsViewer, getViewer } from '@/lib/session';
import { NOINDEX } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages[await getLocale()].wishlist.title, robots: NOINDEX };
}

export default async function WishlistPage() {
  const locale = await getLocale();
  const t = messages[locale].wishlist;
  return (
    <main className="mx-auto max-w-5xl px-4 pt-10 pb-4 sm:px-6">
      <h1 className="text-[2rem] leading-tight font-semibold tracking-[-0.04em] sm:text-[2.75rem]">
        {t.title}
      </h1>
      <p className="mt-3 max-w-prose text-muted">
        {t.lead.before}
        <Link
          href={localePath(locale, '/profile')}
          className="text-foreground underline underline-offset-4"
        >
          {t.lead.link}
        </Link>
        {t.lead.after}
      </p>
      <Suspense
        fallback={
          <div className="mt-8 h-64 animate-pulse rounded-2xl bg-surface-2" />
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
    return <span className="text-dim">{t.unchanged}</span>;
  }
  const diff = now - then;
  return diff < 0 ? (
    <span className="font-semibold">{t.cheaper(f.uah(-diff))}</span>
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
      <div className="mt-8 rounded-2xl border border-dashed border-line-3 px-6 py-14 text-center">
        <HeartIcon size={26} className="mx-auto text-dim" />
        <p className="mt-3 text-lg font-semibold">{t.empty}</p>
        <p className="mx-auto mt-1 max-w-md text-muted">
          {t.emptyLead.before}
          <Link
            href={link('/courses')}
            className="text-foreground underline underline-offset-4"
          >
            {t.emptyLead.link}
          </Link>
          {t.emptyLead.after}
        </p>
      </div>
    );
  }

  return (
    <ul className="mt-8 divide-y divide-line border-y border-line">
      {items.map((entry) => (
        <li
          key={entry.course.id}
          className="grid grid-cols-[88px_1fr] gap-x-4 gap-y-3 px-1 py-5 sm:grid-cols-[128px_1fr_auto] sm:gap-x-6"
        >
          <CourseCover
            src={entry.course.imageUrl}
            platform={entry.course.platform}
            locale={locale}
            sizes="128px"
            className="self-start"
          />
          <div className="min-w-0">
            <h2 className="text-[1.0625rem] leading-snug font-medium">
              <Link
                href={link(`/courses/${entry.course.id}`)}
                className="hover:underline"
              >
                {courseTitle(entry.course, locale)}
              </Link>
            </h2>
            <p className="mt-1 text-[0.8125rem] text-dim">
              <PlatformBadge platform={entry.course.platform} locale={locale} />
            </p>
            <p className="mt-1 text-sm text-dim">
              {t.added(f.date(entry.addedAt))}
              {entry.basePriceUah !== null &&
                t.basePrice(f.uah(entry.basePriceUah))}
            </p>
            <p className="mt-1">
              <PriceChange entry={entry} locale={locale} />
            </p>
            {(entry.stale || entry.paused) && (
              <p className="mt-2 flex gap-2 text-sm">
                <AlertIcon size={18} className="shrink-0" />
                {(entry.stale ? t.stale : t.paused)(f.date(entry.lastSeenAt))}
              </p>
            )}
            {entry.history.length > 1 && (
              <div className="mt-3 max-w-md rounded-xl border border-line bg-surface p-3">
                <PriceChart points={entry.history} compact />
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
            <Price
              course={entry.course}
              platform={entry.course.platform}
              locale={locale}
              align="start"
              className="sm:items-end sm:text-right"
            />
            <WishlistButton courseId={entry.course.id} saved loggedIn />
          </div>
        </li>
      ))}
    </ul>
  );
}
