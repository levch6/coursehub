import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import Link from '@/components/link';
import { lang } from 'next/root-params';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { CompareBar } from '@/components/compare';
import { SiteHeader } from '@/components/site-header';
import { ThemeScript } from '@/components/theme-switch';
import { LocaleProvider } from '@/i18n/client';
import { isLocale, LOCALES, localePath } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import '../globals.css';
import { openGraph } from '@/lib/seo';
import { SITE_URL } from '@/lib/site';

// Geist and Geist Mono (Vercel, OFL), both with Cyrillic; the mono draws the ASCII
const geist = Geist({
  variable: '--font-geist',
  subsets: ['latin', 'cyrillic'],
});
const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin', 'cyrillic'],
});

/** Both languages prerendered: Ukrainian under /ua (the internal /uk routes), English under /en. */
export function generateStaticParams() {
  return LOCALES.map((locale) => ({ lang: locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const segment = await lang();
  const locale = isLocale(segment) ? segment : 'uk';
  const t = messages[locale].meta;
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t.title, template: '%s | CourseHub' },
    description: t.description,
    openGraph: openGraph(locale),
    twitter: { card: 'summary_large_image' },
  };
}

export default async function RootLayout({ children }: LayoutProps<'/[lang]'>) {
  const locale = await lang();
  // the proxy routes every address to a known language; anything else is not ours
  if (!isLocale(locale)) notFound();
  const t = messages[locale];
  const link = (path: string) => localePath(locale, path);

  return (
    // the theme script sets data-theme before hydration: the attribute may differ
    <html
      lang={locale}
      className={`${geist.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <ThemeScript />
      </head>
      <body className="flex min-h-full flex-col">
        <LocaleProvider locale={locale}>
          {/* the first stop of the keyboard: past the header to the page itself */}
          <a
            href="#content"
            className="sr-only rounded-lg bg-foreground font-medium text-background focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5"
          >
            {t.nav.skipToContent}
          </a>
          <SiteHeader locale={locale} />
          <div id="content" tabIndex={-1} className="flex-1 outline-none">
            {children}
          </div>
          <footer className="mt-32 border-t border-line text-sm text-dim">
            <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-[2fr_1fr_1fr] sm:px-6">
              <div className="max-w-prose space-y-3">
                <p>{t.footer.about}</p>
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
              <nav aria-label={t.nav.footer} className="flex flex-col gap-2">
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
                <Link href={link('/terms')} className="hover:text-foreground">
                  {t.nav.terms}
                </Link>
                <Link href={link('/privacy')} className="hover:text-foreground">
                  {t.nav.privacy}
                </Link>
              </nav>
              <p className="leading-relaxed">
                CourseHub
                <br />
                {t.footer.tagline}
              </p>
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
