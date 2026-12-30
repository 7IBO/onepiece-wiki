/**
 * The Relations tab: the map of the page's links beside the list that
 * names them (docs/design-system.md, « Link map »). The map is drawn on
 * the server and repeats the list, so it is hidden from assistive
 * technology and left out where the page is too narrow to read it; what
 * it alone shows, the links between neighbours, is said in words for a
 * screen reader.
 */
import Link from 'next/link';
import type { CSSProperties, ReactElement } from 'react';
import { linksAmong } from '../../../server/graph';
import type { ProgressCursor } from '../../../server/progress';
import type { EntityChip, EntityView } from '../../../server/views';
import { formatCount, type Locale, t, tf } from '../../lib/chrome';
import { buildLinkGraph, GRAPH_MAX, type LinkGraph, neighboursOf } from '../../lib/link-graph';
import { type PageLink, type PageLinkGroup, pageLinks } from '../../lib/page-links';
import { hrefOf } from '../../lib/refs';
import { Dated } from './Infobox';
import { Ref } from './Ref';
import { Row, RowList } from './Rows';

/** Where a name stands in the frame: from its own side, so a short one leaves its line longer. */
function placed(node: LinkGraph['nodes'][number]): CSSProperties {
  const top = `${node.y}%`;
  if (node.side === 'left') return { top, left: `${node.inset}%` };
  if (node.side === 'right') return { top, right: `${node.inset}%` };
  return { top, left: '50%' };
}

function Lines({ paths, dashed }: {
  readonly paths: readonly string[];
  readonly dashed: boolean;
}): ReactElement | null {
  return paths.length === 0
    ? null
    : <path className={dashed ? 'dash' : undefined} d={paths.join('')} />;
}

function LinkMap({ graph, view, locale }: {
  readonly graph: LinkGraph;
  readonly view: EntityView;
  readonly locale: Locale;
}): ReactElement {
  const notes = [
    t(locale, graph.chords.length === 0 ? 'graphNoteSolid' : 'graphNote'),
    graph.left === 0 ? null : tf(locale, 'graphLeft', {
      n: graph.nodes.length,
      total: formatCount(locale, graph.nodes.length + graph.left),
    }),
  ].filter((note) => note !== null);
  return (
    <div className='lmap'>
      <div className='fr' style={{ height: graph.height }} aria-hidden='true'>
        <svg viewBox='0 0 100 100' preserveAspectRatio='none' focusable='false'>
          <Lines paths={graph.chords} dashed />
          <Lines paths={graph.spokes} dashed={false} />
        </svg>
        <span className='nd me'>{view.name}</span>
        {graph.nodes.map((node) => (
          <Link
            key={node.target.id}
            className={`nd ${node.side}`}
            href={hrefOf(node.target)}
            style={placed(node)}
            tabIndex={-1}
            prefetch={false}
          >
            <small>{node.label}</small>
            <span>{node.target.name}</span>
          </Link>
        ))}
      </div>
      <p className='note' aria-hidden='true'>{notes.join(' ')}</p>
    </div>
  );
}

/** The dashed lines, in words. */
function Between({ graph, locale }: {
  readonly graph: LinkGraph;
  readonly locale: Locale;
}): ReactElement | null {
  if (graph.between.length === 0) return null;
  const names = new Map<string, EntityChip>(
    graph.nodes.map((node) => [node.target.id, node.target]),
  );
  return (
    <div className='sr'>
      <p>{t(locale, 'graphBetween')}</p>
      <ul>
        {graph.between.map((link) => (
          <li key={`${link.from} ${link.label} ${link.to}`}>
            {tf(locale, 'graphPair', {
              from: names.get(link.from)?.name ?? '',
              label: link.label.toLocaleLowerCase(locale),
              to: names.get(link.to)?.name ?? '',
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** When the link starts, or that it is over: a lost ship must not read as one still sailed. */
function LinkDate({ item, locale }: {
  readonly item: PageLink;
  readonly locale: Locale;
}): ReactElement | null {
  if (item.until !== null) return <Dated locale={locale} keyName='until' chip={item.until} />;
  return item.since === null ? null : <Ref chip={item.since} locale={locale} />;
}

function Groups({ groups, locale }: {
  readonly groups: readonly PageLinkGroup[];
  readonly locale: Locale;
}): ReactElement {
  return (
    <div className='lgroups'>
      {groups.map((group) => (
        <section key={group.key}>
          <h2 className='lgrp'>{group.label}</h2>
          <RowList>
            {group.items.map((item) => (
              <Row
                key={item.target.id}
                href={hrefOf(item.target)}
                name={item.target.name}
                image={item.image}
                detail={item.detail}
                meta={<LinkDate item={item} locale={locale} />}
              />
            ))}
          </RowList>
        </section>
      ))}
    </div>
  );
}

export function LinksTab({ view, locale, cursor }: {
  readonly view: EntityView;
  readonly locale: Locale;
  readonly cursor: ProgressCursor;
}): ReactElement {
  // Both ways of a family link read as one group, so its title takes no side.
  const groups = pageLinks(view).map((group) =>
    group.key === 'family-of' ? { ...group, label: t(locale, 'linkFamily') } : group
  );
  const ids = neighboursOf(groups).slice(0, GRAPH_MAX).map((entry) => entry.target.id);
  const graph = buildLinkGraph(groups, linksAmong(ids, locale, cursor), view.name);
  return (
    <div className='lbox'>
      <div className={graph === null ? undefined : 'lay'}>
        {graph === null ? null : <LinkMap graph={graph} view={view} locale={locale} />}
        <Groups groups={groups} locale={locale} />
        {graph === null ? null : <Between graph={graph} locale={locale} />}
      </div>
    </div>
  );
}
