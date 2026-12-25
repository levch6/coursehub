import type { PlatformRef } from '@coursehub/contracts';
import Image from 'next/image';
import { platformName, type Locale } from '@/i18n/locales';
import { isKnownCover } from '@/lib/covers';

/**
 * The course's cover from its platform, resized, converted and cached by our server (the
 * visitor's browser never calls the platform's CDN). Covers keep their colours: they are
 * the only colour on the page. Without a usable cover, or while it loads, a dot grid with
 * the platform's name. Decorative: the title sits next to it, so the alt text is empty.
 */
export function CourseCover({
  src,
  platform,
  locale,
  sizes,
  preload = false,
  className = '',
}: {
  src: string | null;
  platform: PlatformRef;
  locale: Locale;
  sizes: string;
  preload?: boolean;
  className?: string;
}) {
  const known = src !== null && isKnownCover(src);
  return (
    <div
      className={`relative grid aspect-video place-items-center overflow-hidden rounded-lg border border-line bg-surface-2 bg-[radial-gradient(var(--line-2)_1px,transparent_1px)] bg-[length:8px_8px] ${className}`}
    >
      <span aria-hidden className="font-mono text-[11px] text-dim">
        {platformName(platform, locale)}
      </span>
      {known && (
        <Image
          src={src}
          alt=""
          fill
          sizes={sizes}
          preload={preload}
          className="cover-art object-cover"
        />
      )}
    </div>
  );
}
