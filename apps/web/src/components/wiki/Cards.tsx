/**
 * A grid of pages. A card shows its image when it has one; without one
 * it is a full tile of colour that carries the name, with its Japanese
 * drawn large (or its section's character when no source gives one), so
 * a missing portrait never reads as a broken file.
 */
import Link from 'next/link';
import type { CSSProperties, ReactElement, ReactNode } from 'react';
import type { ImageView } from '../../../server/images';
import { sectionGlyph } from '../../lib/featured';
import { hueStyle, pageHue } from '../../lib/hue';
import { largeName, letterCount } from '../../lib/native-name';
import { WorkImage } from './WorkImage';

type CardProps = {
  readonly href: string;
  readonly type: string;
  readonly slug: string;
  readonly name: string;
  readonly detail?: ReactNode;
  readonly native: string | null;
  readonly image?: ImageView | null;
};

export function Card(
  { href, type, slug, name, detail = null, native, image = null }: CardProps,
): ReactElement {
  const large = image === null ? largeName(native) ?? sectionGlyph(`/${href.split('/')[1]}`) : null;
  return (
    <Link
      className={image === null ? 'card nm hue' : 'card hue'}
      style={hueStyle(pageHue(type, slug, image?.hue ?? null))}
      href={href}
    >
      {image === null ? null : (
        <span className={image.role === 'cover' ? 'im whole' : 'im'}>
          <WorkImage
            src={image.url}
            alt=''
            loading='lazy'
            decoding='async'
            width={220}
            height={190}
          />
        </span>
      )}
      <span className='tx'>
        <b>{name}</b>
        {detail === null || detail === '' ? null : <span>{detail}</span>}
      </span>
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
    </Link>
  );
}

export function CardGrid({ children }: { readonly children: ReactNode; }): ReactElement {
  return <div className='cards'>{children}</div>;
}
