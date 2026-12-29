import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { buildImageCredits } from '../../../server/images';
import { Notice } from '../../components/wiki/Notice';
import { RowList, Section } from '../../components/wiki/Rows';
import { t, tf } from '../../lib/chrome';
import { creditsNotice } from '../../lib/image-notices';
import { workImagesShown } from '../../lib/images';
import { readReader } from '../../lib/reader';
import { canonicalUrl, pageMetadata } from '../../lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readReader();
  const notice = creditsNotice(locale, workImagesShown());
  return pageMetadata(notice.title, {
    description: notice.lead,
    canonical: canonicalUrl('/credits'),
    indexable: true,
  });
}

/** Who holds the rights of the images, and where each was taken: one line per source. */
export default async function CreditsPage(): Promise<ReactElement> {
  const { locale } = await readReader();
  const credits = buildImageCredits();
  return (
    <Notice notice={creditsNotice(locale, credits.length > 0)}>
      {credits.length === 0 ? null : (
        <Section title={t(locale, 'creditsSources')}>
          <RowList>
            {credits.map((credit) => (
              <div className='it' key={`${credit.rightsHolder} ${credit.source}`}>
                <span className='n'>{credit.rightsHolder}</span>
                {credit.source === null
                  ? null
                  : (
                    <span className='d'>
                      {tf(locale, 'creditsFrom', { site: credit.source })}
                    </span>
                  )}
              </div>
            ))}
          </RowList>
        </Section>
      )}
    </Notice>
  );
}
