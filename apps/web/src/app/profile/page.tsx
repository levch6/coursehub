import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { ChangePasswordForm } from '@/components/password-forms';
import { ProfileForm } from '@/components/profile-form';
import { getViewer } from '@/lib/session';

export const metadata: Metadata = { title: 'Профіль' };

export default function ProfilePage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Профіль</h1>
      <Suspense
        fallback={
          <div className="mt-6 h-80 animate-pulse rounded-xl bg-card" />
        }
      >
        <Profile />
      </Suspense>
    </main>
  );
}

async function Profile() {
  const { user } = await getViewer();
  if (!user) redirect('/login?next=/profile');
  return (
    <div className="mt-6 space-y-6">
      <section className="rounded-xl border border-border bg-card p-6">
        <ProfileForm user={user} />
      </section>
      <section className="rounded-xl border border-border bg-card p-6">
        <h2 className="mb-4 font-semibold">Зміна пароля</h2>
        <ChangePasswordForm />
      </section>
    </div>
  );
}
