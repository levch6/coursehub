import Link from './link';
import { localePath } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { getViewer } from '@/lib/session';
import { HeartIcon } from './icons';
import { LoginLink } from './login-link';
import { LogoutButton } from './logout-button';

const link =
  'flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-muted transition-colors hover:bg-surface-2 hover:text-foreground';

export async function UserMenu() {
  const { user, savedIds } = await getViewer();
  const locale = await getLocale();
  const t = messages[locale].account;
  // guests see the wishlist too: its page asks them to sign in and comes back
  if (!user)
    return (
      <div className="flex items-center gap-0.5">
        <Link href={localePath(locale, '/wishlist')} className={link}>
          <HeartIcon size={16} />
          <span className="sr-only sm:not-sr-only">{t.wishlist}</span>
        </Link>
        <LoginLink />
      </div>
    );
  return (
    <div className="flex items-center gap-0.5">
      {/* the admin works from a desktop: on a phone the header keeps its width */}
      {user.role === 'admin' && (
        <Link
          href={localePath(locale, '/admin')}
          className={`hidden sm:flex ${link}`}
        >
          {t.admin}
        </Link>
      )}
      <Link href={localePath(locale, '/wishlist')} className={link}>
        <HeartIcon size={16} />
        {/* the heart and the count, until there is room for the word too */}
        <span className="sr-only xl:not-sr-only">{t.wishlist}</span>
        {savedIds.size > 0 && (
          <span className="rounded-full bg-foreground px-1.5 font-mono text-[11px] leading-[17px] font-medium text-background">
            {savedIds.size}
          </span>
        )}
      </Link>
      <Link
        href={localePath(locale, '/profile')}
        className={`max-w-28 xl:max-w-40 ${link}`}
      >
        <span className="sm:hidden">{t.profile}</span>
        <span className="hidden truncate sm:inline">
          {user.fullName || user.email}
        </span>
      </Link>
      {/* on a phone, signing out lives on the profile page */}
      <LogoutButton className={`hidden whitespace-nowrap sm:flex ${link}`} />
    </div>
  );
}
