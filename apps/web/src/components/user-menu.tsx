import Link from 'next/link';
import { getViewer } from '@/lib/session';
import { HeartIcon } from './icons';
import { LoginLink } from './login-link';
import { LogoutButton } from './logout-button';

const link =
  'flex h-10 items-center gap-1.5 rounded-lg px-2 text-shell-muted transition-colors duration-150 hover:text-shell-foreground';

export async function UserMenu() {
  const { user, savedIds } = await getViewer();
  if (!user) return <LoginLink />;
  return (
    <div className="flex items-center gap-1 text-sm sm:gap-2">
      {/* the admin works from a desktop: on a phone the header keeps its width */}
      {user.role === 'admin' && (
        <Link href="/admin" className={`hidden sm:flex ${link}`}>
          Адмінка
        </Link>
      )}
      <Link href="/wishlist" className={link}>
        <HeartIcon size={18} />
        Обране
        {savedIds.size > 0 && (
          <span className="rounded-md bg-shell-foreground/15 px-1.5 text-xs font-bold text-shell-foreground">
            {savedIds.size}
          </span>
        )}
      </Link>
      <Link href="/profile" className={`max-w-40 ${link}`}>
        <span className="sm:hidden">Профіль</span>
        <span className="hidden truncate sm:inline">
          {user.fullName || user.email}
        </span>
      </Link>
      <LogoutButton className={link} />
    </div>
  );
}
