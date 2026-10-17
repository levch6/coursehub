import { notFound, redirect } from 'next/navigation';
import { getViewer } from './session';

/** Admin pages: guests sign in first; other users get a plain 404. */
export async function requireAdmin(path: string) {
  const { user } = await getViewer();
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (user.role !== 'admin') notFound();
  return user;
}
