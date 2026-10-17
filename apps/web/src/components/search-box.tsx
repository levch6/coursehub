import Form from 'next/form';

/** GET search into the catalog; works without JavaScript. */
export function SearchBox({
  defaultValue,
  size = 'md',
}: {
  defaultValue?: string;
  size?: 'md' | 'lg';
}) {
  const height = size === 'lg' ? 'h-12 text-base' : 'h-9 text-sm';
  return (
    <Form action="/courses" role="search" className="flex w-full gap-2">
      <input
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder="Python, дизайн, Coursera, КПІ…"
        aria-label="Пошук курсів"
        className={`${height} min-w-0 flex-1 rounded-lg border border-border bg-card px-3 outline-none focus:border-accent`}
      />
      <button
        type="submit"
        className={`${height} rounded-lg bg-accent px-4 font-medium text-accent-foreground hover:opacity-90`}
      >
        Знайти
      </button>
    </Form>
  );
}
