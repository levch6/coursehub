import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import Link from 'next/link';
import { Suspense } from 'react';
import { CompareBar } from '@/components/compare';
import { UserMenu } from '@/components/user-menu';
import './globals.css';

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin', 'cyrillic'],
});

export const metadata: Metadata = {
  title: {
    default: 'CourseHub: усі онлайн-курси в одному місці',
    template: '%s | CourseHub',
  },
  description:
    'Курси з Coursera, Udemy, edX, Prometheus та EdEra в одному каталозі: пошук, фільтри, порівняння й ціни в гривнях.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="uk" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <header className="border-b border-border bg-card">
          <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4">
            <Link href="/" className="text-lg font-bold tracking-tight">
              Course<span className="text-accent">Hub</span>
            </Link>
            <nav className="flex gap-4 text-sm">
              <Link
                href="/courses"
                className="text-muted hover:text-foreground"
              >
                Каталог
              </Link>
              <Link
                href="/categories"
                className="text-muted hover:text-foreground"
              >
                Теми
              </Link>
              <Link
                href="/compare"
                className="text-muted hover:text-foreground"
              >
                Порівняння
              </Link>
            </nav>
            <div className="ml-auto">
              <Suspense fallback={null}>
                <UserMenu />
              </Suspense>
            </div>
          </div>
        </header>
        <div className="flex-1">{children}</div>
        {/* reads the pathname: a dynamic API, so it streams in its own boundary */}
        <Suspense fallback={null}>
          <CompareBar />
        </Suspense>
        <footer className="border-t border-border py-6 text-sm text-muted">
          <div className="mx-auto max-w-7xl px-4">
            CourseHub збирає курси з Coursera, Udemy, edX, Prometheus та EdEra.
            Ми не продаємо курси: кнопка «Перейти до курсу» веде на сайт
            платформи.
          </div>
        </footer>
      </body>
    </html>
  );
}
