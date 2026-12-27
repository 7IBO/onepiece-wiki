import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { CONTACT, legalNotice } from '../../lib/legal';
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

/** A line this short is an identity line (an address, a number): balanced, it never leaves one word alone. */
const SHORT_LINE = 90;

/** The contact address, wherever a line names it, becomes a mail link. */
function WithContactLink({ line }: { readonly line: string; }): ReactElement {
  const at = line.indexOf(CONTACT);
  if (at === -1) return <>{line}</>;
  return (
    <>
      {line.slice(0, at)}
      <a className='ln' href={`mailto:${CONTACT}`}>{CONTACT}</a>
      {line.slice(at + CONTACT.length)}
    </>
  );
}

export default async function LegalPage(): Promise<ReactElement> {
  const { locale } = await readReader();
  const notice = legalNotice(locale);
  return (
    <>
      <header className='ahead'>
        <h1 className='h1'>{notice.title}</h1>
        <p className='lead ttl'>{notice.lead}</p>
      </header>
      {notice.sections.map((section) => (
        <section key={section.title} className='sec'>
          <h2 className='h2'>{section.title}</h2>
          <div className='prose gap'>
            {section.lines.map((line) => (
              <p key={line} className={line.length < SHORT_LINE ? 'bal' : undefined}>
                <WithContactLink line={line} />
              </p>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
