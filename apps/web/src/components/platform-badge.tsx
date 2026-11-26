import type { PlatformRef } from '@coursehub/contracts';

/** The platform's name: the same weight everywhere, no colour of its own. */
export function PlatformBadge({
  platform,
  className = '',
}: {
  platform: PlatformRef;
  className?: string;
}) {
  return (
    <span className={`font-medium text-muted ${className}`}>
      {platform.name}
    </span>
  );
}
