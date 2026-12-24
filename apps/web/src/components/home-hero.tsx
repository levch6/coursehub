'use client';

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { AsciiEcho, decode } from './ascii';
import { SearchBox } from './search-box';

const NARROW = '(max-width: 639px)';
const watchNarrow = (change: () => void) => {
  const query = matchMedia(NARROW);
  query.addEventListener('change', change);
  return () => query.removeEventListener('change', change);
};

/** The moment the demo's typo is corrected: the preview below redraws on it. */
const FIXED_EVENT = 'home:typo-fixed';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * The search, with the query echoed above it in ASCII at a monumental size. On arrival the
 * echo types a real misspelling and resolves it into the word the search reads, as the
 * catalog does; once the visitor types, it echoes them instead.
 */
export function HeroSearch({
  typed,
  fixed,
  fixedLine,
  pressEnter,
}: {
  /** The misspelling the demo types. */
  typed: string;
  /** What the search read it as (the same word when nothing needed fixing): it may come late. */
  fixed: Promise<string>;
  /** The caption once the typo is fixed: what was found. */
  fixedLine: ReactNode;
  pressEnter: string;
}) {
  const [echo, setEcho] = useState('');
  // the field shows what the echo draws, until the visitor takes it over
  const [field, setField] = useState('');
  const [morph, setMorph] = useState(false);
  const [phase, setPhase] = useState<'demo' | 'fixed' | 'own'>('demo');
  const own = useRef(false);
  // what the echo falls back to when the visitor clears the field
  const word = useRef(typed);
  const focused = useRef(false);
  // phones get a finer grid, so the letters keep their resolution
  const narrow = useSyncExternalStore(
    watchNarrow,
    () => matchMedia(NARROW).matches,
    () => false,
  );

  useEffect(() => {
    let live = true;
    // awaited, not chained: `then` of a promise that came from the server returns nothing
    const readAs = async () => {
      try {
        word.current = await fixed;
      } catch {
        // the page's stream broke off: the word stays as typed
      }
      return word.current;
    };
    const run = async () => {
      const stopped = () => !live || own.current || focused.current;
      const corrected = readAs();
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const read = await corrected;
        if (stopped()) return;
        setEcho(read);
        setField(read);
        setPhase('fixed');
        return;
      }
      await wait(450);
      for (let i = 1; i <= typed.length; i++) {
        if (stopped()) return;
        setMorph(false);
        setEcho(typed.slice(0, i));
        setField(typed.slice(0, i));
        await wait(120);
      }
      const [read] = await Promise.all([corrected, wait(650)]);
      if (stopped()) return;
      setMorph(true);
      setEcho(read);
      setField(read);
      setPhase('fixed');
      dispatchEvent(new Event(FIXED_EVENT));
    };
    void run();
    return () => {
      live = false;
    };
  }, [typed, fixed]);

  return (
    <>
      <div className="ascii-echo mx-auto mt-6 cursor-crosshair">
        <AsciiEcho
          text={echo}
          morph={morph}
          rows={narrow ? 10 : 13}
          cell={narrow ? 7 : 12}
        />
      </div>
      <div className="mx-auto mt-2.5 w-full max-w-[38rem]">
        <SearchBox
          size="lg"
          demo={field}
          onFocus={() => (focused.current = true)}
          onQueryChange={(q) => {
            own.current = true;
            setMorph(false);
            setEcho(q.trim() || word.current);
            setPhase(q.trim() ? 'own' : 'fixed');
          }}
        />
      </div>
      <p className="mt-3.5 min-h-6 text-sm text-dim" aria-live="polite">
        {phase === 'fixed' && fixedLine}
        {phase === 'own' && pressEnter}
      </p>
    </>
  );
}

/** Redraws the text of `[data-decode]` elements inside when the hero fixes its typo. */
export function DecodeOnFix({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const run = () =>
      root.current
        ?.querySelectorAll('[data-decode]')
        .forEach((el, i) => decode(el, { delay: 300 + i * 70 }));
    addEventListener(FIXED_EVENT, run);
    return () => removeEventListener(FIXED_EVENT, run);
  }, []);
  return <div ref={root}>{children}</div>;
}
