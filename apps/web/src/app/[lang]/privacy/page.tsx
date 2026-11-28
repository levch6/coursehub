import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal-page';
import { PRIVACY } from '@/content/privacy';
import { getLocale } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const doc = PRIVACY[await getLocale()];
  return { title: doc.title, description: doc.summary[0] };
}

export default async function PrivacyPage() {
  const locale = await getLocale();
  return <LegalPage doc={PRIVACY[locale]} locale={locale} />;
}
