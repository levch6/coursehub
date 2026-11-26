'use client';

import { useEffect, useState } from 'react';
import { AsciiEcho } from './ascii';

/**
 * The catalog's query, echoed small in ASCII above the results: what was typed first, then
 * the word the search read it as. Remount it per query (key) to replay.
 */
export function CatalogEcho({
  typed,
  fixed,
}: {
  typed: string;
  fixed: string;
}) {
  const [text, setText] = useState(typed);
  useEffect(() => {
    if (fixed === typed) return;
    const later = setTimeout(() => setText(fixed), 700);
    return () => clearTimeout(later);
  }, [typed, fixed]);
  return (
    <div className="ascii-echo -mx-0.5 mt-6 cursor-crosshair">
      <AsciiEcho text={text} rows={7} cell={9} align="left" gain={0.85} />
    </div>
  );
}
