import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal-page';
import { TERMS } from '@/content/terms';
import { getLocale } from '@/i18n/server';
import { languageAlternates } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const doc = TERMS[locale];
  return {
    title: doc.title,
    description: doc.summary[0],
    alternates: languageAlternates(locale, '/terms'),
  };
}

export default async function TermsPage() {
  const locale = await getLocale();
  return <LegalPage doc={TERMS[locale]} locale={locale} />;
}
