import type { PlatformRef } from '@coursehub/contracts';
import { platformName, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { formatter } from '@/lib/format';
import { priceView, type PriceFields } from '@/lib/price';

type Size = 'row' | 'card' | 'hero';

const AMOUNT: Record<Size, string> = {
  row: 'text-base',
  card: 'text-lg',
  hero: 'text-[2.75rem] leading-none tracking-[-0.045em]',
};

function DiscountPill({ percent }: { percent: number }) {
  return (
    <span className="rounded bg-foreground px-1.5 text-xs leading-[18px] font-medium text-background tabular-nums">
      −{percent}%
    </span>
  );
}

/**
 * The price as the site states it everywhere: the amount in hryvnias, what it covers, the
 * platform's own discount when there is one; free and unknown prices say so in words.
 */
export function Price({
  course,
  platform,
  locale,
  size = 'row',
  align = 'end',
  className = '',
}: {
  course: PriceFields;
  platform: PlatformRef;
  locale: Locale;
  size?: Size;
  align?: 'start' | 'end';
  className?: string;
}) {
  const view = priceView(course, platformName(platform, locale), locale);
  const f = formatter(locale);
  const t = messages[locale].price;
  const box = `flex flex-col gap-0.5 tabular-nums ${align === 'end' ? 'items-end text-right' : 'items-start text-left'} ${className}`;
  const unit = (text: string) => (
    <span className="text-[0.8125rem] leading-snug text-dim">{text}</span>
  );

  if (view.kind === 'amount') {
    const before = view.listAmount !== null && (
      <span className="flex items-center gap-1.5 text-[0.8125rem] text-dim">
        <s>{f.uah(view.listAmount)}</s>
        <DiscountPill percent={view.discount} />
      </span>
    );
    return (
      <div className={box}>
        {size !== 'hero' ? (
          <span className="flex flex-wrap items-center justify-end gap-x-1.5">
            {view.listAmount !== null && (
              <s className="text-[0.8125rem] text-dim">
                {f.uah(view.listAmount)}
              </s>
            )}
            <b className={`font-semibold ${AMOUNT[size]}`}>
              {f.uah(view.amount)}
            </b>
            {view.discount > 0 && <DiscountPill percent={view.discount} />}
          </span>
        ) : (
          <>
            <b className={`font-semibold ${AMOUNT[size]}`}>
              {f.uah(view.amount)}
            </b>
            <span className="mt-2">{before}</span>
          </>
        )}
        {unit(view.unit)}
      </div>
    );
  }
  return (
    <div className={box}>
      <b className={`font-semibold ${AMOUNT[size]}`}>
        {view.kind === 'free' ? t.free : view.label}
      </b>
      {unit(view.unit)}
    </div>
  );
}
