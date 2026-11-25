import type { PlatformRef } from '@coursehub/contracts';
import { platformInk } from '@/lib/format';

/** The platform's name beside a square of its ink, like the colour key of a banknote series. */
export function PlatformBadge({
  platform,
  className = '',
}: {
  platform: PlatformRef;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-sm font-bold ${className}`}
      style={{ color: platformInk(platform.code) }}
    >
      <span aria-hidden className="size-2.5 rounded-[2px] bg-current" />
      {platform.name}
    </span>
  );
}
