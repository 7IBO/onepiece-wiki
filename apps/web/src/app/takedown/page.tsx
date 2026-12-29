import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { Notice } from '../../components/wiki/Notice';
import { takedownNotice } from '../../lib/image-notices';
import { readReader } from '../../lib/reader';
import { canonicalUrl, pageMetadata } from '../../lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readReader();
  const notice = takedownNotice(locale);
  return pageMetadata(notice.title, {
    description: notice.lead,
    canonical: canonicalUrl('/takedown'),
    indexable: true,
  });
}

export default async function TakedownPage(): Promise<ReactElement> {
  const { locale } = await readReader();
  return <Notice notice={takedownNotice(locale)} />;
}
