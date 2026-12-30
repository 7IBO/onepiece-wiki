/**
 * The coloured band at the top of a page: its name, what says who or
 * what it is, and beside it the page's image when it has one, else the
 * Japanese name drawn large. The large name is decoration; the readable
 * one stands under the title. A portrait melts into the band; a cover
 * is an object, shown whole. The large name stays under an image, hidden
 * while it is there (`images.css`), and comes back if its file is gone.
 */
import type { CSSProperties, ReactElement, ReactNode } from 'react';
import type { ImageView } from '../../../server/images';
import { hueStyle } from '../../lib/hue';
import { letterCount } from '../../lib/native-name';
import { WorkImage } from './WorkImage';

/** Under this width a portrait stretched over the band is a blur: it is framed instead. */
const BAND_MIN = 300;
/** From this shape on, the band keeps the middle of a portrait: its top alone would cut the face. */
const SQUARE = 0.9;

type Props = {
  readonly hue: number;
  readonly title: string;
  readonly large?: string | null;
  readonly image?: ImageView | null;
  readonly crumb?: ReactNode;
  /** A shorter band, for a page whose content is the list under it. */
  readonly low?: boolean;
  readonly children?: ReactNode;
};

export function Hero(
  { hue, title, large = null, image = null, crumb = null, low = false, children }: Props,
): ReactElement {
  const small = image?.role !== 'cover' && (image?.width ?? BAND_MIN) < BAND_MIN;
  const square = (image?.width ?? 0) >= SQUARE * (image?.height ?? Infinity);
  const whole = small || image?.role === 'cover';
  const classes = ['hero', 'hue', low ? 'low' : '', image === null ? '' : whole ? 'cover' : 'face']
    .filter((name) => name !== '').join(' ');
  return (
    <header className={classes} style={hueStyle(hue)}>
      <div className='ht'>
        {crumb}
        <h1 className='h1' tabIndex={-1}>{title}</h1>
        {children}
      </div>
      {image === null ? null : (
        <WorkImage
          className={small ? 'pic small' : square ? 'pic square' : 'pic'}
          src={image.url}
          alt={image.alt}
          width={image.width ?? undefined}
          height={image.height ?? undefined}
          decoding='async'
          fetchPriority='high'
        />
      )}
      {large === null ? null : (
        <span
          className='big jp'
          lang='ja'
          aria-hidden='true'
          style={{ '--k': Math.max(2, letterCount(large)) } as CSSProperties}
        >
          {large}
        </span>
      )}
    </header>
  );
}
