'use client';

import { useId, useState } from 'react';
import { useMessages } from '@/i18n/client';
import { api } from '@/lib/client-api';
import { BellIcon } from './icons';

/** A switch: a native checkbox drawn as a track and a knob, announced as a switch. */
export function AlertToggle({
  courseId,
  enabled: initiallyEnabled,
}: {
  courseId: number;
  enabled: boolean;
}) {
  const [enabled, setEnabled] = useState(initiallyEnabled);
  const id = useId();
  const t = useMessages().wishlistButton;
  return (
    <label
      htmlFor={id}
      className="relative z-10 inline-flex min-h-11 cursor-pointer items-center gap-3"
    >
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={enabled}
        onChange={async (event) => {
          const next = event.target.checked;
          setEnabled(next);
          await api('PATCH', `/wishlist/${courseId}`, {
            alertEnabled: next,
          }).catch(() => setEnabled(!next));
        }}
        className="peer relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full bg-border-strong transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-5 before:rounded-full before:bg-card before:shadow-[0_1px_2px_rgb(0_0_0/0.3)] before:transition-transform checked:bg-accent checked:before:translate-x-4"
      />
      <BellIcon size={18} className="text-muted peer-checked:text-accent" />
      <span>{t.alert}</span>
    </label>
  );
}
