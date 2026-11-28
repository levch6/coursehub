import type { Metadata } from 'next';
import { ForgotPasswordForm } from '@/components/password-forms';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { NOINDEX } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: messages[await getLocale()].password.forgotTitle,
    robots: NOINDEX,
  };
}

export default function Page() {
  return (
    <main className="px-4 py-12">
      <ForgotPasswordForm />
    </main>
  );
}
