'use client';

import { useRouter } from 'next/navigation';
import { useLocalePath, useMessages } from '@/i18n/client';
import { api } from '@/lib/client-api';

export function LogoutButton({ className }: { className?: string }) {
  const router = useRouter();
  const link = useLocalePath();
  const t = useMessages().account;
  return (
    <button
      type="button"
      onClick={async () => {
        await api('POST', '/auth/logout').catch(() => undefined);
        router.push(link('/'));
        router.refresh();
      }}
      className={className}
    >
      {t.logout}
    </button>
  );
}
