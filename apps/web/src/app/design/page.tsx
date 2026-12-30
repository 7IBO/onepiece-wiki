/**
 * The design system at full size: every token, and the main components
 * drawn with the site's own classes (docs/design-system.md). For whoever
 * works on the site: no menu leads here and search engines are told to
 * leave it out.
 */
import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import type { SourceItemView } from '../../../server/views';
import { Card, CardGrid } from '../../components/wiki/Cards';
import { Hero } from '../../components/wiki/Hero';
import { Nums, Row, RowList, Section } from '../../components/wiki/Rows';
import { ValueDetail, type ValueRecord } from '../../components/wiki/ValueDetail';
import type { Locale } from '../../lib/chrome';
import { hueStyle, SPREAD } from '../../lib/hue';
import { readReader } from '../../lib/reader';

const TITLE = 'Design system';

export const metadata: Metadata = {
  title: TITLE,
  description: 'The colours, type and components of the site, at full size.',
  robots: { index: false, follow: false },
};

const COLOURS = [
  ['bg', 'page'],
  ['bg-2', 'field, quiet button'],
  ['bg-3', 'thumbnail'],
  ['hover', 'under the pointer'],
  ['active', 'current item'],
  ['line', 'between rows'],
  ['line-2', 'edge of a control'],
  ['fg', 'text, on white and on every hue'],
  ['fg-2', 'second line'],
  ['fg-3', 'labels, notes'],
  ['sun', 'position, main action'],
  ['sun-2', 'bounty, hovered card'],
  ['link', 'link, keyboard focus'],
  ['amber', 'flagged value'],
  ['red', 'error'],
] as const;

const TYPE = [
  ['h1', '64 / 42'],
  ['ttl', '20'],
  ['h2', '30 / 27'],
  ['h3', '20'],
  ['lead', '20 / 18'],
  ['note', '15'],
] as const;

const chapter = (n: number): SourceItemView['chip'] => ({
  id: `manga-chapter:${n}`,
  type: 'manga-chapter',
  urlSegment: 'chapters',
  typeLabel: 'Chapter',
  slug: String(n),
  name: `Chapter ${n}`,
});

const record = (status: ValueRecord['status'], display: string): ValueRecord => ({
  label: 'Age',
  display,
  status,
  since: { label: 'ch. 1', href: '/chapters/1', said: false },
  until: null,
  event: null,
  epistemic: null,
  actual: null,
  qualifiers: [],
  fixHref: '/design',
});

function Values({ locale }: { readonly locale: Locale; }): ReactElement {
  return (
    <div className='ibox'>
      <dl>
        {([['reviewed', '17'], ['auto_imported', '19'], ['flagged', '21']] as const).map((
          [status, value],
        ) => (
          <div key={status}>
            <dt>{status}</dt>
            <dd>
              <ValueDetail locale={locale} record={record(status, value)} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default async function DesignPage(): Promise<ReactElement> {
  const { locale } = await readReader();
  const numbers = Array.from({ length: 12 }, (_, i): SourceItemView => ({
    chip: chapter(i + 1),
    number: i + 1,
    current: i === 4,
  } as SourceItemView));
  return (
    <div lang='en'>
      <Hero hue={232} title={TITLE} large='航海'>
        <p className='lead'>
          The site’s colours, type and main components, at the size readers see them.
        </p>
      </Hero>
      <Section title='Colour'>
        <div className='grid grid-cols-2 gap-4 sm:grid-cols-4'>
          {COLOURS.map(([name, use]) => (
            <div key={name}>
              <div className='swatch' style={{ background: `var(--color-${name})` }} />
              <p>{name}</p>
              <p className='note'>{use}</p>
            </div>
          ))}
        </div>
      </Section>
      <Section title='Hues'>
        <div className='grid grid-cols-3 gap-4 sm:grid-cols-9'>
          {SPREAD.map((hue) => (
            <div key={hue} className='hue' style={hueStyle(hue)}>
              <div className='swatch' style={{ background: 'var(--hero)' }} />
              <div className='swatch' style={{ background: 'var(--soft)' }} />
              <p className='note'>{hue}</p>
            </div>
          ))}
        </div>
      </Section>
      <Section title='Cards'>
        <CardGrid>
          <Card
            href='/characters/nami'
            type='character'
            slug='nami'
            name='Nami'
            detail='Navigator'
            native='ナミ'
          />
          <Card
            href='/characters/nico-robin'
            type='character'
            slug='nico-robin'
            name='Nico Robin'
            detail='Archaeologist'
            native='ニコ・ロビン'
          />
          <Card
            href='/characters/usopp'
            type='character'
            slug='usopp'
            name='Usopp'
            detail='Sniper'
            native='ウソップ'
          />
        </CardGrid>
        <CardGrid>
          <Card
            href='/locations/syrup-village'
            type='location'
            slug='syrup-village'
            name='Syrup Village'
            native='シロップ村'
          />
          <Card
            href='/ships/going-merry'
            type='ship'
            slug='going-merry'
            name='Going Merry'
            native='ゴーイング・メリー号'
          />
        </CardGrid>
      </Section>
      <Section title='Type'>
        <div className='grid gap-6'>
          {TYPE.map(([name, size]) => (
            <div key={name}>
              <p className={name}>Monkey D. Luffy</p>
              <p className='note'>.{name}, {size} px</p>
            </div>
          ))}
        </div>
      </Section>
      <Section title='Buttons'>
        <div className='flex gap-2'>
          <button className='btn btn-1' type='button'>First</button>
          <button className='btn btn-2' type='button'>Second</button>
          <button className='btn btn-3' type='button'>Third</button>
        </div>
      </Section>
      <Section title='Segmented'>
        <div className='seg' style={{ maxWidth: 280 }}>
          <button type='button' aria-pressed='true'>Manga</button>
          <button type='button' aria-pressed='false'>Anime</button>
        </div>
      </Section>
      <Section title='Tabs'>
        <nav className='stabs' aria-label='Tabs' style={{ position: 'static' }}>
          <a href='/design' aria-current='page'>Overview</a>
          <a href='/design'>
            Relations<span className='cnt'>8</span>
          </a>
        </nav>
      </Section>
      <Section title='Field'>
        <input className='inp' aria-label='Chapter' defaultValue='1043' inputMode='numeric' />
      </Section>
      <Section title='Table'>
        <table className='tbl'>
          <thead>
            <tr>
              <th scope='col'>Value</th>
              <th scope='col'>Since</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>30,000,000</td>
              <td>ch. 96</td>
            </tr>
            <tr>
              <td>100,000,000</td>
              <td>ch. 213</td>
            </tr>
          </tbody>
        </table>
      </Section>
      <Section title='Rows'>
        <RowList>
          <Row href='/characters/nami' name='Nami' detail='Navigator' meta='ch. 8' />
          <Row href='/characters/usopp' name='Usopp' detail='Sniper' meta='ch. 23' here />
          <Row href='/characters/sanji' name='Sanji' />
        </RowList>
      </Section>
      <Section title='Number strip'>
        <Nums items={numbers} label='Chapters' />
      </Section>
      <Section title='Values'>
        <Values locale={locale} />
      </Section>
      <Section title='Position bar'>
        <div className='posbar'>
          <p>
            <b>This page stops at chapter 1.</b> Say where you are to see the rest.
          </p>
          <div className='acts'>
            <button className='btn btn-1' type='button'>Set my position</button>
          </div>
        </div>
      </Section>
    </div>
  );
}
