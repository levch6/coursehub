import type { PlatformRef } from '@coursehub/contracts';
import Image from 'next/image';
import { isKnownCover } from '@/lib/covers';
import { PLATFORM_COLORS } from '@/lib/format';

/**
 * The course's cover from its platform, resized, converted and cached by our
 * server (the visitor's browser never calls the platform's CDN). Without a
 * usable cover, or while it loads, a box tinted with the platform's colour.
 * Decorative: the title sits next to it, so the alt text is empty.
 */
export function CourseCover({
  src,
  platform,
  sizes,
  preload = false,
  className = '',
}: {
  src: string | null;
  platform: PlatformRef;
  sizes: string;
  preload?: boolean;
  className?: string;
}) {
  const color = PLATFORM_COLORS[platform.code] ?? 'var(--color-muted)';
  const known = src !== null && isKnownCover(src);
  return (
    <div
      className={`relative grid aspect-video place-items-center overflow-hidden ${className}`}
      style={{ background: `color-mix(in oklab, ${color} 14%, transparent)` }}
    >
      {known ? (
        <Image
          src={src}
          alt=""
          fill
          sizes={sizes}
          preload={preload}
          className="object-cover"
        />
      ) : (
        <span aria-hidden className="text-sm font-medium text-muted">
          {platform.name}
        </span>
      )}
    </div>
  );
}
