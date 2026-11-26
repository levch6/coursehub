import type { Metadata } from 'next';
import { Arsenal } from 'next/font/google';
import Link from 'next/link';
import { lang } from 'next/root-params';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { CompareBar } from '@/components/compare';
import { SiteHeader } from '@/components/site-header';
import { LocaleProvider } from '@/i18n/client';
import { isLocale, LOCALES, localePath } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import '../globals.css';

// a Ukrainian typeface (Andrij Shevchenko, 2011) with full Cyrillic
const arsenal = Arsenal({
  variable: '--font-arsenal',
  weight: ['400', '700'],
  subsets: ['latin', 'cyrillic'],
});

/** Ukrainian at the bare paths, English under /en: both prerendered. */
export function generateStaticParams() {
  return LOCALES.map((locale) => ({ lang: locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await lang();
  const t = messages[isLocale(locale) ? locale : 'uk'].meta;
  return {
    title: { default: t.title, template: '%s | CourseHub' },
    description: t.description,
  };
}

export default async function RootLayout({ children }: LayoutProps<'/[lang]'>) {
  const locale = await lang();
  // the proxy routes every address to a known language; anything else is not ours
  if (!isLocale(locale)) notFound();
  const t = messages[locale];
  const link = (path: string) => localePath(locale, path);

  return (
    <html lang={locale} className={`${arsenal.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <LocaleProvider locale={locale}>
          <SiteHeader locale={locale} />
          <div className="flex-1">{children}</div>
          <footer className="mt-16 border-t border-border bg-card text-sm text-muted">
            <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:grid-cols-[1.4fr_1fr_auto]">
              <p className="max-w-prose">{t.footer.about}</p>
              <div className="max-w-prose space-y-2">
                <p>{t.footer.prices}</p>
                {/* the licence of the DB-IP Lite database asks for this link */}
                <p>
                  {t.footer.language}{' '}
                  <a
                    href="https://db-ip.com"
                    lang="en"
                    className="underline underline-offset-2 hover:text-foreground"
                  >
                    IP Geolocation by DB-IP
                  </a>
                </p>
              </div>
              <nav
                aria-label={t.nav.footer}
                className="flex gap-4 sm:flex-col sm:gap-1.5"
              >
                <Link href={link('/courses')} className="hover:text-foreground">
                  {t.nav.catalog}
                </Link>
                <Link
                  href={link('/categories')}
                  className="hover:text-foreground"
                >
                  {t.nav.topics}
                </Link>
                <Link href={link('/compare')} className="hover:text-foreground">
                  {t.nav.compare}
                </Link>
              </nav>
            </div>
          </footer>
          {/* reads the pathname: a dynamic API, so it streams in its own boundary */}
          <Suspense fallback={null}>
            <CompareBar />
          </Suspense>
        </LocaleProvider>
      </body>
    </html>
  );
}
