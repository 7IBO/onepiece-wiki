/** The main sections as tiles of colour: the home page's way into the wiki, and the menu's. */
import Link from 'next/link';
import type { ReactElement } from 'react';
import { type Locale, t } from '../../lib/chrome';
import type { Featured } from '../../lib/featured';
import { hueStyle } from '../../lib/hue';

type Props = {
  readonly sections: readonly Featured[];
  /** Given, each tile says what its section holds. */
  readonly locale?: Locale;
  readonly path?: string;
  readonly onNavigate?: () => void;
};

export function SectionTiles({ sections, locale, path, onNavigate }: Props): ReactElement {
  return (
    <div className='tiles'>
      {sections.map((section) => (
        <Link
          key={section.href}
          className='tile hue'
          style={hueStyle(section.hue)}
          href={section.href}
          aria-current={section.href === path ? 'page' : undefined}
          onClick={onNavigate}
        >
          <b>{section.label}</b>
          {locale === undefined ? null : <span>{t(locale, section.tagline)}</span>}
          <i className='jp' lang='ja' aria-hidden='true'>{section.glyph}</i>
        </Link>
      ))}
    </div>
  );
}
