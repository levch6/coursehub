import type { Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { formatter } from '@/lib/format';
import { StarIcon } from './icons';

export function Rating({
  rating,
  count,
  locale,
}: {
  rating: number | null;
  count: number | null;
  locale: Locale;
}) {
  const t = messages[locale].rating;
  const f = formatter(locale);
  if (rating === null) {
    return <span className="text-sm text-muted">{t.none}</span>;
  }
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <StarIcon size={15} className="text-warning" />
      <span className="font-bold">{f.rating(rating)}</span>
      {count !== null && (
        <span className="text-muted">
          ({f.count(count)}
          <span className="sr-only">{t.count}</span>)
        </span>
      )}
    </span>
  );
}
