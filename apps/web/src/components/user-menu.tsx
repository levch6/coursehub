import Link from 'next/link';
import { getViewer } from '@/lib/session';
import { LoginLink } from './login-link';
import { LogoutButton } from './logout-button';

export async function UserMenu() {
  const { user, savedIds } = await getViewer();
  if (!user) return <LoginLink />;
  return (
    <div className="flex items-center gap-3 text-sm sm:gap-4">
      {/* the admin works from a desktop: on a phone the header keeps its width */}
      {user.role === 'admin' && (
        <Link
          href="/admin"
          className="hidden text-muted hover:text-foreground sm:inline"
        >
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
        <span className="sm:hidden">Профіль</span>
        <span className="hidden sm:inline">{user.fullName || user.email}</span>
      </Link>
      <LogoutButton />
    </div>
  );
}
