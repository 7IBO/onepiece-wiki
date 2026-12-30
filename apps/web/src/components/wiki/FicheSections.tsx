/**
 * The blocks of a page's article and of its tabs, drawn from the view
 * model alone: a block shows only when its data exists at the reader's
 * position, and nothing names a fact the reader has not reached.
 */
import Link from 'next/link';
import type { ReactElement, ReactNode } from 'react';
import type { ProgressCursor } from '../../../server/progress';
import type {
  EntityView,
  MemberRowView,
  MemberThumbView,
  PropertyView,
  ReviewStatusView,
  SourceItemView,
} from '../../../server/views';
import { type ChromeKey, formatCount, type Locale, t, tf } from '../../lib/chrome';
import { dashboardEntityUrl } from '../../lib/dashboard';
import { type FicheTab, LIST_PREVIEW } from '../../lib/fiche-tabs';
import { pagerLabel } from '../../lib/heading';
import { Markdown } from '../../lib/markdown';
import { around, NUMS_WINDOW } from '../../lib/nums';
import type { Position } from '../../lib/position';
import { readNext } from '../../lib/read-mark';
import { hrefOf, refLabel } from '../../lib/refs';
import { pathOf } from '../../lib/scope';
import { Card, CardGrid } from './Cards';
import { Dated, Value } from './Infobox';
import { LinksTab } from './LinksTab';
import { ReadNextButton } from './ReadMark';
import { Ref } from './Ref';
import { Nums, Row, RowList, Section } from './Rows';

type Props = { readonly view: EntityView; readonly locale: Locale; };

const STATUS_SHORT: Readonly<Record<ReviewStatusView, ChromeKey>> = {
  reviewed: 'statusShortReviewed',
  auto_imported: 'statusShortToVerify',
  not_reviewed: 'statusShortToVerify',
  flagged: 'statusShortFlagged',
};

/** The link to a tab, shown only when the section holds less than the tab. */
function SeeAll(
  { view, tab, shown, scope, locale }: {
    readonly view: EntityView;
    readonly tab: FicheTab | null;
    readonly shown: number;
    readonly scope: string | null;
    readonly locale: Locale;
  },
): ReactNode {
  if (tab === null || (tab.count ?? 0) <= shown) return null;
  return (
    <Link href={pathOf(view, tab.id, scope)}>
      {tf(locale, 'seeAll', { n: formatCount(locale, tab.count ?? 0) })}
    </Link>
  );
}

function MemberCards({ members, locale, limit }: {
  readonly members: readonly MemberRowView[];
  readonly locale: Locale;
  readonly limit?: number;
}): ReactElement {
  const shown = limit === undefined ? members : members.slice(0, limit);
  return (
    <CardGrid>
      {shown.map((member) => {
        const said = [member.role, member.rank, member.stat?.replaceAll(' ', '\u00a0') ?? null]
          .filter((part) => part !== null);
        const identity = said.length === 0 ? member.secondary : said.join(', ');
        const at = member.until === null
          ? (member.since === null
            ? null
            : tf(locale, 'since', { ref: refLabel(member.since, locale) }))
          : tf(locale, 'until', { ref: refLabel(member.until, locale) });
        return (
          <Card
            key={member.chip.id}
            href={hrefOf(member.chip)}
            type={member.chip.type}
            slug={member.chip.slug}
            name={member.chip.name}
            native={member.native}
            image={member.image}
            // On its own line: next to a bounty, the chapter they joined reads as the bounty's.
            detail={
              <>
                {identity}
                {at === null ? null : <small>{at}</small>}
              </>
            }
          />
        );
      })}
    </CardGrid>
  );
}

/** A long cast shows its first cards; the rest opens in place, with no script. */
function ThumbCards({ members, locale }: {
  readonly members: readonly MemberThumbView[];
  readonly locale: Locale;
}): ReactElement {
  const card = (member: MemberThumbView): ReactElement => (
    <Card
      key={member.chip.id}
      href={hrefOf(member.chip)}
      type={member.chip.type}
      slug={member.chip.slug}
      name={member.chip.name}
      native={member.native}
      image={member.image}
      detail={member.note ?? member.secondary}
    />
  );
  // One more row at most is shown at once: a button would take its place.
  const cut = members.length > LIST_PREVIEW + 4 ? LIST_PREVIEW : members.length;
  const rest = members.slice(cut);
  return (
    <>
      <CardGrid>{members.slice(0, cut).map(card)}</CardGrid>
      {rest.length === 0 ? null : (
        <details className='rest'>
          <summary>
            <span className='more'>
              {tf(locale, 'seeAll', { n: formatCount(locale, members.length) })}
            </span>
            <span className='less'>{t(locale, 'seeFewer')}</span>
          </summary>
          <CardGrid>{rest.map(card)}</CardGrid>
        </details>
      )}
    </>
  );
}

