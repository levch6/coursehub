import { notFound, redirect } from 'next/navigation';
import { adminPath } from '@/i18n/locales';
import { getViewer } from './session';

/** Admin pages: guests sign in first; other users get a plain 404. */
export async function requireAdmin(path: string) {
  const { user } = await getViewer();
  if (!user) {
    redirect(
      `${adminPath('/login')}?next=${encodeURIComponent(adminPath(path))}`,
    );
  }
  if (user.role !== 'admin') notFound();
  return user;
}
