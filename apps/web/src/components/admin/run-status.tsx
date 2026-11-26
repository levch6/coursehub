import type { ScrapeRunStatus } from '@coursehub/contracts';
import type { ComponentType } from 'react';
import type { Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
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
  { Icon: ComponentType<{ size?: number }>; className: string }
> = {
  ok: {
    Icon: CheckIcon,
    className: 'border-line-2 bg-surface-2 text-foreground',
  },
  failed: {
    Icon: CloseIcon,
    className: 'border-danger/30 bg-danger/10 text-danger',
  },
  blocked: {
    Icon: BlockedIcon,
    className: 'border-danger/30 bg-danger/10 text-danger',
  },
  running: {
    Icon: ClockIcon,
    className: 'border-line-2 bg-surface-2 text-foreground',
  },
  queued: {
    Icon: ClockIcon,
    className: 'border-line-2 bg-surface-2 text-foreground',
  },
  aborted: {
    Icon: PauseIcon,
    className: 'border-line-2 bg-background text-muted',
  },
};

export function RunStatus({
  status,
  locale,
}: {
  status: ScrapeRunStatus;
  locale: Locale;
}) {
  const { Icon, className } = STATUS[status];
  const label = messages[locale].admin.statuses[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-sm font-semibold whitespace-nowrap ${className}`}
    >
      <Icon size={15} />
      {label}
    </span>
  );
}
