'use client';
/** A page that failed to draw: the error is reported, and the reader can try again. */
import Link from 'next/link';
import { type ReactElement, useEffect } from 'react';
import { Hero } from '../components/wiki/Hero';
import { type Locale, t } from '../lib/chrome';
import { reportClientError } from '../lib/client-errors';

export default function PageError(
  { error, reset }: { readonly error: Error; readonly reset: () => void; },
): ReactElement {
  useEffect(() => reportClientError(error), [error]);
  const locale: Locale = typeof document !== 'undefined' && document.documentElement.lang === 'fr'
    ? 'fr'
    : 'en';
  return (
    <>
      <Hero hue={232} title={t(locale, 'errorTitle')}>
        <p className='lead'>{t(locale, 'errorLead')}</p>
        <div className='acts'>
          <button className='btn btn-1' type='button' onClick={reset}>{t(locale, 'retry')}</button>
          <Link className='btn btn-2' href='/'>{t(locale, 'backHome')}</Link>
        </div>
      </Hero>
    </>
  );
}
