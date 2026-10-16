import { Suspense } from 'react';
import { ServiceStatus } from './service-status';

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">CourseHub</h1>
      <p className="text-lg text-foreground/70">
        Агрегатор онлайн-курсів: Coursera, Udemy, Prometheus, EdEra та інші
        платформи в одному каталозі. Каталог і пошук з&apos;являться на
        наступних етапах.
      </p>
      <section className="rounded-lg border border-foreground/10 p-4">
        <h2 className="mb-2 text-sm font-medium text-foreground/60">
          Стан сервісів
        </h2>
        <Suspense
          fallback={<p className="text-sm text-foreground/60">Перевіряємо…</p>}
        >
          <ServiceStatus />
        </Suspense>
      </section>
    </main>
  );
}
