'use client';

import { useState, type ReactNode } from 'react';

/** On small screens the filter panel collapses behind a button; on large screens it is always shown. */
export function FiltersToggle({
  activeCount,
  children,
}: {
  activeCount: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="mb-4 flex h-10 w-full items-center justify-between rounded-lg border border-border bg-card px-4 text-sm font-medium lg:hidden"
      >
        <span>
          Фільтри
          {activeCount > 0 && (
            <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">
              {activeCount}
            </span>
          )}
        </span>
        <span aria-hidden>{open ? '▲' : '▼'}</span>
      </button>
      <div className={open ? 'block' : 'hidden lg:block'}>{children}</div>
    </>
  );
}
