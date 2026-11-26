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
    <details className="filters-disclosure group rounded-[4px] border border-border-strong bg-card px-4 lg:border-0 lg:bg-transparent lg:px-0">
      <summary className="flex h-12 cursor-pointer lg:hidden list-none items-center gap-2 font-bold select-none [&::-webkit-details-marker]:hidden">
        <FilterIcon size={20} />
        {t.toggle}
        {activeCount > 0 && (
          <span className="rounded-md bg-accent px-1.5 text-sm text-accent-foreground tabular-nums">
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
