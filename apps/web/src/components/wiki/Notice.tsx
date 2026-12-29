/** A page of plain text about the wiki itself (legal notice, removal of an image): a title, then short sections. */
import type { ReactElement, ReactNode } from 'react';
import { CONTACT, type LegalNotice } from '../../lib/legal';
import { Hero } from './Hero';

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

export function Notice(
  { notice, children }: { readonly notice: LegalNotice; readonly children?: ReactNode; },
): ReactElement {
  return (
    <>
      <Hero hue={232} title={notice.title}>
        <p className='lead'>{notice.lead}</p>
      </Hero>
      {children}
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
