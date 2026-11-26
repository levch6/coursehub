import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { ChangePasswordForm } from '@/components/password-forms';
import { ProfileForm } from '@/components/profile-form';
import { localePath, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { getViewer } from '@/lib/session';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages[await getLocale()].profile.title };
}

export default async function ProfilePage() {
  const locale = await getLocale();
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">
        {messages[locale].profile.title}
      </h1>
      <Suspense
        fallback={
          <div className="mt-6 h-80 animate-pulse rounded-[4px] bg-card" />
        }
      >
        <Profile locale={locale} />
      </Suspense>
    </main>
  );
}

async function Profile({ locale }: { locale: Locale }) {
  const { user } = await getViewer();
  const link = (path: string) => localePath(locale, path);
  if (!user) redirect(`${link('/login')}?next=${link('/profile')}`);
  return (
    <div className="mt-6 space-y-6">
      <section className="note-frame bg-card p-6">
        <ProfileForm user={user} />
      </section>
      <section className="note-frame bg-card p-6">
        <h2 className="mb-4 font-bold">
          {messages[locale].profile.changePassword}
        </h2>
        <ChangePasswordForm />
      </section>
    </div>
  );
}