function SourceRows(
  { items, locale }: { readonly items: readonly SourceItemView[]; readonly locale: Locale; },
): ReactElement {
  return (
    <RowList>
      {items.map((item) => (
        <Row
          key={item.chip.id}
          href={hrefOf(item.chip)}
          name={item.chip.name}
          image={item.image}
          here={item.current}
          detail={item.context?.name ?? null}
          meta={refLabel(item.chip, locale) === item.chip.name ? null : refLabel(item.chip, locale)}
        />
      ))}
    </RowList>
  );
}

/** The property shown as a sum with the ones before it (ADR-091: absent, nothing shows). */
const BOUNTY = 'bounty';

/** The bounty of today in large, the ones before it beside, newest first. */
function Bounty(
  { view, property, locale }: {
    readonly view: EntityView;
    readonly property: PropertyView;
    readonly locale: Locale;
  },
): ReactElement | null {
  const [last, ...before] = property.entries.toReversed();
  if (last === undefined) return null;
  return (
    <Section title={property.label}>
      <div className='sum'>
        <p>
          <span className='v'>
            <Value view={view} label={property.label} entry={last} locale={locale} />
          </span>
          {last.since === null
            ? null
            : <Dated locale={locale} keyName='since' chip={last.since} />}
        </p>
        {before.length === 0 ? null : (
          <ol>
            {before.map((entry, index) => (
              <li key={`${entry.display}:${entry.since?.id ?? index}`}>
                <Value view={view} label={property.label} entry={entry} locale={locale} />
                {entry.since === null ? null : <Ref chip={entry.since} locale={locale} />}
              </li>
            ))}
          </ol>
        )}
      </div>
    </Section>
  );
}

