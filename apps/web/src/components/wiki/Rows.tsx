/**
 * Lists of pages: one row is two lines, the name, then what says who or
 * what it is, with the chapter and episode on the right; a portrait at
 * the height of the two lines when the page has one.
 */
import Link from 'next/link';
import type { ReactElement, ReactNode } from 'react';
import type { ImageView } from '../../../server/images';
import type { SourceItemView } from '../../../server/views';
import { runsOf } from '../../lib/number-runs';
import { hrefOf } from '../../lib/refs';
import { NumberGrid } from './NumberGrid';
import { WorkImage } from './WorkImage';

type RowProps = {
  readonly href: string;
  readonly name: string;
  readonly detail?: ReactNode;
  readonly meta?: ReactNode;
  readonly image?: ImageView | null;
  /** The reader's own place in the list (their chapter, their arc). */
  readonly here?: boolean;
};

export function Row(
  { href, name, detail, meta, image = null, here = false }: RowProps,
): ReactElement {
  const classes = ['it', image === null ? '' : 'av', here ? 'here' : ''].filter((c) => c !== '')
    .join(' ');
  return (
    <div className={classes}>
      {image === null ? null : (
        <span className={image.role === 'cover' ? 'th whole' : 'th'}>
          <WorkImage
            src={image.url}
            alt=''
            loading='lazy'
            decoding='async'
            width={44}
            height={44}
          />
        </span>
      )}
      <span className='n'>
        <Link href={href} aria-current={here ? 'true' : undefined}>{name}</Link>
      </span>
      {detail === undefined || detail === null || detail === ''
        ? null
        : <span className='d'>{detail}</span>}
      {meta === undefined || meta === null ? null : <span className='m'>{meta}</span>}
    </div>
  );
}

/** `cols` sets the rows side by side where the list has the width of the page. */
export function RowList(
  { children, cols = false }: { readonly children: ReactNode; readonly cols?: boolean; },
): ReactElement {
  return <div className={cols ? 'list cols' : 'list'}>{children}</div>;
}

/** Past this many numbers, the strip is sent as runs: Luffy has 2,132. */
const LONG = 60;

/** Works in their order, as a strip of numbers; the one this page is about is lit. */
export function Nums(
  { items, label }: { readonly items: readonly SourceItemView[]; readonly label: string; },
): ReactElement {
  const first = items[0];
  const runs = items.length > LONG ? runsOf(items) : null;
  if (first !== undefined && runs !== null) {
    return <NumberGrid base={`/${first.chip.urlSegment}/`} runs={runs} label={label} />;
  }
  return (
    <nav className='nums' aria-label={label}>
      {items.map((item) => (
        <Link
          key={item.chip.id}
          href={hrefOf(item.chip)}
          aria-current={item.current ? 'page' : undefined}
          title={item.chip.name}
        >
          {item.number ?? item.chip.name}
        </Link>
      ))}
    </nav>
  );
}

/** A section of a page: a heading, a line on the right, then its content. */
export function Section(
  { title, aside, children, id }: {
    readonly title: string;
    readonly aside?: ReactNode;
    readonly children: ReactNode;
    readonly id?: string;
  },
): ReactElement {
  return (
    <section className='sec' id={id}>
      <div className='sech'>
        <h2 className='h2'>{title}</h2>
        {aside ?? null}
      </div>
      {children}
    </section>
  );
}
