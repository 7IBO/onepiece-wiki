/**
 * `/legal`: the legal notice, linked from every page's footer. Static
 * text in the reader's locale (`lib/legal.ts`), no loader of its own.
 */
import { createFileRoute } from '@tanstack/react-router';
import { type ReactElement } from 'react';
import { CONTACT, legalNotice } from '../lib/legal';
import { useLocale } from './__root';

export const Route = createFileRoute('/legal')({
  head: () => ({ meta: [{ title: 'Legal notice · One Piece Wiki' }] }),
  component: LegalPage,
});

function LegalPage(): ReactElement {
  const notice = legalNotice(useLocale());
  return (
    <div className='page-column max-w-2xl pt-8 sm:pt-10'>
      <header className='mb-8'>
        <h1 className='display text-[clamp(1.9rem,5vw,3.2rem)] font-extrabold uppercase leading-[0.95] text-fg'>
          {notice.title}
        </h1>
        <p className='mt-2 text-sm text-muted'>{notice.lead}</p>
      </header>
      {notice.sections.map((section) => (
        <section key={section.title} className='border-t border-line py-5'>
          <h2 className='label-xs text-gold'>{section.title}</h2>
          {section.lines.map((line) => (
            <p key={line} className='mt-2 text-[15px] leading-relaxed text-fg'>
              <WithContactLink line={line} />
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}

/** The contact address, wherever a line names it, becomes a mail link. */
function WithContactLink({ line }: { readonly line: string; }): ReactElement {
  const at = line.indexOf(CONTACT);
  if (at === -1) return <>{line}</>;
  return (
    <>
      {line.slice(0, at)}
      <a href={`mailto:${CONTACT}`} className='text-gold underline underline-offset-2'>{CONTACT}</a>
      {line.slice(at + CONTACT.length)}
    </>
  );
}
