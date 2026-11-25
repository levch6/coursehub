import type { PlatformRef } from '@coursehub/contracts';
import Image from 'next/image';
import { isKnownCover } from '@/lib/covers';
import { platformInk } from '@/lib/format';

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
  const color = platformInk(platform.code);
  const known = src !== null && isKnownCover(src);
  return (
    <div
      className={`relative grid aspect-video place-items-center overflow-hidden ${className}`}
      style={{ background: `color-mix(in oklab, ${color} 12%, var(--card))` }}
    >
      {known ? (
        <Image
          src={src}
          alt=""
          fill
          sizes={sizes}
          preload={preload}
          className="object-cover saturate-[0.85]"
        />
      ) : (
        <span aria-hidden className="text-sm font-bold" style={{ color }}>
          {platform.name}
        </span>
      )}
    </div>
  );
}
