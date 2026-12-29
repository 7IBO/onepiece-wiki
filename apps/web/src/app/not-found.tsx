import Link from 'next/link';
import type { ReactElement } from 'react';
import { Hero } from '../components/wiki/Hero';
import { t } from '../lib/chrome';
import { readReader } from '../lib/reader';

export default async function NotFound(): Promise<ReactElement> {
  const { locale } = await readReader();
  return (
    <>
      <Hero hue={232} title={t(locale, 'notFoundTitle')}>
        <p className='lead'>{t(locale, 'notFoundLead')}</p>
        <div className='acts'>
          <Link className='btn btn-2' href='/'>{t(locale, 'backHome')}</Link>
        </div>
      </Hero>
    </>
  );
}
