import type { ReactNode } from 'react';
import { FilterIcon } from './icons';

/**
 * On phones the filters fold behind one control; it is a native disclosure, so the
 * catalog stays usable without JavaScript. From the lg breakpoint the panel is always
 * open (the summary hides and `.filters-disclosure` in globals.css shows the content).
 */
export function FiltersDisclosure({
  activeCount,
  children,
}: {
  activeCount: number;
  children: ReactNode;
}) {
  return (
    <details className="filters-disclosure group rounded-[4px] border border-border-strong bg-card px-4 lg:border-0 lg:bg-transparent lg:px-0">
      <summary className="flex h-12 cursor-pointer lg:hidden list-none items-center gap-2 font-bold select-none [&::-webkit-details-marker]:hidden">
        <FilterIcon size={20} />
        Фільтри
        {activeCount > 0 && (
          <span className="rounded-md bg-accent px-1.5 text-sm text-accent-foreground tabular-nums">
            {activeCount}
          </span>
        )}
        <span className="ml-auto text-sm font-normal text-muted group-open:hidden">
          Показати
        </span>
        <span className="ml-auto hidden text-sm font-normal text-muted group-open:inline">
          Сховати
        </span>
      </summary>
      <div className="pb-4 lg:pb-0">{children}</div>
    </details>
  );
}
