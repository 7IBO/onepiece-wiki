'use client';
/**
 * The thin line at the top of the window while the next page, or the
 * same one after the position or the language changed, is on its way. A `loading.tsx` would do it
 * too, but it answers 200 before the page is known: a missing page would
 * no longer be a 404, nor a moved one a redirect.
 */
import { usePathname, useSearchParams } from 'next/navigation';
import { type ReactElement, Suspense, useEffect, useState } from 'react';
import { followed } from '../../lib/followed';
import { LoadLine } from './LoadLine';

const START = 'wiki:loading';
/** A page that never comes (network lost) stops saying it is coming. */
const GIVE_UP = 10_000;

/** Whether an address is another page than the one on screen: going to the same one loads nothing. */
function isAway(url: URL): boolean {
  return url.pathname !== window.location.pathname || url.search !== window.location.search;
}

/** For a page opened by the code rather than a link. */
export function startLoading(href: string): void {
  if (isAway(new URL(href, window.location.href))) window.dispatchEvent(new Event(START));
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
      // A click on the page itself drops the one that was on its way.
      if (url !== null) setGoing(isAway(url));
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
      <LoadLine on={going || refreshing} top />
    </>
  );
}
