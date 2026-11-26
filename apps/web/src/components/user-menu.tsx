import Link from 'next/link';
import { adminPath, localePath } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { getViewer } from '@/lib/session';
import { HeartIcon } from './icons';
import { LoginLink } from './login-link';
import { LogoutButton } from './logout-button';

const link =
  'flex h-10 items-center gap-1.5 rounded-lg px-2 text-shell-muted transition-colors hover:text-shell-foreground';

export async function UserMenu() {
  const { user, savedIds } = await getViewer();
  if (!user) return <LoginLink />;
  const locale = await getLocale();
  const t = messages[locale].account;
  return (
    <div className="flex items-center gap-1 text-sm sm:gap-2">
      {/* the admin works from a desktop: on a phone the header keeps its width;
          the admin panel is Ukrainian only */}
      {user.role === 'admin' && (
        <Link href={adminPath('/admin')} className={`hidden sm:flex ${link}`}>
          {t.admin}
        </Link>
      )}
      <Link href={localePath(locale, '/wishlist')} className={link}>
        <HeartIcon size={18} />
        {t.wishlist}
        {savedIds.size > 0 && (
          <span className="rounded-md bg-shell-foreground/15 px-1.5 text-xs font-bold text-shell-foreground">
            {savedIds.size}
          </span>
        )}
      </Link>
      <Link
        href={localePath(locale, '/profile')}
        className={`max-w-40 ${link}`}
      >
        <span className="sm:hidden">{t.profile}</span>
        <span className="hidden truncate sm:inline">
          {user.fullName || user.email}
        </span>
      </Link>
      <LogoutButton className={link} />
    </div>
  );
}
