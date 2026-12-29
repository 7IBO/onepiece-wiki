/**
 * The coloured band at the top of a page: its name, what says who or
 * what it is, and the Japanese name drawn large beside it. The large
 * name is decoration; the readable one stands under the title.
 */
import type { CSSProperties, ReactElement, ReactNode } from 'react';
import { hueStyle } from '../../lib/hue';
import { letterCount } from '../../lib/native-name';

type Props = {
  readonly hue: number;
  readonly title: string;
  readonly large?: string | null;
  readonly crumb?: ReactNode;
  readonly children?: ReactNode;
};

export function Hero(
  { hue, title, large = null, crumb = null, children }: Props,
): ReactElement {
  return (
    <header className='hero hue' style={hueStyle(hue)}>
      <div className='ht'>
        {crumb}
        <h1 className='h1' tabIndex={-1}>{title}</h1>
        {children}
      </div>
      {large === null ? null : (
        <span
          className='big jp'
          lang='ja'
          aria-hidden='true'
          style={{ '--k': Math.max(2, letterCount(large)) } as CSSProperties}
        >
          {large}
        </span>
      )}
    </header>
  );
}
