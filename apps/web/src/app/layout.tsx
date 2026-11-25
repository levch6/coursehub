import type { Metadata } from 'next';
import { Arsenal } from 'next/font/google';
import Link from 'next/link';
import { Suspense } from 'react';
import { CompareBar } from '@/components/compare';
import { SiteHeader } from '@/components/site-header';
import './globals.css';

// a Ukrainian typeface (Andrij Shevchenko, 2011) with full Cyrillic
const arsenal = Arsenal({
  variable: '--font-arsenal',
  weight: ['400', '700'],
  subsets: ['latin', 'cyrillic'],
});

const PLATFORMS =
  'Coursera, Udemy, edX, Prometheus, EdEra, Projector і Дія.Освіта';

export const metadata: Metadata = {
  title: {
    default: 'CourseHub: ціни на онлайн-курси в гривнях',
    template: '%s | CourseHub',
  },
  description: `Курси з ${PLATFORMS} в одному каталозі: пошук, фільтри, порівняння, ціни в гривнях за курсом НБУ та лист, коли курс подешевшає.`,
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="uk" className={`${arsenal.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <SiteHeader />
        <div className="flex-1">{children}</div>
        {/* reads the pathname: a dynamic API, so it streams in its own boundary */}
        <Suspense fallback={null}>
          <CompareBar />
        </Suspense>
        <footer className="mt-16 border-t border-border bg-card text-sm text-muted">
          <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:grid-cols-[1.4fr_1fr_auto]">
            <p className="max-w-prose">
              CourseHub збирає курси з {PLATFORMS}. Ми нічого не продаємо:
              кнопка «Перейти до курсу» веде на сайт платформи.
            </p>
            <p className="max-w-prose">
              Ціни перераховуємо в гривні за курсом НБУ на день оновлення.
              Каталог оновлюється щоночі; нова точка в історії ціни зʼявляється,
              коли платформа змінює ціну.
            </p>
            <nav
              aria-label="Нижня навігація"
              className="flex gap-4 sm:flex-col sm:gap-1.5"
            >
              <Link href="/courses" className="hover:text-foreground">
                Каталог
              </Link>
              <Link href="/categories" className="hover:text-foreground">
                Теми
              </Link>
              <Link href="/compare" className="hover:text-foreground">
                Порівняння
              </Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
