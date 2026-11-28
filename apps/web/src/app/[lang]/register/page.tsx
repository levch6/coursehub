import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthPanel } from '@/components/auth-panel';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { NOINDEX } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages[await getLocale()].auth.register, robots: NOINDEX };
}

export default function Page() {
  return (
    <main className="px-4 py-12">
      <Suspense>
        <AuthPanel mode="register" />
      </Suspense>
    </main>
  );
}
