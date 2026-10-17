import type { PlatformRef } from '@coursehub/contracts';
import { PLATFORM_COLORS } from '@/lib/format';

export function PlatformBadge({ platform }: { platform: PlatformRef }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium">
      <span
        aria-hidden
        className="size-2 rounded-full"
        style={{ background: PLATFORM_COLORS[platform.code] ?? 'currentColor' }}
      />
      {platform.name}
    </span>
  );
}
