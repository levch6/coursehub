'use client';

import { useRouter } from 'next/navigation';
import { api } from '@/lib/client-api';

export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await api('POST', '/auth/logout').catch(() => undefined);
        router.push('/');
        router.refresh();
      }}
      className="text-muted hover:text-foreground"
    >
      Вийти
    </button>
  );
}