/** A value that changed over the story (a bounty, a status) gets its whole dated history as a table. */
function History(
  { view, property, locale }: {
    readonly view: EntityView;
    readonly property: PropertyView;
    readonly locale: Locale;
  },
): ReactElement {
  if (property.id === BOUNTY) return <Bounty view={view} property={property} locale={locale} />;
  const ends = property.entries.some((entry) => entry.until !== null);
  return (
    <Section title={property.label}>
      <table className='tbl'>
        <thead>
          <tr>
            <th scope='col'>{t(locale, 'colValue')}</th>
            <th scope='col'>{t(locale, 'colSince')}</th>
            {ends ? <th scope='col'>{t(locale, 'colUntil')}</th> : null}
          </tr>
        </thead>
        <tbody>
          {property.entries.map((entry, index) => (
            <tr key={`${entry.display}:${entry.since?.id ?? index}`}>
              <td>
                <Value view={view} label={property.label} entry={entry} locale={locale} />
              </td>
              <td>{entry.since === null ? null : <Ref chip={entry.since} locale={locale} />}</td>
              {ends
                ? (
                  <td>
                    {entry.until === null ? null : <Ref chip={entry.until} locale={locale} />}
                  </td>
                )
                : null}
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function SourcesLine(
  { view, locale, withLink, scope = null }: Props & {
    readonly withLink: boolean;
    readonly scope?: string | null;
  },
): ReactElement {
  return (
    <p className='src'>
      {t(locale, 'sourcesLine')} {withLink
        ? (
          <Link className='ln' href={pathOf(view, 'sources', scope)}>
            {t(locale, 'sourcesAll')}
          </Link>
        )
        : null}
    </p>
  );
}

export function Overview(
  { view, locale, tabs, position, scope }: Props & {
    readonly tabs: readonly FicheTab[];
    /** The position as the reader gave it: the pager offers the next chapter from the reader's own. */
    readonly position: Position;
    readonly scope: string | null;
  },
): ReactElement {
  const tab = (id: string): FicheTab | null =>
    tabs.find((candidate) => candidate.id === id) ?? null;
  const template = view.template;
  const next = readNext(view.type, view.sequence, position);
  const histories = view.properties.filter((property) => property.entries.length > 1);
  const history = (property: PropertyView): ReactElement => (
    <History key={property.id} view={view} property={property} locale={locale} />
  );
  const crews = template.kind === 'character'
    ? template.crews.map((crew) => (
      <Section
        key={crew.crew.id}
        title={crew.crew.name}
        aside={
          <p>
            <Link href={hrefOf(crew.crew)}>{crew.role ?? crew.label}</Link>
            {crew.until === null ? null : (
              <>
                {' '}
                <Dated locale={locale} keyName='until' chip={crew.until} />
              </>
            )}
          </p>
        }
      >
        {crew.members.length === 0 ? null : <ThumbCards members={crew.members} locale={locale} />}
      </Section>
    ))
    : null;
  return (
    <>
      {view.narrative === null ? null : (
        <section className='sec'>
          <Markdown markdown={view.narrative} />
        </section>
      )}

      {template.kind === 'crew' && template.members.length > 0
        ? (
          <Section
            title={t(locale, 'members')}
            aside={
              <SeeAll
                view={view}
                tab={tab('members')}
                shown={LIST_PREVIEW}
                scope={scope}
                locale={locale}
              />
            }
          >
            <MemberCards members={template.members} locale={locale} limit={LIST_PREVIEW} />
          </Section>
        )
        : null}
      {template.kind === 'devil-fruit' && template.users.length > 0
        ? (
          <Section
            title={t(locale, 'users')}
            aside={
              <SeeAll
                view={view}
                tab={tab('users')}
                shown={LIST_PREVIEW}
                scope={scope}
                locale={locale}
              />
            }
          >
            <MemberCards members={template.users} locale={locale} limit={LIST_PREVIEW} />
          </Section>
        )
        : null}
      {template.kind === 'source'
        ? (
          <>
            {[template.arc, template.volume].map((position) =>
              position === null ? null : (
                <Section
                  key={position.chip.id}
                  title={tf(locale, 'labelled', {
                    label: position.label,
                    value: position.chip.name,
                  })}
                  aside={position.items.length > NUMS_WINDOW
                    ? (
                      <Link href={hrefOf(position.chip)}>
                        {tf(locale, 'seeAll', { n: formatCount(locale, position.items.length) })}
                      </Link>
                    )
                    : undefined}
                >
                  <Nums items={around(position.items)} label={position.chip.name} />
                </Section>
              )
            )}
          </>
        )
        : null}
      {template.kind === 'container'
        ? template.groups.map((group) => {
          const first = group.items[0];
          if (first === undefined) return null;
          // A few items read better by name (a saga's arcs, a volume's
          // chapters); a long run of numbers becomes a strip.
          const numbered = group.items.length > LIST_PREVIEW
            && group.items.every((item) => item.number !== null);
          return (
            <Section
              key={group.relationKey}
              title={group.label}
              aside={
                <SeeAll
                  view={view}
                  tab={tab(first.chip.urlSegment)}
                  shown={numbered ? NUMS_WINDOW : LIST_PREVIEW}
                  scope={scope}
                  locale={locale}
                />
              }
            >
              {numbered
                ? <Nums items={around(group.items)} label={group.label} />
                : <SourceRows items={group.items.slice(0, LIST_PREVIEW)} locale={locale} />}
            </Section>
          );
        })
        : null}

      {view.cast.map((group) => (
        <Section
          key={group.type}
          title={tf(locale, 'labelled', { label: t(locale, 'cast'), value: group.typeLabel })}
        >
          <ThumbCards members={group.items} locale={locale} />
        </Section>
      ))}

      {histories.filter((property) => property.id === BOUNTY).map(history)}

      {crews}

      {histories.filter((property) => property.id !== BOUNTY).map(history)}

      {view.availability.length === 0 ? null : (
        <Section title={t(locale, 'availableOn')}>
          <RowList>
            {view.availability.map((item) => (
              <Row
                key={item.platform.id}
                href={item.url ?? hrefOf(item.platform)}
                name={item.platform.name}
              />
            ))}
          </RowList>
        </Section>
      )}

      {view.sequence === null
          || (view.sequence.prev === null && view.sequence.next === null && next === null)
        ? null
        : (
          <nav className='pager' aria-label={view.sequence.label}>
            {view.sequence.prev === null ? null : (
              <Link href={hrefOf(view.sequence.prev.chip)}>
                <small>{pagerLabel(view, view.sequence.prev, 'previous', locale)}</small>
                <span>{view.sequence.prev.chip.name}</span>
              </Link>
            )}
            {view.sequence.next === null
              ? (next === null
                ? null
                : <ReadNextButton next={next} type={view.type} locale={locale} />)
              : (
                <Link className='next' href={hrefOf(view.sequence.next.chip)}>
                  <small>{pagerLabel(view, view.sequence.next, 'next', locale)}</small>
                  <span>{view.sequence.next.chip.name}</span>
                </Link>
              )}
          </nav>
        )}

      {view.missingProperties.length === 0 ? null : (
        <div className='missing'>
          <p>{t(locale, 'missingLead')}</p>
          <ul>{view.missingProperties.map((item) => <li key={item.value}>{item.label}</li>)}</ul>
          <a className='btn btn-2' href={dashboardEntityUrl(view.type, view.slug)} rel='noreferrer'>
            {t(locale, 'suggestFix')}
          </a>
        </div>
      )}

      <SourcesLine view={view} locale={locale} scope={scope} withLink />
    </>
  );
}

export function TabBody({ view, locale, tab, cursor }: Props & {
  readonly tab: FicheTab;
  /** The position the page is drawn at. */
  readonly cursor: ProgressCursor;
}): ReactElement {
  const template = view.template;
  switch (tab.id) {
    case 'members':
    case 'users': {
      const current = template.kind === 'crew'
        ? template.members
        : template.kind === 'devil-fruit'
        ? template.users
        : [];
      const former = template.kind === 'crew' || template.kind === 'devil-fruit'
        ? template.former
        : [];
      return (
        <>
          {current.length === 0 ? null : (
            <Section title={tab.label}>
              <MemberCards members={current} locale={locale} />
            </Section>
          )}
          {former.length === 0
            ? null
            : (
              <Section title={t(locale, tab.id === 'members' ? 'formerMembers' : 'formerUsers')}>
                <MemberCards members={former} locale={locale} />
              </Section>
            )}
        </>
      );
    }
    case 'relations':
      return <LinksTab view={view} locale={locale} cursor={cursor} />;
    case 'appearances':
      return (
        <>
          {view.appearances.map((group) => (
            <Section
              key={group.key}
              title={group.label}
              aside={
                <p>
                  {tf(locale, 'appearsIn', {
                    count: formatCount(locale, group.count),
                    total: formatCount(locale, group.total),
                  })}
                </p>
              }
            >
              <Nums items={group.items} label={group.label} />
            </Section>
          ))}
        </>
      );
    case 'sources':
      return <SourcesTab view={view} locale={locale} />;
    default: {
      if (template.kind !== 'container') return <></>;
      const group = template.groups.find((candidate) =>
        candidate.items[0]?.chip.urlSegment === tab.id
      );
      if (group === undefined) return <></>;
      return (
        <Section title={group.label}>
          <SourceRows items={group.items} locale={locale} />
        </Section>
      );
    }
  }
}

/** Every value of the page with its record: when it starts, when it ends, and how far it was checked. */
function SourcesTab({ view, locale }: Props): ReactElement {
  return (
    <>
      <Section title={t(locale, 'dataTitle')}>
        {view.properties.length === 0
          ? <p className='empty'>{t(locale, 'emptySection')}</p>
          : (
            <div className='scroll-x'>
              <table className='tbl'>
                <thead>
                  <tr>
                    <th scope='col'>{t(locale, 'colProperty')}</th>
                    <th scope='col'>{t(locale, 'colValue')}</th>
                    <th scope='col'>{t(locale, 'colSince')}</th>
                    <th scope='col'>{t(locale, 'colStatus')}</th>
                  </tr>
                </thead>
                <tbody>
                  {view.properties.flatMap((property) =>
                    property.entries.map((entry, index) => (
                      <tr key={`${property.id}:${index}`}>
                        <td>{index === 0 ? property.label : ''}</td>
                        <td>
                          <Value view={view} label={property.label} entry={entry} locale={locale} />
                        </td>
                        <td>
                          {entry.since === null ? null : <Ref chip={entry.since} locale={locale} />}
                        </td>
                        <td>{t(locale, STATUS_SHORT[entry.reviewStatus])}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
      </Section>
      <SourcesLine view={view} locale={locale} withLink={false} />
    </>
  );
}
