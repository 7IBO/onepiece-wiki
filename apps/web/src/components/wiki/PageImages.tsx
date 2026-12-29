'use client';
/**
 * The images of a page, in a band at its foot. A click opens the image
 * large, with what it shows, from which chapter, whose it is and where
 * it was taken; the arrows (or the keyboard's) go from one to the next.
 */
import { Dialog } from '@base-ui/react/dialog';
import Link from 'next/link';
import { type ReactElement, type ReactNode, useRef, useState } from 'react';
import type { PageImageView } from '../../../server/images';
import { type Locale, t, tf } from '../../lib/chrome';
import { hueStyle, pageHue } from '../../lib/hue';
import { hrefOf, refLabel } from '../../lib/refs';
import { ChevronIcon, CloseIcon } from '../site/icons';
import { WorkImage } from './WorkImage';

type Props = {
  readonly images: readonly PageImageView[];
  /** The page they are on: its own images need no link to it. */
  readonly pageId: string;
  readonly locale: Locale;
};

function Fact({ label, children }: {
  readonly label: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** The site an image was taken from, without its « www. ». */
function siteName(url: string): string {
  return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : url;
}

export function PageImages({ images: sent, pageId, locale }: Props): ReactElement | null {
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set());
  const close = useRef<HTMLButtonElement>(null);
  const images = sent.filter((item) => !missing.has(item.url));
  const [at, setAt] = useState<number | null>(null);
  const [last, setLast] = useState(0);
  if (images.length === 0) return null;
  const open = (index: number): void => {
    const next = (index + images.length) % images.length;
    setAt(next);
    setLast(next);
  };
  // The last image stays drawn while the window closes.
  const image = images[last] ?? images[0]!;
  const rights = image.rightsHolder ?? image.attribution;
  return (
    <section className='sec imgs'>
      <div className='sech'>
        <h2 className='h2'>{t(locale, 'pageImages')}</h2>
      </div>
      <ul className='strip'>
        {images.map((item, index) => (
          <li key={item.url}>
            <button type='button' onClick={() => open(index)}>
              <WorkImage
                className={item.role === 'cover' ? 'whole' : undefined}
                src={item.url}
                alt=''
                onMissing={() => setMissing((urls) => new Set(urls).add(item.url))}
                loading='lazy'
                decoding='async'
                width={150}
                height={150}
              />
              <span>{item.alt}</span>
              {item.since === null
                ? null
                : (
                  <small>
                    {tf(locale, 'since', { ref: refLabel(item.since, locale) })}
                  </small>
                )}
            </button>
          </li>
        ))}
      </ul>
      <Dialog.Root open={at !== null} onOpenChange={(next) => next ? open(last) : setAt(null)}>
        <Dialog.Portal>
          <Dialog.Backdrop className='scrim' />
          <Dialog.Popup
            className='viewer'
            initialFocus={close}
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft') open(last - 1);
              if (event.key === 'ArrowRight') open(last + 1);
            }}
          >
            <div
              className='pic hue'
              style={hueStyle(pageHue(image.shows.type, image.shows.slug, image.hue))}
            >
              <img key={image.url} src={image.url} alt='' decoding='async' />
              {images.length === 1 ? null : (
                <>
                  <button
                    className='ibtn prev'
                    type='button'
                    aria-label={t(locale, 'imagePrevious')}
                    onClick={() => open(last - 1)}
                  >
                    <ChevronIcon size={18} />
                  </button>
                  <button
                    className='ibtn next'
                    type='button'
                    aria-label={t(locale, 'imageNext')}
                    onClick={() => open(last + 1)}
                  >
                    <ChevronIcon size={18} />
                  </button>
                </>
              )}
            </div>
            <div className='inf'>
              <div className='top'>
                <Dialog.Title className='h3' aria-live='polite'>{image.alt}</Dialog.Title>
                <Dialog.Close ref={close} className='ibtn' aria-label={t(locale, 'close')}>
                  <CloseIcon />
                </Dialog.Close>
              </div>
              <dl>
                {image.since === null ? null : (
                  <Fact label={t(locale, 'imageFrom')}>
                    <Link href={hrefOf(image.since)}>{refLabel(image.since, locale)}</Link>
                  </Fact>
                )}
                {rights === null ? null : <Fact label={t(locale, 'imageRights')}>{rights}</Fact>}
                {image.origin === null
                  ? null
                  : <Fact label={t(locale, 'imageKind')}>{image.origin}</Fact>}
                {image.sourceUrl === null ? null : (
                  <Fact label={t(locale, 'imageSource')}>
                    <a href={image.sourceUrl} rel='noreferrer nofollow'>
                      {siteName(image.sourceUrl)}
                    </a>
                  </Fact>
                )}
                {image.shows.id === pageId ? null : (
                  <Fact label={t(locale, 'imagePage')}>
                    <Link href={hrefOf(image.shows)}>{image.shows.name}</Link>
                  </Fact>
                )}
              </dl>
              <p className='end'>
                <span>
                  {images.length === 1
                    ? null
                    : tf(locale, 'imageCount', { n: last + 1, total: images.length })}
                </span>
                <Link href='/takedown'>{t(locale, 'imageTakedown')}</Link>
              </p>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
