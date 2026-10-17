import Link from 'next/link';
import { getViewer } from '@/lib/session';
import { LogoutButton } from './logout-button';

export async function UserMenu() {
  const { user, savedIds } = await getViewer();
  if (!user) {
    return (
      <Link
        href="/login"
        className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground hover:opacity-90"
      >
        Увійти
      </Link>
    );
  }
  return (
    <div className="flex items-center gap-4 text-sm">
      {user.role === 'admin' && (
        <Link href="/admin" className="text-muted hover:text-foreground">
          Адмінка
        </Link>
      )}
      <Link href="/wishlist" className="text-muted hover:text-foreground">
        Обране{savedIds.size > 0 && ` (${savedIds.size})`}
      </Link>
      <Link
        href="/profile"
        className="max-w-40 truncate text-muted hover:text-foreground"
      >
        {user.fullName || user.email}
      </Link>
      <LogoutButton />
    </div>
  );
}
