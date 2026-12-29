'use client';
/**
 * Hundreds of numbered pages as a strip: plain links drawn from their
 * runs, one listener for them all, and none of them loaded in advance.
 */
import { useRouter } from 'next/navigation';
import { type MouseEvent, type ReactElement, useMemo } from 'react';
import { followed } from '../../lib/followed';
import { numbersOf } from '../../lib/number-runs';

export function NumberGrid({ base, runs, label }: {
  /** The address before the number, « /chapters/ ». */
  readonly base: string;
  readonly runs: string;
  readonly label: string;
}): ReactElement {
  const router = useRouter();
  const numbers = useMemo(() => numbersOf(runs), [runs]);
  const onClick = (event: MouseEvent<HTMLElement>): void => {
    const url = followed(event.nativeEvent);
    if (url === null) return;
    event.preventDefault();
    router.push(url.pathname);
  };
  return (
    <nav className='nums' aria-label={label} onClick={onClick}>
      {numbers.map((n) => <a key={n} href={`${base}${n}`}>{n}</a>)}
    </nav>
  );
}
