'use client';
/**
 * The thin line of a wait, drawn once it has lasted 300 ms (REFONTE.md,
 * « Vitesse »): a timer rather than an animation's delay, so the wait
 * holds under reduced motion too.
 */
import { type ReactElement, useEffect, useState } from 'react';

const PATIENCE = 300;

export function LoadLine(
  { on, top = false }: { readonly on: boolean; readonly top?: boolean; },
): ReactElement | null {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!on) return undefined;
    const timer = setTimeout(() => setLate(true), PATIENCE);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [on]);
  return on && late ? <span className={top ? 'lline top' : 'lline'} aria-hidden='true' /> : null;
}
