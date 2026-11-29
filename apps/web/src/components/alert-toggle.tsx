'use client';

import { useId, useState } from 'react';
import { useMessages } from '@/i18n/client';
import { api } from '@/lib/client-api';
import { ActionError, useActionError } from './action-error';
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
  const failure = useActionError(t.failed);
  return (
    <span className="relative z-10 inline-flex">
      <label
        htmlFor={id}
        className="inline-flex min-h-11 cursor-pointer items-center gap-3"
      >
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={enabled}
          onChange={async (event) => {
            const next = event.target.checked;
            setEnabled(next);
            failure.clear();
            await api('PATCH', `/wishlist/${courseId}`, {
              alertEnabled: next,
            }).catch((error: unknown) => {
              setEnabled(!next);
              failure.fail(error);
            });
          }}
          className="peer relative h-[22px] w-[38px] shrink-0 cursor-pointer appearance-none rounded-full border border-line-3 bg-surface-2 transition-colors before:absolute before:top-[3px] before:left-[3px] before:size-3.5 before:rounded-full before:bg-muted before:transition-transform checked:border-foreground checked:bg-foreground checked:before:translate-x-4 checked:before:bg-background"
        />
        <BellIcon size={16} className="text-dim peer-checked:text-foreground" />
        <span className="text-sm">{t.alert}</span>
      </label>
      <ActionError message={failure.error} align="start" />
    </span>
  );
}
