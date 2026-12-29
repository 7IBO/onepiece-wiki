'use client';
/**
 * The thin line at the top of the window while the next page, or the
 * same one after the position or the language changed, is on its way. It
 * shows after 300 ms (globals.css, `.lline`). A `loading.tsx` would do it
 * too, but it answers 200 before the page is known: a missing page would
 * no longer be a 404, nor a moved one a redirect.
 */
import { usePathname, useSearchParams } from 'next/navigation';
import { type ReactElement, Suspense, useEffect, useState } from 'react';
import { followed } from '../../lib/followed';

const START = 'wiki:loading';
/** A page that never comes (network lost) stops saying it is coming. */
const GIVE_UP = 10_000;

/** For a page opened by the code rather than a link. */
export function startLoading(): void {
  window.dispatchEvent(new Event(START));
}

function Watch({ onChange }: { readonly onChange: (going: boolean) => void; }): null {
  const path = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => onChange(false), [path, search, onChange]);
  return null;
}

export function LoadingLine({ refreshing }: { readonly refreshing: boolean; }): ReactElement {
  const [going, setGoing] = useState(false);
  useEffect(() => {
    const start = (): void => setGoing(true);
    const onClick = (event: MouseEvent): void => {
      const url = followed(event);
      const here = window.location;
      if (url === null || (url.pathname === here.pathname && url.search === here.search)) return;
      start();
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener(START, start);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener(START, start);
    };
  }, []);
  useEffect(() => {
    if (!going) return undefined;
    const timer = setTimeout(() => setGoing(false), GIVE_UP);
    return () => clearTimeout(timer);
  }, [going]);
  return (
    <>
      <Suspense fallback={null}>
        <Watch onChange={setGoing} />
      </Suspense>
      {going || refreshing ? <div className='lline top' aria-hidden='true' /> : null}
    </>
  );
}
