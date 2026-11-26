import type { PlatformRef } from '@coursehub/contracts';
import type { CSSProperties } from 'react';
import type { Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { formatter, platformInk } from '@/lib/format';
import { priceView, uahInWords, type PriceFields } from '@/lib/price';

type Size = 'row' | 'card' | 'hero' | 'compact';

const NUMERAL: Record<Size, string> = {
  row: 'text-[2.125rem]',
  card: 'text-[1.875rem]',
  hero: 'text-5xl',
  compact: 'text-2xl',
};
const ROSETTE: Record<Size, string> = {
  row: 'size-24 -top-5',
  card: 'size-20 -top-4',
  hero: 'size-36 -top-8',
  compact: 'hidden',
};

type Align = 'start' | 'end' | 'adaptive';
const ALIGN: Record<Align, { box: string; rosette: string }> = {
  start: { box: 'items-start text-left', rosette: '-left-4' },
  end: { box: 'items-end text-right', rosette: '-right-3' },
  // phones read the row top to bottom, wider screens put the price at the right edge
  adaptive: {
    box: 'items-start text-left sm:items-end sm:text-right',
    rosette: '-left-4 sm:left-auto sm:-right-3',
  },
};

/**
 * The price as a banknote states its face value: the numeral in hryvnias, the sum in
 * words in microprint, the platform's ink behind it as a guilloche rosette, and what the
 * amount covers. A discount reads as the old price struck through and a red serial.
 */
export function PriceDenomination({
  course,
  platform,
  locale,
  size = 'row',
  align = 'start',
  className = '',
}: {
  course: PriceFields;
  platform: PlatformRef;
  locale: Locale;
  size?: Size;
  align?: Align;
  className?: string;
}) {
  const view = priceView(course, platform.name, locale);
  const f = formatter(locale);
  const ink = { '--ink': platformInk(platform.code) } as CSSProperties;

  return (
    <div
      className={`relative isolate flex flex-col ${ALIGN[align].box} ${className}`}
      style={ink}
    >
      <span
        aria-hidden
        className={`rosette pointer-events-none absolute -z-10 opacity-[0.24] ${ROSETTE[size]} ${ALIGN[align].rosette}`}
      />
      {view.kind === 'amount' && (
        <>
          {view.listAmount !== null && (
            <span className="flex items-baseline gap-2 text-sm leading-none">
              <s className="text-muted">{f.uah(view.listAmount)}</s>
              <span className="font-bold tracking-wider text-serial">
                −{view.discount}%
              </span>
            </span>
          )}
          <span
            className={`mt-1 font-bold leading-none tracking-tight ${NUMERAL[size]}`}
            style={{ color: 'var(--ink)' }}
          >
            {f.amount(view.amount)}
            <span className="ml-1 text-[0.6em]">₴</span>
          </span>
          {size !== 'compact' && (
            <span
              aria-hidden
              className="mt-1.5 max-w-56 text-[0.625rem] leading-tight tracking-[0.12em] text-muted uppercase"
            >
              {uahInWords(view.amount, locale)}
            </span>
          )}
          <span className="mt-1 text-sm text-muted">{view.unit}</span>
        </>
      )}
      {view.kind === 'free' && (
        <>
          <span
            className={`font-bold leading-none tracking-tight ${size === 'hero' ? 'text-4xl' : size === 'compact' ? 'text-xl' : 'text-[1.625rem]'}`}
          >
            {messages[locale].price.free}
          </span>
          <span className="mt-1.5 text-sm text-muted">{view.unit}</span>
        </>
      )}
      {view.kind === 'unknown' && (
        <>
          <span
            className={`font-bold leading-tight ${size === 'hero' ? 'text-2xl' : 'text-lg'}`}
          >
            {view.label}
          </span>
          <span className="mt-0.5 text-sm text-muted">{view.unit}</span>
        </>
      )}
    </div>
  );
}
