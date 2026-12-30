/**
 * A grid of pages, each a picture zone with the name beneath it, at the
 * same place whether the page has an image or not. Without one the zone
 * shows the faces of who belongs there (a crew, a fruit's eater), else
 * the Japanese name on a quiet tint, so the photographs lead and a
 * missing one never reads as a broken file. Places and ships, which have
 * neither face nor picture, are short tiles with their Japanese name.
 */
import Link from 'next/link';
import type { CSSProperties, ReactElement, ReactNode } from 'react';
import type { ImageView } from '../../../server/images';
import { sectionGlyph } from '../../lib/featured';
import { hueStyle, pageHue } from '../../lib/hue';
import { bareName, largeName, letterCount } from '../../lib/native-name';
import { WorkImage } from './WorkImage';

type CardProps = {
  readonly href: string;
  readonly type: string;
  readonly slug: string;
  readonly name: string;
  readonly detail?: ReactNode;
  readonly native: string | null;
  readonly image?: ImageView | null;
  /** Shown when the page has no image of its own. */
  readonly faces?: readonly ImageView[];
  /** What a numbered work draws large without its cover: its number. */
  readonly number?: number | null;
};

/** The shape of the picture zone, by type (ADR-091: an unknown type takes the wide one). */
type Shape = 'tall' | 'wide' | 'cover' | 'tile';
const SHAPES: Readonly<Record<string, Shape>> = {
  character: 'tall',
  volume: 'cover',
  location: 'tile',
  ship: 'tile',
};

function Picture({ image }: { readonly image: ImageView; }): ReactElement {
  return (
    <WorkImage src={image.url} alt='' loading='lazy' decoding='async' width={220} height={275} />
  );
}

export function Card(
  { href, type, slug, name, detail = null, native, image = null, faces = [], number = null }:
    CardProps,
): ReactElement {
  const shape = SHAPES[type] ?? 'wide';
  const glyph = sectionGlyph(`/${href.split('/')[1]}`);
  const large = shape === 'tile' ? glyph : largeName(native) ?? glyph;
  // A place has no epithet: its Japanese name is what sets two of them apart.
  const said = shape === 'tile' && (detail === null || detail === '')
    ? <span className='jp' lang='ja'>{bareName(native)}</span>
    : detail;
  // Four faces make a square; three would leave a hole.
  const shown = image === null ? faces.slice(0, faces.length === 3 ? 2 : 4) : [image];
  const zone = ['im', image?.role === 'cover' ? 'whole' : '', shown.length > 1 ? 'many' : '']
    .filter((part) => part !== '').join(' ');
  return (
    <Link
      className={`card hue ${shape}`}
      style={hueStyle(pageHue(type, slug, image?.hue ?? null))}
      href={href}
    >
      <span className={zone}>
        {/* Under the images: it shows when there is none, or when a file is gone. */}
        {large === null ? null : (
          <span
            className='lg jp'
            lang='ja'
            aria-hidden='true'
            style={{ '--k': Math.max(3, letterCount(large)) } as CSSProperties}
          >
            {large}
          </span>
        )}
        {large !== null || number === null
          ? null
          : <span className='lg' aria-hidden='true'>{number}</span>}
        {shown.map((face) => <Picture key={face.url} image={face} />)}
      </span>
      <span className='tx'>
        <b>{name}</b>
        {said === null || said === '' ? null : <span>{said}</span>}
      </span>
    </Link>
  );
}

export function CardGrid({ children }: { readonly children: ReactNode; }): ReactElement {
  return <div className='cards'>{children}</div>;
}
