'use client';

import { useState } from 'react';
import { api } from '@/lib/client-api';

export function AlertToggle({
  courseId,
  enabled: initiallyEnabled,
}: {
  courseId: number;
  enabled: boolean;
}) {
  const [enabled, setEnabled] = useState(initiallyEnabled);
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={enabled}
        onChange={async (event) => {
          const next = event.target.checked;
          setEnabled(next);
          await api('PATCH', `/wishlist/${courseId}`, {
            alertEnabled: next,
          }).catch(() => setEnabled(!next));
        }}
        className="size-4 accent-accent"
      />
      Повідомити про зниження ціни
    </label>
  );
}
