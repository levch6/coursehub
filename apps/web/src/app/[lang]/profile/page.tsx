import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { LogoutButton } from '@/components/logout-button';
import {
  ChangePasswordForm,
  DeleteAccountForm,
} from '@/components/password-forms';
import { ProfileForm } from '@/components/profile-form';
import { localePath, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { getViewer } from '@/lib/session';
import { NOINDEX } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages[await getLocale()].profile.title, robots: NOINDEX };
}

export default async function ProfilePage() {
  const locale = await getLocale();
  return (
    <main className="mx-auto max-w-2xl px-4 pt-10 pb-8 sm:px-6">
      <h1 className="text-[2rem] leading-tight font-semibold tracking-[-0.04em]">
        {messages[locale].profile.title}
      </h1>
      <Suspense
        fallback={
          <div className="mt-8 h-80 animate-pulse rounded-2xl bg-surface-2" />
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
    <div className="mt-8 space-y-6">
      <section className="rounded-2xl border border-line bg-surface p-6">
        <ProfileForm user={user} />
      </section>
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="mb-4 text-lg font-semibold tracking-[-0.015em]">
          {messages[locale].profile.changePassword}
        </h2>
        <ChangePasswordForm />
      </section>
      <LogoutButton className="h-11 rounded-xl border border-line-2 px-5 font-medium transition-colors hover:border-line-3 hover:bg-surface-2" />
      <section className="rounded-2xl border border-line bg-surface p-6">
        <DeleteAccountForm />
      </section>
    </div>
  );
}
