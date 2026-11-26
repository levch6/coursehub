import type { ReactNode } from 'react';
import type { Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { FilterIcon } from './icons';

/**
 * On phones the filters fold behind one control; it is a native disclosure, so the
 * catalog stays usable without JavaScript. From the lg breakpoint the panel is always
 * open (the summary hides and `.filters-disclosure` in globals.css shows the content).
 */
export function FiltersDisclosure({
  activeCount,
  locale,
  children,
}: {
  activeCount: number;
  locale: Locale;
  children: ReactNode;
}) {
  const t = messages[locale].filters;
  return (
    <details className="filters-disclosure group rounded-xl border border-line-2 bg-surface px-4 lg:border-0 lg:bg-transparent lg:px-0">
      <summary className="flex h-11 cursor-pointer list-none items-center gap-2 font-medium select-none lg:hidden [&::-webkit-details-marker]:hidden">
        <FilterIcon size={20} />
        {t.toggle}
        {activeCount > 0 && (
          <span className="rounded-full bg-foreground px-1.5 font-mono text-[11px] leading-[17px] text-background tabular-nums">
            {activeCount}
          </span>
        )}
        <span className="ml-auto text-sm font-normal text-muted group-open:hidden">
          {t.show}
        </span>
        <span className="ml-auto hidden text-sm font-normal text-muted group-open:inline">
          {t.hide}
        </span>
      </summary>
      <div className="pb-4 lg:pb-0">{children}</div>
    </details>
  );
}
