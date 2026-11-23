import type { ScrapeRunStatus } from '@coursehub/contracts';

/** Status always with an icon and a word, never color alone. */
const STATUS: Record<
  ScrapeRunStatus,
  { icon: string; label: string; className: string }
> = {
  ok: { icon: '✓', label: 'Успішно', className: 'bg-success/10 text-success' },
  failed: {
    icon: '✕',
    label: 'Помилка',
    className: 'bg-danger/10 text-danger',
  },
  blocked: {
    icon: '⊘',
    label: 'Заблоковано',
    className: 'bg-danger/10 text-danger',
  },
  running: {
    icon: '◷',
    label: 'Триває',
    className: 'bg-warning/10 text-warning',
  },
  queued: {
    icon: '…',
    label: 'У черзі',
    className: 'bg-warning/10 text-warning',
  },
  aborted: {
    icon: '■',
    label: 'Перервано',
    className: 'bg-foreground/5 text-muted',
  },
};

export function RunStatus({ status }: { status: ScrapeRunStatus }) {
  const { icon, label, className } = STATUS[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${className}`}
    >
      <span aria-hidden>{icon}</span>
      {label}
    </span>
  );
}
