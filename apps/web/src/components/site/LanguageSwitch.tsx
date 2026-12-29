'use client';
/** The language of the interface, kept in a cookie; the data keep the names they have. */
import type { ReactElement } from 'react';
import { type Locale, t } from '../../lib/chrome';
import { writeLocale } from '../../lib/position';
import { useChrome } from './chrome-context';

export function LanguageSwitch({ locale }: { readonly locale: Locale; }): ReactElement {
  const { refresh } = useChrome();
  const choose = (next: Locale): void => {
    if (next === locale) return;
    writeLocale(next);
    refresh();
  };
  return (
    <div className='lang'>
      <div className='seg' role='group' aria-label={t(locale, 'language')}>
        <button type='button' aria-pressed={locale === 'fr'} onClick={() => choose('fr')} lang='fr'>
          Français
        </button>
        <button type='button' aria-pressed={locale === 'en'} onClick={() => choose('en')} lang='en'>
          English
        </button>
      </div>
    </div>
  );
}
