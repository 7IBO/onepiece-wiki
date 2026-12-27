import Link from 'next/link';
import type { ReactElement } from 'react';
import type { EntityChip } from '../../../server/views';
import type { Locale } from '../../lib/chrome';
import { hrefOf, refLabel } from '../../lib/refs';

/** A link to a chapter, an episode or another page, written the short way. */
export function Ref(
  { chip, locale }: { readonly chip: EntityChip; readonly locale: Locale; },
): ReactElement {
  return <Link className='ch' href={hrefOf(chip)}>{refLabel(chip, locale)}</Link>;
}

/** A link to another page by its name, underlined as a wiki link. */
export function PageLink({ chip }: { readonly chip: EntityChip; }): ReactElement {
  return <Link className='ln' href={hrefOf(chip)}>{chip.name}</Link>;
}
