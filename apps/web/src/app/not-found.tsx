import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">Сторінку не знайдено</h1>
      <p className="mt-2 text-muted">
        Можливо, курс більше не доступний або посилання застаріло.
      </p>
      <Link
        href="/courses"
        className="mt-6 inline-block text-accent hover:underline"
      >
        До каталогу
      </Link>
    </main>
  );
}
