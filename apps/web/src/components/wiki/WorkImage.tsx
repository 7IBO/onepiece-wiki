'use client';
/**
 * An image of the work that leaves nothing behind when its file is gone
 * (removed from the store at its owner's request): the coloured tile
 * under it shows instead of a broken icon.
 */
import { type ComponentProps, type ReactElement, useCallback, useState } from 'react';

type Props = Omit<ComponentProps<'img'>, 'ref' | 'onError' | 'alt'> & {
  readonly alt: string;
  readonly onMissing?: () => void;
};

export function WorkImage({ onMissing, alt, ...image }: Props): ReactElement | null {
  const [missing, setMissing] = useState(false);
  const fail = useCallback((): void => {
    setMissing(true);
    onMissing?.();
  }, [onMissing]);
  // The file may have failed before React took over: the event is then lost.
  const check = useCallback((node: HTMLImageElement | null): void => {
    if (node !== null && node.complete && node.naturalWidth === 0 && node.currentSrc !== '') fail();
  }, [fail]);
  return missing ? null : <img {...image} alt={alt} ref={check} onError={fail} />;
}
