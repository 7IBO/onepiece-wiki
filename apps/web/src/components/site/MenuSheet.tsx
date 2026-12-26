'use client';
/**
 * The rail under 1200 px: a sheet under the header, full width, rows
 * of 44 px. The header's button toggles it (it turns into a cross), so
 * it stays a plain region rather than a modal that would hide that
 * button behind its backdrop.
 */
import { type ReactElement, useEffect } from 'react';
import { type Locale, t } from '../../lib/chrome';
import type { NavGroup } from '../../lib/nav';
import { SearchIcon } from './icons';
import { Rail } from './SiteChrome';

type Props = {
  readonly locale: Locale;
  readonly nav: readonly NavGroup[];
  readonly path: string;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSearch: () => void;
};

export function MenuSheet(
  { locale, nav, path, open, onOpenChange, onSearch }: Props,
): ReactElement | null {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onOpenChange]);

  // A wide window has the rail itself: the sheet closes if the window grows past it.
  useEffect(() => {
    if (!open) return undefined;
    const wide = window.matchMedia('(min-width: 1200px)');
    const onChange = (): void => {
      if (wide.matches) onOpenChange(false);
    };
    wide.addEventListener('change', onChange);
    return () => wide.removeEventListener('change', onChange);
  }, [open, onOpenChange]);

  if (!open) return null;
  return (
    <nav className='msheet' aria-label={t(locale, 'railLabel')}>
      <button className='hsearch' type='button' onClick={onSearch}>
        <SearchIcon />
        <span>{t(locale, 'searchPlaceholder')}</span>
      </button>
      <Rail locale={locale} nav={nav} path={path} onNavigate={() => onOpenChange(false)} />
    </nav>
  );
}
