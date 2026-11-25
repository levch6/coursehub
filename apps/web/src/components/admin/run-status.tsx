import type { ScrapeRunStatus } from '@coursehub/contracts';
import type { ComponentType } from 'react';
import {
  BlockedIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  PauseIcon,
} from '../icons';

/** Status always with an icon and a word, never color alone. */
const STATUS: Record<
  ScrapeRunStatus,
  { Icon: ComponentType<{ size?: number }>; label: string; className: string }
> = {
  ok: {
    Icon: CheckIcon,
    label: 'Успішно',
    className: 'border-success/30 bg-success/10 text-success',
  },
  failed: {
    Icon: CloseIcon,
    label: 'Помилка',
    className: 'border-danger/30 bg-danger/10 text-danger',
  },
  blocked: {
    Icon: BlockedIcon,
    label: 'Заблоковано',
    className: 'border-danger/30 bg-danger/10 text-danger',
  },
  running: {
    Icon: ClockIcon,
    label: 'Триває',
    className: 'border-warning/30 bg-warning/10 text-warning',
  },
  queued: {
    Icon: ClockIcon,
    label: 'У черзі',
    className: 'border-warning/30 bg-warning/10 text-warning',
  },
  aborted: {
    Icon: PauseIcon,
    label: 'Перервано',
    className: 'border-border-strong bg-background text-muted',
  },
};

export function RunStatus({ status }: { status: ScrapeRunStatus }) {
  const { Icon, label, className } = STATUS[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-sm font-bold whitespace-nowrap ${className}`}
    >
      <Icon size={15} />
      {label}
    </span>
  );
}
