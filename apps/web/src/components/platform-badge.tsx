import type { PlatformRef } from '@coursehub/contracts';
import { platformName, type Locale } from '@/i18n/locales';

/** The platform's name: the same weight everywhere, no colour of its own. */
export function PlatformBadge({
  platform,
  locale,
  className = '',
}: {
  platform: PlatformRef;
  locale: Locale;
  className?: string;
}) {
  return (
    <span className={`font-medium text-muted ${className}`}>
      {platformName(platform, locale)}
    </span>
  );
}
