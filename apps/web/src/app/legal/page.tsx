import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { Notice } from '../../components/wiki/Notice';
import { legalNotice } from '../../lib/legal';
import { readReader } from '../../lib/reader';
import { canonicalUrl, pageMetadata } from '../../lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readReader();
  const notice = legalNotice(locale);
  return pageMetadata(notice.title, {
    description: notice.lead,
    canonical: canonicalUrl('/legal'),
    indexable: true,
  });
}

export default async function LegalPage(): Promise<ReactElement> {
  const { locale } = await readReader();
  return <Notice notice={legalNotice(locale)} />;
}
