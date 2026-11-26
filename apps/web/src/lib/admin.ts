import { notFound, redirect } from 'next/navigation';
import { localePath } from '@/i18n/locales';
import { getLocale } from '@/i18n/server';
import { getViewer } from './session';

/** Admin pages: guests sign in first; other users get a plain 404. */
export async function requireAdmin(path: string) {
  const { user } = await getViewer();
  if (!user) {
    const locale = await getLocale();
    redirect(
      `${localePath(locale, '/login')}?next=${encodeURIComponent(localePath(locale, path))}`,
    );
  }
  if (user.role !== 'admin') notFound();
  return user;
}
