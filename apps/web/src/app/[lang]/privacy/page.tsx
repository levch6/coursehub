import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal-page';
import { PRIVACY } from '@/content/privacy';
import { getLocale } from '@/i18n/server';
import { languageAlternates } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const doc = PRIVACY[locale];
  return {
    title: doc.title,
    description: doc.summary[0],
    alternates: languageAlternates(locale, '/privacy'),
  };
}

export default async function PrivacyPage() {
  const locale = await getLocale();
  return <LegalPage doc={PRIVACY[locale]} locale={locale} />;
}
