'use client';
/** The credit of an image: a small (i) on its corner, the credit on hover or tap. */
import { Popover } from '@base-ui/react/popover';
import type { ReactElement } from 'react';
import { type Locale, t } from '../../lib/chrome';
import { InfoIcon } from '../site/icons';

export function Credit(
  { locale, text }: { readonly locale: Locale; readonly text: string; },
): ReactElement {
  return (
    <Popover.Root>
      <Popover.Trigger
        className='credit'
        openOnHover
        delay={300}
        closeDelay={0}
        aria-label={t(locale, 'imageCredit')}
      >
        <InfoIcon />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side='bottom' align='end' sideOffset={6} collisionPadding={16}>
          <Popover.Popup className='dpop'>
            <Popover.Title className='v'>{t(locale, 'imageCredit')}</Popover.Title>
            <p>{text}</p>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
