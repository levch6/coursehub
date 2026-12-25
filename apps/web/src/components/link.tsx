'use client';

import NextLink from 'next/link';
import { useState, type ComponentProps } from 'react';

type Props = Omit<ComponentProps<typeof NextLink>, 'prefetch'>;

/**
 * The site's link: the next page is fetched ahead once the visitor means to open
 * it (points at it, touches it, moves the focus to it). `next/link` by itself
 * fetches every link on the screen, 15 to 18 requests a view, and rendering those
 * took the server more than the page itself.
 */
export default function Link({
  onMouseEnter,
  onTouchStart,
  onFocus,
  ...props
}: Props) {
  const [meant, setMeant] = useState(false);
  return (
    <NextLink
      {...props}
      prefetch={meant ? 'auto' : false}
      onMouseEnter={(event) => {
        setMeant(true);
        onMouseEnter?.(event);
      }}
      onTouchStart={(event) => {
        setMeant(true);
        onTouchStart?.(event);
      }}
      onFocus={(event) => {
        setMeant(true);
        onFocus?.(event);
      }}
    />
  );
}
