import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { getCatalogue } from '../../../server/catalogue';
import { buildImageCredits } from '../../../server/images';
import { Notice } from '../../components/wiki/Notice';
import { RowList, Section } from '../../components/wiki/Rows';
import { formatCount, t, tf } from '../../lib/chrome';
import { creditsNotice } from '../../lib/image-notices';
import { readReader } from '../../lib/reader';
import { canonicalUrl, pageMetadata } from '../../lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readReader();
  const notice = creditsNotice(locale);
  return pageMetadata(notice.title, {
    description: notice.lead,
    canonical: canonicalUrl('/credits'),
    indexable: true,
  });
}

/** Who holds the rights of the images, and where each was taken: one line per source. */
export default async function CreditsPage(): Promise<ReactElement> {
  const { locale } = await readReader();
  const credits = buildImageCredits(await getCatalogue(), locale);
  return (
    <Notice notice={creditsNotice(locale)}>
      {credits.length === 0 ? null : (
        <Section title={t(locale, 'creditsSources')}>
          <RowList>
            {credits.map((credit) => (
              <div className='it' key={`${credit.rightsHolder} ${credit.source} ${credit.license}`}>
                <span className='n'>{credit.rightsHolder}</span>
                <span className='d'>
                  {[
                    credit.source === null
                      ? null
                      : tf(locale, 'creditsFrom', { site: credit.source }),
                    credit.license,
                  ].filter((part) =>
                    part !== null
                  ).join(' · ')}
                </span>
                <span className='m'>
                  {tf(locale, credit.count === 1 ? 'creditsOne' : 'creditsCount', {
                    n: formatCount(locale, credit.count),
                  })}
                </span>
              </div>
            ))}
          </RowList>
        </Section>
      )}
    </Notice>
  );
}
