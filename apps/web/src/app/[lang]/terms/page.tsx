import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal-page';
import { TERMS } from '@/content/terms';
import { getLocale } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const doc = TERMS[await getLocale()];
  return { title: doc.title, description: doc.summary[0] };
}

export default async function TermsPage() {
  const locale = await getLocale();
  return <LegalPage doc={TERMS[locale]} locale={locale} />;
}
