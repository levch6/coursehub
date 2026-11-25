import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="text-6xl font-bold tracking-tight text-border-strong">
        404
      </p>
      <h1 className="mt-4 text-[2rem] font-bold tracking-tight">
        Сторінку не знайдено
      </h1>
      <p className="mt-2 text-muted">
        Можливо, курс більше не доступний або посилання застаріло.
      </p>
      <Link
        href="/courses"
        className="mt-8 inline-flex h-12 items-center rounded-lg bg-accent px-6 font-bold text-accent-foreground transition-opacity hover:opacity-90"
      >
        До каталогу
      </Link>
    </main>
  );
}
