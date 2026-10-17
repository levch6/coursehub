'use client';

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">Не вдалося завантажити дані</h1>
      <p className="mt-2 text-muted">
        Сервіс тимчасово недоступний. Спробуйте ще раз за хвилину.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 h-10 rounded-lg bg-accent px-5 font-medium text-accent-foreground hover:opacity-90"
      >
        Спробувати ще раз
      </button>
    </main>
  );
}
