import Link from 'next/link';
import type { ReactElement } from 'react';
import { t } from '../lib/chrome';
import { readReader } from '../lib/reader';

export default async function NotFound(): Promise<ReactElement> {
  const { locale } = await readReader();
  return (
    <>
      <header className='ahead'>
        <h1 className='h1'>{t(locale, 'notFoundTitle')}</h1>
        <p className='lead ttl'>{t(locale, 'notFoundLead')}</p>
      </header>
      <div className='hero'>
        <div className='acts'>
          <Link className='btn btn-2' href='/'>{t(locale, 'backHome')}</Link>
        </div>
      </div>
    </>
  );
}
